import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { recordStockMovement } from "@/lib/stock-service";
import { recordPartyTransaction } from "@/lib/party-ledger-service";
import { recordFinancialTransaction, getAccountByPaymentMethod } from "@/lib/financial-service";
import { logAudit } from "@/lib/audit-service";
import { formatUnitBangla } from "@/lib/tiles-calculator";

export const dynamic = "force-dynamic";

function generatePurchaseNumber(): string {
  const d = new Date();
  const dateStr = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `PUR-${dateStr}-${randomSuffix}`;
}

// GET: All Purchases (Latest first, Rule 4.1)
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim().toLowerCase();
    const supplierId = searchParams.get("supplier_id");
    const limitParam = searchParams.get("limit");
    const limit = limitParam && limitParam !== "all" && !isNaN(Number(limitParam)) ? Number(limitParam) : undefined;

    const where: any = {};
    if (supplierId) where.supplier_id = BigInt(supplierId);

    const purchases = await prisma.purchases.findMany({
      where,
      ...(limit ? { take: limit } : {}),
      orderBy: { id: "desc" },
      include: {
        suppliers: {
          select: {
            id: true,
            supplier_id: true,
            name: true,
            company: true,
            mobile: true,
          },
        },
        purchase_order_details: {
          include: {
            products: {
              select: {
                id: true,
                product_name: true,
                tile_size: true,
                sqft_per_box: true,
                pcs_per_box: true,
                grade: true,
                surface_finish: true,
                units: true,
              },
            },
          },
        },
        purchase_payment_details: true,
      },
    });

    const purchaseIds = purchases.map((p) => p.id);
    const purchaseMovements =
      purchaseIds.length > 0
        ? await prisma.stock_movements.findMany({
            where: {
              reference_type: "PURCHASE",
              reference_id: { in: purchaseIds },
            },
            select: {
              reference_id: true,
              product_id: true,
              note: true,
            },
          })
        : [];

    const purchaseMoveMap = new Map<string, string>();
    for (const mv of purchaseMovements) {
      if (mv.reference_id && mv.note) {
        purchaseMoveMap.set(`${mv.reference_id}:${mv.product_id}`, mv.note);
      }
    }

    let formatted = purchases.map((p) => {
      const itemsCount = p.purchase_order_details.reduce(
        (sum, item) => sum + parseFloat(item.quantity || "0"),
        0
      );

      return {
        id: Number(p.id),
        purchase_id: p.purchase_id,
        referance_no: p.referance_no,
        date: p.date ? p.date.toISOString().split("T")[0] : null,
        grand_subtotal: parseFloat(p.grand_subtotal || "0"),
        delivery_charge: parseFloat(String(p.delivery_charge || 0)),
        paid_amount: parseFloat(p.paid_amount || "0"),
        due_amount: parseFloat(p.due_amount || "0"),
        attach_document: p.attach_document,
        supplier_id: Number(p.supplier_id),
        supplier: p.suppliers
          ? {
              id: Number(p.suppliers.id),
              name: p.suppliers.name,
              company: p.suppliers.company,
              mobile: p.suppliers.mobile,
            }
          : null,
        total_items: itemsCount,
        details: p.purchase_order_details.map((d) => {
          const mvNote = purchaseMoveMap.get(`${p.id}:${d.product_id}`) || "";
          const unitMatch = mvNote.match(/\[UNIT:([^\]]+)\]/);
          const inputQtyMatch = mvNote.match(/\[INPUT_QTY:([^\]]+)\]/);
          const inputCostMatch = mvNote.match(/\[INPUT_COST:([^\]]+)\]/);
          const rawUnit = unitMatch ? unitMatch[1] : d.products?.units?.unit_name || "Pcs";
          const displayQty = inputQtyMatch ? parseFloat(inputQtyMatch[1]) : parseFloat(d.quantity || "0");
          const displayCost = inputCostMatch ? parseFloat(inputCostMatch[1]) : parseFloat(d.cost_price || "0");

          return {
            id: Number(d.id),
            product_id: Number(d.product_id),
            product_name: d.products?.product_name || "N/A",
            tile_size: d.products?.tile_size || null,
            sqft_per_box: d.products?.sqft_per_box ? parseFloat(d.products.sqft_per_box) : null,
            pcs_per_box: d.products?.pcs_per_box ? parseInt(d.products.pcs_per_box) : null,
            grade: d.products?.grade || null,
            surface_finish: d.products?.surface_finish || null,
            quantity: displayQty,
            cost_price: displayCost,
            subtotal: parseFloat(d.subtotal || "0"),
            unit: formatUnitBangla(rawUnit),
          };
        }),
        payments: p.purchase_payment_details.map((pm) => ({
          id: Number(pm.id),
          paid_amount: Number(pm.paid_amount || 0),
          payment_method: pm.payment_method || "Cash",
          payment_status: pm.payment_status || "Paid",
          transaction_id: pm.transaction_id,
        })),
      };
    });

    if (search) {
      formatted = formatted.filter(
        (p) =>
          p.purchase_id.toLowerCase().includes(search) ||
          (p.referance_no && p.referance_no.toLowerCase().includes(search)) ||
          (p.supplier && p.supplier.name.toLowerCase().includes(search)) ||
          (p.supplier && p.supplier.company.toLowerCase().includes(search))
      );
    }

    return NextResponse.json({
      status: "success",
      data: formatted,
    });
  } catch (error: any) {
    console.error("Purchases GET Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to load purchases" },
      { status: 500 }
    );
  }
}

