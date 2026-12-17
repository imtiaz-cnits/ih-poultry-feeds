import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { getAuthUser } from "@/lib/auth";
import { recordActivity } from "@/lib/audit-service";
import { BRAND } from "@/lib/brand";
import {
  buildPartyDueSummary,
  fetchPartyDueMetaMap,
  savePartyDueSettings,
} from "@/lib/due-schedule-service";

export const dynamic = "force-dynamic";

// GET: Single Customer Profile with Invoices, Collections, Returns, and KPIs
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const custId = BigInt(id);

    const customer = await prisma.customers.findUnique({
      where: { id: custId },
      include: {
        orders: {
          orderBy: { id: "desc" },
          include: {
            order_payment_details: {
              orderBy: { id: "asc" },
            },
          },
        },
        customer_payment_details: {
          orderBy: { id: "desc" },
        },
        product_returns: {
          orderBy: { id: "desc" },
        },
        party_ledger_entries: {
          orderBy: { id: "desc" },
        },
      },
    });

    if (!customer) {
      return NextResponse.json({ status: "fail", message: "Customer not found" }, { status: 404 });
    }

    const currentDue = Number(parseFloat(customer.previous_due_amount || "0").toFixed(2));
    const totalOrders = customer.orders.length;

    const orderLedgerMap = new Map<number, { debit: number; credit: number }>();
    for (const ple of customer.party_ledger_entries || []) {
      if (ple.reference_type === "ORDER" && ple.reference_id) {
        orderLedgerMap.set(Number(ple.reference_id), {
          debit: parseFloat(String(ple.debit || "0")) || 0,
          credit: parseFloat(String(ple.credit || "0")) || 0,
        });
      }
    }

    // 1. Build accurate net-payable per sales invoice (sub_total + delivery - discount - return_adjustment)
    const invoiceRows = customer.orders.map((o) => {
      const grossSubTotal = Number(o.sub_total || 0);
      const deliveryCharge = Number(o.delivery_charge || 0);
      const discountAmount = Number(o.discount_amount || 0);
      const returnAdj = Number(o.return_adjustment_amount || 0);
      const netPayable = Number(
        Math.max(0, grossSubTotal + deliveryCharge - (discountAmount + returnAdj)).toFixed(2)
      );
      const rawPaid = Number(o.paid_amount || 0);
      const rawDue = Number(o.due_amount || 0);
      const ledgerInfo = orderLedgerMap.get(Number(o.id));
      const checkoutPaid = ledgerInfo
        ? ledgerInfo.credit
        : o.order_payment_details?.[0]
        ? Math.min(rawPaid, Number(o.order_payment_details[0].paid_amount || 0))
        : 0;
      const initialOrderDue = Number(
        Math.max(0, (ledgerInfo ? ledgerInfo.debit : netPayable) - checkoutPaid - returnAdj).toFixed(2)
      );
      return {
        id: Number(o.id),
        entry_type: "INVOICE" as "INVOICE" | "EXCHANGE" | "OPENING_DUE",
        order_no: o.order_no || `ORD-${o.id}`,
        gross_sub_total: grossSubTotal,
        delivery_charge: deliveryCharge,
        discount_amount: discountAmount,
        return_adjustment_amount: returnAdj,
        sub_total: netPayable,
        net_payable: netPayable,
        paid_amount: rawPaid,
        due_amount: rawDue,
        _initial_due: initialOrderDue,
        challan_status: o.challan_status,
        note: o.order_note || null,
        created_at: o.created_at,
      };
    });

    // 2. Include Feed/Egg & General Product Exchange ledger transactions that affect customer due
    const exchangeRows = (customer.party_ledger_entries || [])
      .filter(
        (ple) =>
          ple.reference_type === "EXCHANGE" ||
          ple.reference_type === "PRODUCT_EXCHANGE" ||
          (ple.reference_no && (ple.reference_no.startsWith("EXC-") || ple.reference_no.startsWith("PEX-")))
      )
      .map((ple) => {
        const totalAmt = Number(parseFloat(String(ple.debit || "0")).toFixed(2));
        const paidAmt = Number(parseFloat(String(ple.credit || "0")).toFixed(2));
        const dueAmt = Number(Math.max(0, totalAmt - paidAmt).toFixed(2));
        const cleanNote = String(ple.note || "").replace(/\s*\|\s*\[PEX_META:[\s\S]*$/i, "").trim();
        return {
          id: -Number(ple.id),
          entry_type: "EXCHANGE" as "INVOICE" | "EXCHANGE" | "OPENING_DUE",
          order_no: ple.reference_no || `EXC-${ple.id}`,
          gross_sub_total: totalAmt,
          delivery_charge: 0,
          discount_amount: 0,
          return_adjustment_amount: 0,
          sub_total: totalAmt,
          net_payable: totalAmt,
          paid_amount: paidAmt,
          due_amount: dueAmt,
          _initial_due: dueAmt,
          challan_status: null,
          note: cleanNote || null,
          created_at: ple.date || ple.created_at,
        };
      })
      .filter((r) => r.sub_total > 0 || r.due_amount > 0);

    // Combine and sort newest first by created_at
    const computedOrders = [...invoiceRows, ...exchangeRows].sort((a, b) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
      return tb - ta;
    });

    // 3. Reconcile against authoritative currentDue:
    //    - If raw combined due > currentDue: allocate cleared amount FIFO (oldest first)
    //    - Reconstruct full Opening / Previous Due (original = remaining + cleared) so historical total stays intact after payments
    const rawCombinedDue = Number(
      computedOrders.reduce((acc, o) => acc + o.due_amount, 0).toFixed(2)
    );

    if (rawCombinedDue > currentDue + 0.005) {
      let unallocatedCleared = Number((rawCombinedDue - currentDue).toFixed(2));
      for (let i = computedOrders.length - 1; i >= 0 && unallocatedCleared > 0.005; i--) {
        const ord = computedOrders[i];
        if (ord.due_amount <= 0) continue;
        const alloc = Number(Math.min(unallocatedCleared, ord.due_amount).toFixed(2));
        ord.paid_amount = Number((ord.paid_amount + alloc).toFixed(2));
        ord.due_amount = Number(Math.max(0, ord.due_amount - alloc).toFixed(2));
        unallocatedCleared = Number(Math.max(0, unallocatedCleared - alloc).toFixed(2));
      }
    }

    const postFifoCombinedDue = Number(
      computedOrders.reduce((acc, o) => acc + o.due_amount, 0).toFixed(2)
    );
    const settledLaterTotal = Number(
      computedOrders
        .reduce((acc, o) => acc + Math.max(0, (o._initial_due ?? o.due_amount) - o.due_amount), 0)
        .toFixed(2)
    );
    const totalDueCollectionsApplied = Number(
      customer.customer_payment_details
        .reduce((acc, cp) => {
          const paid = parseFloat(cp.paid_amount || "0") || 0;
          const disc = parseFloat(cp.discount_amount || "0") || 0;
          const tot = paid + disc;
          const prev = parseFloat(cp.previous_due_amount || "");
          const after = parseFloat(cp.due_amount || "");
          if (!isNaN(prev) && prev > 0 && !isNaN(after)) {
            return acc + Math.min(tot, Math.max(0, prev - after));
          }
          return acc + tot;
        }, 0)
        .toFixed(2)
    );
    const totalEggExchangeCredit = Number(
      (customer.party_ledger_entries || [])
        .filter((ple) => ple.reference_type === "CUSTOMER_EGG_EXCHANGE")
        .reduce((acc, ple) => acc + (parseFloat(String(ple.credit || "0")) || 0), 0)
        .toFixed(2)
    );
    const totalEggSettlementDebit = Number(
      (customer.party_ledger_entries || [])
        .filter((ple) => ple.reference_type === "CUSTOMER_EGG_SETTLEMENT")
        .reduce((acc, ple) => acc + (parseFloat(String(ple.debit || "0")) || 0), 0)
        .toFixed(2)
    );

    const openingDueRemaining = Number(Math.max(0, currentDue - postFifoCombinedDue).toFixed(2));
    const openingDueCleared = Number(
      Math.max(
        0,
        totalDueCollectionsApplied + totalEggExchangeCredit - totalEggSettlementDebit - settledLaterTotal
      ).toFixed(2)
    );
    const openingDueOriginal = Number((openingDueRemaining + openingDueCleared).toFixed(2));

    if (openingDueOriginal > 0.005) {
      computedOrders.push({
        id: 0,
        entry_type: "OPENING_DUE",
        order_no: "পূর্বের বকেয়া",
        gross_sub_total: openingDueOriginal,
        delivery_charge: 0,
        discount_amount: 0,
        return_adjustment_amount: 0,
        sub_total: openingDueOriginal,
        net_payable: openingDueOriginal,
        paid_amount: openingDueCleared,
        due_amount: openingDueRemaining,
        _initial_due: openingDueOriginal,
        challan_status: null,
        note: "প্রারম্ভিক / পূর্বের বকেয়া ব্যালেন্স (Opening Balance)",
        created_at: customer.created_at,
      });
    }

    const totalOrderAmount = Number(
      computedOrders.reduce((acc, o) => acc + o.sub_total, 0).toFixed(2)
    );
    const totalOrderPaid = Number(
      computedOrders.reduce((acc, o) => acc + o.paid_amount, 0).toFixed(2)
    );
    const totalOrderDue = Number(
      computedOrders.reduce((acc, o) => acc + o.due_amount, 0).toFixed(2)
    );
    const directPaymentsSum = Number(
      customer.customer_payment_details
        .reduce((acc, cp) => acc + (parseFloat(cp.paid_amount || "0") || 0), 0)
        .toFixed(2)
    );
    const totalPaidAmount = computedOrders.length > 0 ? totalOrderPaid : directPaymentsSum;

    const eggLedgerRows = (customer.party_ledger_entries || []).filter(
      (ple) => ple.reference_type === "CUSTOMER_EGG_EXCHANGE"
    );
    let totalBarterEggPieces = 0;
    let totalBarterEggValue = 0;
    for (const row of eggLedgerRows) {
      totalBarterEggValue += parseFloat(String(row.credit || "0")) || 0;
      const m = String(row.note || "").match(/\[CEEX_META:(\{[\s\S]*\})\]/);
      if (m) {
        try {
          const parsed = JSON.parse(m[1]);
          totalBarterEggPieces += Number(parsed?.pieces || 0);
        } catch {}
      }
    }

    const metaMap = await fetchPartyDueMetaMap("CUSTOMER", [Number(customer.id)]);
    const meta = metaMap.get(Number(customer.id));
    const creditLimitNum = meta?.creditLimit ?? Number(customer.credit_limit || BRAND.DEFAULT_DUE_LIMIT);
    const dueStartDateStr = meta?.dueStartDate || null;
    const dueEndDateStr = meta?.dueEndDate || null;
    const dueSchedule = buildPartyDueSummary(currentDue, meta);
    const totalReturnsAmount = Number(
      customer.product_returns.reduce((s, pr) => s + (parseFloat(pr.amount || "0") || 0), 0).toFixed(2)
    );
    const totalRemainingLimit = Number(Math.max(0, creditLimitNum - currentDue).toFixed(2));

    return NextResponse.json({
      status: "success",
      data: {
        id: Number(customer.id),
        customer_id: customer.customer_id,
        customer_name: customer.customer_name,
        mobile: customer.mobile,
        email: customer.email,
        nid: customer.nid,
        address_details: customer.address_details,
        previous_due_amount: currentDue,
        customer_status: customer.customer_status || "ACTIVE",
        credit_limit: creditLimitNum,
        remaining_credit_limit: totalRemainingLimit,
        is_over_limit: currentDue >= creditLimitNum && currentDue > 0,
        due_start_date: dueStartDateStr,
        due_end_date: dueEndDateStr,
        due_installments: meta?.installments || [],
        due_schedule: dueSchedule,
        is_due_overdue: dueSchedule.isOverdue,
        closed_at: customer.closed_at,
        note: customer.note || "",
        created_at: customer.created_at,
        egg_barter_summary: {
          installment_count: eggLedgerRows.length,
          total_egg_pieces: totalBarterEggPieces,
          total_egg_trays: Number((totalBarterEggPieces / 30).toFixed(2)),
          total_egg_value: Number(totalBarterEggValue.toFixed(2)),
        },
        kpi: {
          total_orders: totalOrders,
          total_order_amount: totalOrderAmount,
          total_paid_amount: totalPaidAmount,
          total_order_due: totalOrderDue,
          current_due: currentDue,
          credit_limit: creditLimitNum,
          remaining_credit_limit: totalRemainingLimit,
          total_returns: totalReturnsAmount,
          total_exchange_credit: Number(totalBarterEggValue.toFixed(2)),
          is_due_overdue: dueSchedule.isOverdue,
        },
        orders: computedOrders.map(({ _initial_due, ...rest }) => rest),
        customer_payment_details: customer.customer_payment_details.map((cp) => ({
          id: Number(cp.id),
          paid_amount: parseFloat(cp.paid_amount || "0"),
          discount_amount: parseFloat(cp.discount_amount || "0"),
          due_amount: parseFloat(cp.due_amount || "0"),
          previous_due_amount: parseFloat(cp.previous_due_amount || "0"),
          due_collection_date: cp.due_collection_date,
          payment_method: cp.payment_method,
          transaction_id: cp.transaction_id,
          payment_status: cp.payment_status,
          created_at: cp.created_at,
        })),
        product_returns: customer.product_returns.map((pr) => ({
          id: Number(pr.id),
          order_id: Number(pr.order_id),
          amount: parseFloat(pr.amount || "0"),
          quantity: pr.quantity,
          date: pr.date,
          created_at: pr.created_at,
        })),
        party_ledger_entries: (customer.party_ledger_entries || []).map((ple) => ({
          id: Number(ple.id),
          date: ple.date,
          transaction_type: ple.transaction_type,
          reference_type: ple.reference_type,
          reference_no: ple.reference_no,
          debit: parseFloat(String(ple.debit || "0")),
          credit: parseFloat(String(ple.credit || "0")),
          balance: parseFloat(String(ple.balance || "0")),
          note: String(ple.note || "")
            .replace(/\s*\|\s*\[(?:CEEX_META|CEES_META|PEX_META):[\s\S]*$/i, "")
            .trim() || null,
          created_at: ple.created_at,
        })),
      },
    });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const custId = BigInt(id);
    const body = await req.json();

    const {
      customer_name,
      mobile,
      address_details,
      email,
      nid,
      previous_due_amount,
      customer_status,
      credit_limit,
      due_start_date,
      due_end_date,
      due_installments,
      note,
    } = body;

    const effStatus =
      customer_status !== undefined
        ? String(customer_status).toUpperCase() === "CLOSED"
          ? "CLOSED"
          : "ACTIVE"
        : undefined;

    const updated = await prisma.customers.update({
      where: { id: custId },
      data: {
        customer_name: customer_name !== undefined ? customer_name.trim() : undefined,
        mobile: mobile !== undefined ? mobile.trim() : undefined,
        address_details: address_details !== undefined ? address_details.trim() : undefined,
        email: email !== undefined ? (email ? email.trim() : null) : undefined,
        nid: nid !== undefined ? (nid ? nid.trim() : null) : undefined,
        previous_due_amount:
          previous_due_amount !== undefined ? String(previous_due_amount) : undefined,
        customer_status: effStatus,
        closed_at:
          effStatus === "CLOSED" ? new Date() : effStatus === "ACTIVE" ? null : undefined,
        credit_limit:
          credit_limit !== undefined && Number(credit_limit) > 0
            ? new Prisma.Decimal(Number(credit_limit).toFixed(2))
            : undefined,
        note: note !== undefined ? (note ? String(note).trim() : null) : undefined,
      },
    });

    await savePartyDueSettings({
      partyType: "CUSTOMER",
      partyId: Number(updated.id),
      creditLimit: credit_limit !== undefined ? credit_limit : undefined,
      dueStartDate: due_start_date !== undefined ? (due_start_date || null) : undefined,
      dueEndDate: due_end_date !== undefined ? (due_end_date || null) : undefined,
      installments: Array.isArray(due_installments) ? due_installments : undefined,
    });

    const freshMetaMap = await fetchPartyDueMetaMap("CUSTOMER", [Number(updated.id)]);
    const freshMeta = freshMetaMap.get(Number(updated.id));
    const finalDue = parseFloat(updated.previous_due_amount || "0") || 0;
    const finalLimit = freshMeta?.creditLimit ?? Number(updated.credit_limit || BRAND.DEFAULT_DUE_LIMIT);
    const finalSchedule = buildPartyDueSummary(finalDue, freshMeta);

    try {
      const authUser = await getAuthUser(req);
      await recordActivity({
        req,
        userId: authUser?.id,
        action: "UPDATE",
        module: "Customers",
        entityId: String(updated.id),
        description: `Updated customer "${updated.customer_name}" (${updated.customer_id}, Mobile: ${updated.mobile}, Due: ৳ ${updated.previous_due_amount || 0})`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "Customer updated successfully",
      data: {
        ...updated,
        id: Number(updated.id),
        user_id: Number(updated.user_id),
        previous_due_amount: finalDue,
        customer_status: updated.customer_status || "ACTIVE",
        credit_limit: finalLimit,
        due_start_date: freshMeta?.dueStartDate || null,
        due_end_date: freshMeta?.dueEndDate || null,
        due_installments: freshMeta?.installments || [],
        due_schedule: finalSchedule,
        is_due_overdue: finalSchedule.isOverdue,
      },
    });

  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const custId = BigInt(id);

    const existingCust = await prisma.customers.findUnique({
      where: { id: custId },
      select: { id: true, customer_name: true, customer_id: true, mobile: true, previous_due_amount: true },
    });

    if (!existingCust) {
      return NextResponse.json({ status: "fail", message: "কাস্টমার পাওয়া যায়নি" }, { status: 404 });
    }

    const currentDue = parseFloat(existingCust.previous_due_amount || "0");
    if (currentDue > 0) {
      return NextResponse.json(
        {
          status: "fail",
          message: `এই কাস্টমারের ৳${currentDue} বকেয়া পাওনা বিদ্যমান থাকায় মুছে ফেলা সম্ভব নয়!`,
        },
        { status: 400 }
      );
    }

    // Check if customer has orders
    const orderCount = await prisma.orders.count({
      where: { customer_id: custId },
    });

    if (orderCount > 0) {
      return NextResponse.json(
        {
          status: "fail",
          message: `এই কাস্টমারের সাথে ${orderCount}টি বিক্রয় মেমো বা চালান যুক্ত থাকায় মুছে ফেলা সম্ভব নয়!`,
        },
        { status: 400 }
      );
    }

    const dueCount = await prisma.customer_payment_details.count({
      where: { customer_id: custId },
    });

    if (dueCount > 0) {
      return NextResponse.json(
        {
          status: "fail",
          message: `এই কাস্টমারের সাথে লেনদেন বা পেমেন্ট রেকর্ড যুক্ত থাকায় মুছে ফেলা সম্ভব নয়!`,
        },
        { status: 400 }
      );
    }

    await prisma.customers.delete({
      where: { id: custId },
    });

    try {
      const authUser = await getAuthUser(req);
      await recordActivity({
        req,
        userId: authUser?.id,
        action: "DELETE",
        module: "Customers",
        entityId: String(custId),
        description: `Deleted customer "${existingCust?.customer_name || custId}" (${existingCust?.customer_id || "-"}, Mobile: ${existingCust?.mobile || "-"})`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "Customer deleted successfully",
    });
  } catch (error: any) {
    return NextResponse.json({ status: "fail", message: error?.message }, { status: 500 });
  }
}
