import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { recordActivity } from "@/lib/audit-service";

export const dynamic = "force-dynamic";

// GET: Single Supplier with Purchases
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supplierId = BigInt(id);

    const supplier = await prisma.suppliers.findUnique({
      where: { id: supplierId },
      include: {
        purchases: {
          orderBy: { id: "desc" },
        },
        supplier_due_collections: {
          orderBy: { id: "desc" },
        },
        purchase_returns: {
          orderBy: { id: "desc" },
          include: {
            products: true,
          },
        },
        party_ledger_entries: {
          orderBy: { id: "desc" },
        },
      },
    });

    if (!supplier) {
      return NextResponse.json({ status: "fail", message: "Supplier not found" }, { status: 404 });
    }

    const currentPayable = Number(parseFloat(supplier.purchase_payable_amount || "0").toFixed(2));
    const totalPurchases = supplier.purchases.length;

    // 1. Build accurate net purchase total (grand_subtotal + delivery_charge, respecting settlement discounts)
    const purchaseRows = supplier.purchases.map((p) => {
      const baseSub = parseFloat(p.grand_subtotal || "0") || 0;
      const deliveryCharge = parseFloat(String(p.delivery_charge || 0)) || 0;
      const grossTotal = Number((baseSub + deliveryCharge).toFixed(2));
      const rawPaid = parseFloat(p.paid_amount || "0") || 0;
      const rawDue = parseFloat(p.due_amount || "0") || 0;
      const netTotal =
        rawPaid + rawDue > 0 && rawPaid + rawDue < grossTotal
          ? Number((rawPaid + rawDue).toFixed(2))
          : grossTotal;
      return {
        id: Number(p.id),
        entry_type: "PURCHASE" as "PURCHASE" | "EXCHANGE" | "OPENING_DUE",
        purchase_id: p.purchase_id,
        referance_no: p.referance_no,
        base_subtotal: baseSub,
        delivery_charge: deliveryCharge,
        grand_subtotal: netTotal,
        paid_amount: rawPaid,
        due_amount: rawDue,
        date: p.date ? p.date.toISOString().split("T")[0] : null,
        created_at: p.created_at,
      };
    });

    // 2. Include Feed/Egg Exchange ledger transactions (reference_type === "EXCHANGE") that affect supplier payable
    const exchangeRows = (supplier.party_ledger_entries || [])
      .filter(
        (ple) =>
          ple.reference_type === "EXCHANGE" ||
          (ple.reference_no && ple.reference_no.startsWith("EXC-"))
      )
      .map((ple) => {
        const totalAmt = Number(parseFloat(String(ple.credit || "0")).toFixed(2));
        const paidAmt = Number(parseFloat(String(ple.debit || "0")).toFixed(2));
        const dueAmt = Number(Math.max(0, totalAmt - paidAmt).toFixed(2));
        const d = ple.date || ple.created_at;
        return {
          id: -Number(ple.id),
          entry_type: "EXCHANGE" as "PURCHASE" | "EXCHANGE" | "OPENING_DUE",
          purchase_id: ple.reference_no || `EXC-${ple.id}`,
          referance_no: "পণ্য বিনিময়",
          base_subtotal: totalAmt,
          delivery_charge: 0,
          grand_subtotal: totalAmt,
          paid_amount: paidAmt,
          due_amount: dueAmt,
          date: d ? new Date(d).toISOString().split("T")[0] : null,
          created_at: d,
        };
      })
      .filter((r) => r.grand_subtotal > 0 || r.due_amount > 0);

    const computedPurchases = [...purchaseRows, ...exchangeRows].sort((a, b) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      return tb - ta;
    });

    // 3. Reconcile against authoritative currentPayable:
    //    - If raw combined due > currentPayable: allocate cleared amount FIFO (oldest first)
    //    - If currentPayable > raw combined due: add explicit Opening / Previous Payable row so Σ due === currentPayable
    const rawCombinedDue = Number(
      computedPurchases.reduce((acc, p) => acc + p.due_amount, 0).toFixed(2)
    );

    if (rawCombinedDue > currentPayable + 0.005) {
      let unallocatedCleared = Number((rawCombinedDue - currentPayable).toFixed(2));
      for (let i = computedPurchases.length - 1; i >= 0 && unallocatedCleared > 0.005; i--) {
        const pur = computedPurchases[i];
        if (pur.due_amount <= 0) continue;
        const alloc = Number(Math.min(unallocatedCleared, pur.due_amount).toFixed(2));
        pur.paid_amount = Number((pur.paid_amount + alloc).toFixed(2));
        pur.due_amount = Number(Math.max(0, pur.due_amount - alloc).toFixed(2));
        unallocatedCleared = Number(Math.max(0, unallocatedCleared - alloc).toFixed(2));
      }
    } else if (currentPayable > rawCombinedDue + 0.005) {
      const openingPayable = Number((currentPayable - rawCombinedDue).toFixed(2));
      computedPurchases.push({
        id: 0,
        entry_type: "OPENING_DUE",
        purchase_id: "পূর্বের বকেয়া দেনা",
        referance_no: "Opening Balance",
        base_subtotal: openingPayable,
        delivery_charge: 0,
        grand_subtotal: openingPayable,
        paid_amount: 0,
        due_amount: openingPayable,
        date: supplier.created_at ? new Date(supplier.created_at).toISOString().split("T")[0] : null,
        created_at: supplier.created_at,
      });
    }

    const totalPurchaseAmount = Number(
      computedPurchases.reduce((acc, p) => acc + p.grand_subtotal, 0).toFixed(2)
    );
    const totalPurchasePaid = Number(
      computedPurchases.reduce((acc, p) => acc + p.paid_amount, 0).toFixed(2)
    );
    const totalPurchaseDue = Number(
      computedPurchases.reduce((acc, p) => acc + p.due_amount, 0).toFixed(2)
    );
    const directCollectionsPaid = Number(
      supplier.supplier_due_collections
        .reduce((acc, dc) => acc + (parseFloat(dc.paid_amount || "0") || 0), 0)
        .toFixed(2)
    );
    const totalPaidAmount = computedPurchases.length > 0 ? totalPurchasePaid : directCollectionsPaid;

    return NextResponse.json({
      status: "success",
      data: {
        ...supplier,
        id: Number(supplier.id),
        purchase_payable_amount: currentPayable,
        kpi: {
          total_purchases: totalPurchases,
          total_purchase_amount: totalPurchaseAmount,
          total_paid_amount: totalPaidAmount,
          total_purchase_due: totalPurchaseDue,
          current_payable: currentPayable,
        },
        purchases: computedPurchases,
        supplier_due_collections: supplier.supplier_due_collections.map((dc) => ({
          ...dc,
          id: Number(dc.id),
          paid_amount: parseFloat(dc.paid_amount || "0"),
          discount_amount: parseFloat(dc.discount_amount || "0"),
          due_amount: parseFloat(dc.due_amount || "0"),
          purchase_payable_amount: parseFloat(dc.purchase_payable_amount || "0"),
        })),
        purchase_returns: supplier.purchase_returns.map((pr) => ({
          id: Number(pr.id),
          purchase_id: Number(pr.purchase_id),
          product_id: Number(pr.product_id),
          product_name: pr.products?.product_name || "N/A",
          product_code: pr.products?.product_code,
          amount: Number(pr.amount || 0),
          quantity: pr.quantity,
          date: pr.date,
          created_at: pr.created_at,
        })),
        party_ledger_entries: (supplier.party_ledger_entries || []).map((ple) => ({
          id: Number(ple.id),
          date: ple.date,
          transaction_type: ple.transaction_type,
          reference_type: ple.reference_type,
          reference_no: ple.reference_no,
          debit: parseFloat(String(ple.debit || "0")),
          credit: parseFloat(String(ple.credit || "0")),
          balance: parseFloat(String(ple.balance || "0")),
          note: ple.note,
          created_at: ple.created_at,
        })),
      },
    });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message }, { status: 500 });
  }
}