// POST: Create Purchase Inward (Atomic Transaction & Stock Increment)
export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }
    const user = authResult.user;
    const userId = Number(user.id);

    const body = await req.json();
    const {
      supplier_id,
      referance_no,
      date,
      grand_subtotal,
      delivery_charge,
      paid_amount,
      due_amount,
      payment_method,
      transaction_id,
      items, // Array of { product_id, quantity, cost_price, subtotal }
    } = body;

    if (!supplier_id) {
      return NextResponse.json(
        { status: "fail", message: "Supplier selection is required!" },
        { status: 400 }
      );
    }

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { status: "fail", message: "Purchase items list cannot be empty!" },
        { status: 400 }
      );
    }

    const suppId = BigInt(supplier_id);
    const purchaseCode = generatePurchaseNumber();
    const purDate = date ? new Date(date) : new Date();
    const grandSub = parseFloat(String(grand_subtotal || "0"));
    const delivChg = parseFloat(String(delivery_charge || "0"));
    const paidNum = parseFloat(String(paid_amount || "0"));
    const dueNum = parseFloat(String(due_amount || "0"));

    const productIds = items
      .map((item: any) => item && item.product_id ? Number(item.product_id) : null)
      .filter((id): id is number => id !== null);

    const result = await prisma.$transaction(async (tx) => {
      // Lock affected product rows in ascending order
      if (productIds.length > 0) {
        const sortedIds = Array.from(new Set(productIds)).sort((a, b) => a - b);
        for (const pid of sortedIds) {
          await tx.$queryRawUnsafe("SELECT id, quantity FROM products WHERE id = ? FOR UPDATE", BigInt(pid));
        }
      }

      // 1. Get supplier to check current balance
      const supplier = await tx.suppliers.findUnique({
        where: { id: suppId },
      });

      if (!supplier) {
        throw new Error("Selected supplier does not exist!");
      }

      const prevPayable = parseFloat(supplier.purchase_payable_amount || "0");
      const totalPayable = prevPayable + dueNum;

      // 2. Create Purchase Record
      const newPurchase = await tx.purchases.create({
        data: {
          purchase_id: purchaseCode,
          referance_no: referance_no ? String(referance_no).trim() : null,
          grand_subtotal: String(grandSub),
          delivery_charge: delivChg,
          paid_amount: String(paidNum),
          due_amount: String(dueNum),
          purchase_payable_amount: String(totalPayable),
          date: purDate,
          supplier_id: suppId,
          user_id: BigInt(userId),
        },
      });

      // 3. Insert Purchase Order Details & Increment Stock
      for (const item of items) {
        if (!item.product_id || !item.quantity) continue;

        const prodId = BigInt(item.product_id);
        const qtyNum = parseFloat(String(item.quantity || "0"));
        const costNum = parseFloat(String(item.cost_price || "0"));
        const lineTotal = costNum * qtyNum;

        const prodMeta = await tx.products.findUnique({
          where: { id: prodId },
          include: { units: { select: { unit_name: true } }, categories: { select: { category_name: true } } },
        });
        const displayUnit = formatUnitBangla(item.input_unit || prodMeta?.units?.unit_name || "পিস");
        const displayQty = parseFloat(String(item.input_quantity ?? qtyNum)) || qtyNum;
        const displayCost = parseFloat(String(item.input_cost_price ?? costNum)) || costNum;

        await tx.purchase_order_details.create({
          data: {
            purchase_id: newPurchase.id,
            product_id: prodId,
            quantity: String(qtyNum),
            cost_price: String(costNum),
            subtotal: String(lineTotal),
            user_id: BigInt(userId),
          },
        });

        // Atomic Stock Movement Engine: Add stock and record in stock_movements
        await recordStockMovement(
          {
            productId: prodId,
            movementType: "PURCHASE_INWARD",
            quantity: qtyNum,
            unitPrice: costNum,
            referenceType: "PURCHASE",
            referenceId: newPurchase.id,
            referenceNo: purchaseCode,
            date: purDate,
            note: `Purchase Inward Bill #${purchaseCode} | [UNIT:${displayUnit}][INPUT_QTY:${displayQty}][INPUT_COST:${displayCost}]`,
            userId,
          },
          tx
        );

        // Keep CHICK_TRADING poultry_flocks count synchronized if product links to FLOCK:<id>, or auto-link if Chick/Poultry
        if (prodMeta?.surface_finish && prodMeta.surface_finish.startsWith("FLOCK:")) {
          const flockIdStr = prodMeta.surface_finish.replace("FLOCK:", "").trim();
          if (/^\d+$/.test(flockIdStr)) {
            const flockRow = await tx.poultry_flocks.findUnique({ where: { id: BigInt(flockIdStr) } });
            if (flockRow) {
              const addBirds = Math.round(qtyNum);
              await tx.poultry_flocks.update({
                where: { id: flockRow.id },
                data: {
                  current_birds_count: flockRow.current_birds_count + addBirds,
                  initial_chicks_count: flockRow.initial_chicks_count + addBirds,
                  ...(costNum > 0 ? { cost_price_per_bird: costNum } : {}),
                },
              });
            }
          }
        } else if (prodMeta) {
          const cLower = (prodMeta.categories?.category_name || "").toLowerCase();
          const nLower = (prodMeta.product_name || "").toLowerCase();
          const isFeed = cLower.includes("ফিড") || cLower.includes("feed") || nLower.includes("ফিড") || nLower.includes("feed");
          if (
            !isFeed &&
            !String(prodMeta.surface_finish || "").startsWith("EGG") &&
            (cLower.includes("বাচ্চা") || cLower.includes("chick") || cLower.includes("মুরগি") || cLower.includes("poultry"))
          ) {
            const addBirds = Math.round(qtyNum);
            const pCodes = Array.isArray(prodMeta.product_code) ? (prodMeta.product_code as string[]) : [];
            const newFlock = await tx.poultry_flocks.create({
              data: {
                flock_code: pCodes[0] || `CHK-${prodMeta.id}`,
                shed_name: prodMeta.categories?.category_name || "বাচ্চা ও মুরগি স্টক",
                breed: prodMeta.product_name,
                flock_purpose: "CHICK_TRADING",
                cost_price_per_bird: costNum > 0 ? costNum : Number(prodMeta.cost_price || 0) || 0,
                sell_price_per_bird: Number(prodMeta.sell_price || 0) || costNum,
                initial_chicks_count: Math.max(addBirds, Math.round(parseFloat(prodMeta.quantity || "0") || 0)),
                current_birds_count: Math.max(addBirds, Math.round(parseFloat(prodMeta.quantity || "0") || 0)),
                housing_date: purDate,
                status: "ACTIVE",
                feed_consumed_kg: 0,
                total_expenses: 0,
                user_id: BigInt(userId),
              },
            });
            await tx.products.update({
              where: { id: prodMeta.id },
              data: { surface_finish: `FLOCK:${newFlock.id}`, grade: "CHICK" },
            });
          }
        }
      }

      // 4. Create Purchase Payment Details
      await tx.purchase_payment_details.create({
        data: {
          purchases_id: newPurchase.id,
          paid_amount: paidNum,
          payment_method: payment_method || "Cash",
          payment_status: dueNum <= 0 ? "Paid" : paidNum > 0 ? "Partial" : "Due",
          transaction_id: transaction_id || null,
          purchase_due_collection_date: purDate,
          user_id: BigInt(userId),
        },
      });

      // 5. Update Supplier Party Ledger & Payable Balance
      const totalBillAmount = grandSub + delivChg;
      await recordPartyTransaction(
        {
          partyType: "SUPPLIER",
          supplierId: suppId,
          transactionType: "INVOICE",
          referenceType: "PURCHASE",
          referenceId: newPurchase.id,
          referenceNo: purchaseCode,
          credit: totalBillAmount,
          debit: paidNum,
          date: purDate,
          note: `Purchase Bill #${purchaseCode}`,
          userId,
        },
        tx
      );

      // 6. Record Financial Outflow if payment made
      if (paidNum > 0) {
        const financialAccount = await getAccountByPaymentMethod(payment_method, tx);
        if (financialAccount) {
          await recordFinancialTransaction(
            {
              accountId: financialAccount.id,
              transactionType: "OUTFLOW",
              amount: paidNum,
              referenceType: "PURCHASE_PAYMENT",
              referenceId: newPurchase.id,
              referenceNo: purchaseCode,
              date: purDate,
              note: `Payment made to supplier for Purchase #${purchaseCode} (${payment_method || "Cash"})`,
              userId,
            },
            tx
          );
        }
      }

      // 7. Record Audit Log
      await logAudit(
        {
          userId,
          action: "CREATE",
          entityType: "Purchases",
          entityId: String(newPurchase.id),
          newValues: {
            description: `Recorded purchase inward "${purchaseCode}" for ৳ ${totalBillAmount.toLocaleString()} (Paid: ৳ ${paidNum}, Due: ৳ ${dueNum.toLocaleString()})`,
            purchase_id: purchaseCode,
            total: totalBillAmount,
            paid: paidNum,
            supplier_id,
          },
        },
        tx
      );

      return newPurchase;
    });

    return NextResponse.json({
      status: "success",
      message: "Purchase inward recorded and stock updated successfully!",
      id: Number(result.id),
      purchase_id: result.purchase_id,
    });
  } catch (error: any) {
    console.error("Purchase Inward Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to record purchase" },
      { status: 500 }
    );
  }
}