// PUT: Update Supplier
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supplierId = BigInt(id);
    const body = await req.json();

    const { name, company, mobile, address, email, purchase_payable_amount, status } = body;

    const updated = await prisma.suppliers.update({
      where: { id: supplierId },
      data: {
        name: name !== undefined ? name.trim() : undefined,
        company: company !== undefined ? company.trim() : undefined,
        mobile: mobile !== undefined ? mobile.trim() : undefined,
        address: address !== undefined ? address.trim() : undefined,
        email: email !== undefined ? (email ? email.trim() : null) : undefined,
        purchase_payable_amount:
          purchase_payable_amount !== undefined ? String(purchase_payable_amount) : undefined,
        status: status !== undefined ? status : undefined,
      },
    });

    try {
      const authUser = await getAuthUser(req);
      await recordActivity({
        req,
        userId: authUser?.id,
        action: "UPDATE",
        module: "Suppliers",
        entityId: String(updated.id),
        description: `Updated supplier "${updated.name}" (${updated.company || "-"}, Mobile: ${updated.mobile}, Payable: ৳ ${updated.purchase_payable_amount || 0})`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "Supplier updated successfully",
      data: {
        ...updated,
        id: Number(updated.id),
        user_id: Number(updated.user_id),
        purchase_payable_amount: parseFloat(updated.purchase_payable_amount || "0"),
      },
    });

  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message }, { status: 500 });
  }
}

// DELETE: Delete Supplier
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supplierId = BigInt(id);

    const existingSupp = await prisma.suppliers.findUnique({
      where: { id: supplierId },
      select: { id: true, name: true, company: true, mobile: true, supplier_id: true, purchase_payable_amount: true },
    });

    if (!existingSupp) {
      return NextResponse.json({ status: "fail", message: "সরবরাহকারী পাওয়া যায়নি" }, { status: 404 });
    }

    const payableAmount = parseFloat(existingSupp.purchase_payable_amount || "0");
    if (payableAmount > 0) {
      return NextResponse.json(
        {
          status: "fail",
          message: `এই সরবরাহকারীর ৳${payableAmount} বকেয়া দেনা বিদ্যমান থাকায় মুছে ফেলা সম্ভব নয়!`,
        },
        { status: 400 }
      );
    }

    // Check if supplier has purchases
    const purchaseCount = await prisma.purchases.count({
      where: { supplier_id: supplierId },
    });

    if (purchaseCount > 0) {
      return NextResponse.json(
        {
          status: "fail",
          message: `এই সরবরাহকারীর সাথে ${purchaseCount}টি ক্রয় চালান বা মেমো যুক্ত থাকায় মুছে ফেলা সম্ভব নয়!`,
        },
        { status: 400 }
      );
    }

    const dueCount = await prisma.supplier_due_collections.count({
      where: { supplier_id: supplierId },
    });
    if (dueCount > 0) {
      return NextResponse.json(
        {
          status: "fail",
          message: `এই সরবরাহকারীর সাথে বকেয়া পরিশোধের রেকর্ড বিদ্যমান থাকায় মুছে ফেলা সম্ভব নয়!`,
        },
        { status: 400 }
      );
    }

    const returnCount = await prisma.purchase_returns.count({
      where: { supplier_id: supplierId },
    });
    if (returnCount > 0) {
      return NextResponse.json(
        {
          status: "fail",
          message: `এই সরবরাহকারীর সাথে ক্রয় ফেরত রেকর্ড বিদ্যমান থাকায় মুছে ফেলা সম্ভব নয়!`,
        },
        { status: 400 }
      );
    }

    await prisma.suppliers.delete({
      where: { id: supplierId },
    });

    try {
      const authUser = await getAuthUser(req);
      await recordActivity({
        req,
        userId: authUser?.id,
        action: "DELETE",
        module: "Suppliers",
        entityId: String(supplierId),
        description: `Deleted supplier "${existingSupp?.name || supplierId}" (${existingSupp?.company || "-"}, ${existingSupp?.supplier_id || "-"}, Mobile: ${existingSupp?.mobile || "-"})`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "Supplier deleted successfully",
    });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message }, { status: 500 });
  }
}
