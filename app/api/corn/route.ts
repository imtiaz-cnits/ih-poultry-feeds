import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { recordStockMovement } from "@/lib/stock-service";
import { recordPartyTransaction } from "@/lib/party-ledger-service";
import { recordFinancialTransaction, getAccountByPaymentMethod } from "@/lib/financial-service";
import { logAudit } from "@/lib/audit-service";
import { formatUnitBangla } from "@/lib/tiles-calculator";

export const dynamic = "force-dynamic";

function parseBagWeightKg(productName: string, fallback = 50): number {
  const m = String(productName || "").match(/(\d+(?:\.\d+)?)\s*(?:কেজি|kg)/i);
  if (m) {
    const val = parseFloat(m[1]);
    if (val > 0) return val;
  }
  return fallback;
}

function isCornProduct(p: { product_name?: string | null; categories?: { category_name?: string | null } | null }): boolean {
  const name = (p.product_name || "").toLowerCase();
  const cat = (p.categories?.category_name || "").toLowerCase();
  return (
    name.includes("ভুট্টা") ||
    name.includes("corn") ||
    name.includes("maize") ||
    cat.includes("ভুট্টা") ||
    cat.includes("corn")
  );
}

export async function GET() {
  try {
    const allProducts = await prisma.products.findMany({
      where: { status: { not: "deleted" } },
      orderBy: { id: "desc" },
      include: {
        categories: { select: { id: true, category_name: true } },
        units: { select: { id: true, unit_name: true } },
        brands: { select: { id: true, name: true } },
      },
    });

    const cornProductsRaw = allProducts.filter(isCornProduct);
    const cornIds = cornProductsRaw.map((p) => p.id);

    const [cornPurchasesRaw, cornSalesRaw, suppliersRaw] = await Promise.all([
      cornIds.length > 0
        ? prisma.purchases.findMany({
            where: {
              purchase_order_details: { some: { product_id: { in: cornIds } } },
            },
            orderBy: { id: "desc" },
            take: 150,
            include: {
              suppliers: { select: { id: true, name: true, company: true, mobile: true } },
              purchase_order_details: {
                where: { product_id: { in: cornIds } },
                include: {
                  products: { include: { units: { select: { unit_name: true } } } },
                },
              },
              purchase_payment_details: true,
            },
          })
        : [],
      cornIds.length > 0
        ? prisma.order_details.findMany({
            where: { product_id: { in: cornIds } },
            orderBy: { id: "desc" },
            take: 150,
            include: {
              orders: {
                select: {
                  id: true,
                  order_no: true,
                  invoice_date: true,
                  created_at: true,
                  customers: { select: { id: true, customer_name: true, mobile: true } },
                },
              },
              products: { select: { product_name: true } },
            },
          })
        : [],
      prisma.suppliers.findMany({
        orderBy: { id: "desc" },
      }),
    ]);

    const purchaseIds = cornPurchasesRaw.map((p) => p.id);
    const purchaseMovements =
      purchaseIds.length > 0
        ? await prisma.stock_movements.findMany({
            where: { reference_type: "PURCHASE", reference_id: { in: purchaseIds } },
            select: { reference_id: true, product_id: true, note: true },
          })
        : [];
    const mvNoteMap = new Map<string, string>();
    for (const m of purchaseMovements) {
      if (m.reference_id && m.note) mvNoteMap.set(`${m.reference_id}:${m.product_id}`, m.note);
    }

    let totalStockBags = 0;
    let totalStockKg = 0;
    let totalStockValue = 0;

    const cornProducts = cornProductsRaw.map((p) => {
      const qty = parseFloat(p.quantity || "0") || 0;
      const costPrice = parseFloat(p.cost_price || "0") || 0;
      const sellPrice = parseFloat(p.sell_price || "0") || 0;
      const unitBangla = formatUnitBangla(p.units?.unit_name || "বস্তা");
      const bagWeightKg = parseBagWeightKg(p.product_name, 50);
      const isBag = unitBangla === "বস্তা";
      const eqKg = isBag ? qty * bagWeightKg : unitBangla === "মণ" ? qty * 40 : qty;
      const eqBags = isBag ? qty : bagWeightKg > 0 ? eqKg / bagWeightKg : 0;

      totalStockBags += eqBags;
      totalStockKg += eqKg;
      totalStockValue += qty * costPrice;

      return {
        id: Number(p.id),
        product_name: p.product_name,
        product_code: Array.isArray(p.product_code) ? (p.product_code as string[])[0] : "",
        quantity: Number(qty.toFixed(3)),
        unit: unitBangla,
        bag_weight_kg: bagWeightKg,
        equivalent_kg: Number(eqKg.toFixed(2)),
        equivalent_mon: Number((eqKg / 40).toFixed(2)),
        cost_price: costPrice,
        sell_price: sellPrice,
        stock_value: Number((qty * costPrice).toFixed(2)),
        category_id: Number(p.category_id),
        category_name: p.categories?.category_name || "ভুট্টা (Corn)",
      };
    });

    let totalPurchasedAmount = 0;
    const purchaseHistory = cornPurchasesRaw.map((p) => {
      const firstDetail = p.purchase_order_details[0];
      const note = firstDetail ? mvNoteMap.get(`${p.id}:${firstDetail.product_id}`) || "" : "";
      const unitMatch = note.match(/\[UNIT:([^\]]+)\]/);
      const qtyMatch = note.match(/\[INPUT_QTY:([^\]]+)\]/);
      const costMatch = note.match(/\[INPUT_COST:([^\]]+)\]/);

      const cornSubtotal = p.purchase_order_details.reduce(
        (s, d) => s + (parseFloat(d.subtotal || "0") || 0),
        0
      );
      totalPurchasedAmount += cornSubtotal;

      return {
        id: Number(p.id),
        purchase_id: p.purchase_id,
        date: p.date ? p.date.toISOString().split("T")[0] : p.created_at.toISOString().split("T")[0],
        supplier_id: Number(p.supplier_id),
        supplier_name: p.suppliers?.name || "N/A",
        supplier_company: p.suppliers?.company || "",
        product_name: firstDetail?.products?.product_name || "ভুট্টা",
        quantity: qtyMatch ? parseFloat(qtyMatch[1]) : parseFloat(firstDetail?.quantity || "0") || 0,
        unit: formatUnitBangla(unitMatch ? unitMatch[1] : firstDetail?.products?.units?.unit_name || "বস্তা"),
        cost_price: costMatch ? parseFloat(costMatch[1]) : parseFloat(firstDetail?.cost_price || "0") || 0,
        total_amount: Number(cornSubtotal.toFixed(2)),
        paid_amount: parseFloat(p.paid_amount || "0") || 0,
        due_amount: parseFloat(p.due_amount || "0") || 0,
        payment_method: p.purchase_payment_details?.[0]?.payment_method || "Cash",
      };
    });

    let totalSoldAmount = 0;
    const salesHistory = cornSalesRaw.map((d) => {
      const qty = parseFloat(d.quantity || "0") || 0;
      const rate = parseFloat(d.selling_price || "0") || 0;
      const lineTotal = Number((qty * rate).toFixed(2));
      totalSoldAmount += lineTotal;
      return {
        id: Number(d.id),
        order_id: d.orders ? Number(d.orders.id) : 0,
        order_no: d.orders?.order_no || "N/A",
        date: d.orders?.invoice_date
          ? d.orders.invoice_date.toISOString().split("T")[0]
          : d.orders?.created_at?.toISOString().split("T")[0] || "",
        customer_id: d.orders?.customers ? Number(d.orders.customers.id) : 0,
        customer_name: d.orders?.customers?.customer_name || "নগদ / খুচরা কাস্টমার",
        product_name: d.products?.product_name || "ভুট্টা",
        quantity: qty,
        selling_price: rate,
        total_amount: lineTotal,
      };
    });

    const suppliers = suppliersRaw
      .filter((s: any) => String(s.supplier_status || "ACTIVE").toUpperCase() !== "CLOSED" && !String(s.note || "").includes("[CLOSED]"))
      .map((s) => ({
        id: Number(s.id),
        supplier_id: s.supplier_id,
        name: s.name,
        company: s.company,
        mobile: s.mobile,
        purchase_payable_amount: parseFloat(s.purchase_payable_amount || "0") || 0,
      }));

    const stockedCornProducts = cornProducts.filter((p) => p.quantity > 0);

    return NextResponse.json({
      status: "success",
      data: {
        summary: {
          total_products: stockedCornProducts.length,
          total_corn_types: cornProducts.length,
          total_stock_bags: Number(totalStockBags.toFixed(2)),
          total_stock_kg: Number(totalStockKg.toFixed(2)),
          total_stock_mon: Number((totalStockKg / 40).toFixed(2)),
          total_stock_value: Number(totalStockValue.toFixed(2)),
          total_purchased_amount: Number(totalPurchasedAmount.toFixed(2)),
          total_sold_amount: Number(totalSoldAmount.toFixed(2)),
        },
        corn_products: cornProducts,
        stocked_corn_products: stockedCornProducts,
        corn_types: cornProducts,
        purchase_history: purchaseHistory,
        sales_history: salesHistory,
        suppliers,
      },
    });
  } catch (error: any) {
    console.error("Corn GET Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "ভুট্টা ডাটা লোড করতে ব্যর্থ" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;
    const userId = BigInt(authResult.user.id);

    const body = await req.json();
    const {
      action,
      product_id,
      product_name,
      bag_weight_kg = 50,
      supplier_id,
      unit = "bag",
      amount,
      cost_price_per_unit,
      cost_price,
      sell_price,
      paid_amount = 0,
      payment_method = "Cash",
      date,
      note,
    } = body;

    // Option A: Create a new Corn product definition cleanly
    if (action === "CREATE_PRODUCT") {
      const pName = String(product_name || "").trim();
      if (!pName) {
        return NextResponse.json({ status: "fail", message: "ভুট্টার পণ্যের নাম দিন" }, { status: 400 });
      }
      const created = await prisma.$transaction(async (tx) => {
        let cornCat = await tx.categories.findFirst({
          where: {
            OR: [{ category_name: { contains: "ভুট্টা" } }, { category_name: { contains: "Corn" } }],
          },
        });
        if (!cornCat) {
          cornCat = await tx.categories.create({
            data: { category_name: "ভুট্টা (Corn)", status: "active", user_id: userId },
          });
        }
        let bagUnit = await tx.units.findFirst({
          where: { OR: [{ unit_name: { contains: "বস্তা" } }, { unit_name: { contains: "Bag" } }] },
        });
        if (!bagUnit) {
          bagUnit = await tx.units.create({
            data: { unit_name: "বস্তা (Bag)", status: "active", user_id: userId },
          });
        }
        let brand = await tx.brands.findFirst();
        if (!brand) {
          brand = await tx.brands.create({ data: { name: "General", status: "active", user_id: userId } });
        }
        const count = await tx.products.count();
        return await tx.products.create({
          data: {
            product_name: pName,
            product_code: [`CORN-${Date.now().toString().slice(-4)}-${count + 1}`],
            quantity: "0",
            cost_price: String(parseFloat(cost_price || "0") || 0),
            sell_price: String(parseFloat(sell_price || "0") || 0),
            status: "active",
            brand_id: brand.id,
            category_id: cornCat.id,
            unit_id: bagUnit.id,
            user_id: userId,
          },
        });
      });

      return NextResponse.json({
        status: "success",
        message: `"${created.product_name}" ভুট্টা পণ্য যুক্ত হয়েছে!`,
        id: Number(created.id),
      });
    }

    // Option B: Corn Stock-In Purchase (Cash / Supplier Credit — No Exchange; supports compound মণ+কেজি / বস্তা+কেজি)
    const rawAmount = parseFloat(String(amount || "0")) || 0;
    const extraKgNum = Math.max(0, parseFloat(String(body.extra_kg || "0")) || 0);
    if (!supplier_id) {
      return NextResponse.json({ status: "fail", message: "সরবরাহকারী নির্বাচন করুন" }, { status: 400 });
    }
    if (!product_id) {
      return NextResponse.json({ status: "fail", message: "ভুট্টা পণ্য নির্বাচন করুন" }, { status: 400 });
    }
    if (rawAmount <= 0 && extraKgNum <= 0) {
      return NextResponse.json({ status: "fail", message: "সঠিক পরিমাণ লিখুন" }, { status: 400 });
    }

    const inputCost = parseFloat(String(cost_price_per_unit ?? cost_price ?? "0")) || 0;
    const cashPaid = Math.max(0, parseFloat(String(paid_amount || "0")) || 0);
    const purDate = date ? new Date(date) : new Date();
    const suppId = BigInt(supplier_id);
    const prodId = BigInt(product_id);
    const unitLower = String(unit || "bag").toLowerCase();

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRawUnsafe("SELECT id, quantity FROM products WHERE id = ? FOR UPDATE", prodId);

      const prod = await tx.products.findUnique({
        where: { id: prodId },
        include: { units: { select: { unit_name: true } } },
      });
      if (!prod) throw new Error("ভুট্টা পণ্য খুঁজে পাওয়া যায়নি");

      const supplier = await tx.suppliers.findUnique({ where: { id: suppId } });
      if (!supplier) throw new Error("সরবরাহকারী খুঁজে পাওয়া যায়নি");

      const bagWeight = parseBagWeightKg(prod.product_name, Number(bag_weight_kg) || 50);
      const dbUnitBangla = formatUnitBangla(prod.units?.unit_name || "বস্তা");
      const isBagStock = dbUnitBangla === "বস্তা";

      let effQty = rawAmount;
      let billUnits = rawAmount;
      if (isBagStock) {
        if (unitLower === "mon" || unitLower === "maund" || unitLower === "মণ") {
          const totalKg = rawAmount * 40 + extraKgNum;
          effQty = Number((totalKg / bagWeight).toFixed(4));
          billUnits = totalKg / 40;
        } else if (unitLower === "kg" || unitLower === "কেজি") {
          effQty = Number((rawAmount / bagWeight).toFixed(4));
          billUnits = rawAmount;
        } else if (unitLower === "gram" || unitLower === "গ্রাম" || unitLower === "gm") {
          effQty = Number((rawAmount / 1000 / bagWeight).toFixed(4));
          billUnits = rawAmount;
        } else {
          const totalKg = rawAmount * bagWeight + extraKgNum;
          effQty = Number((totalKg / bagWeight).toFixed(4));
          billUnits = effQty;
        }
      } else {
        if (unitLower === "mon" || unitLower === "maund" || unitLower === "মণ") {
          effQty = rawAmount * 40 + extraKgNum;
          billUnits = effQty / 40;
        } else if (unitLower === "bag" || unitLower === "বস্তা") {
          effQty = rawAmount * bagWeight + extraKgNum;
          billUnits = effQty / bagWeight;
        } else if (unitLower === "gram" || unitLower === "গ্রাম" || unitLower === "gm") {
          effQty = rawAmount / 1000;
          billUnits = rawAmount;
        }
      }

      const lineTotal = Number((billUnits * inputCost).toFixed(2));
      const effUnitCost = effQty > 0 ? Number((lineTotal / effQty).toFixed(2)) : inputCost;
      const dueAmount = Math.max(0, Number((lineTotal - cashPaid).toFixed(2)));
      const purchaseCode = `CORN-${purDate.toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;

      let cornBu = await tx.business_units.findUnique({ where: { code: "CORN" } });
      if (!cornBu) {
        cornBu = await tx.business_units.create({
          data: { code: "CORN", name: "ভুট্টা ট্রেডিং (Corn — নগদ বিক্রয়)", status: "active", user_id: userId },
        });
      }

      const prevPayable = parseFloat(supplier.purchase_payable_amount || "0") || 0;
      const nextPayable = Number((prevPayable + dueAmount).toFixed(2));

      const newPurchase = await tx.purchases.create({
        data: {
          purchase_id: purchaseCode,
          referance_no: "CORN-STOCK-IN",
          grand_subtotal: String(lineTotal),
          delivery_charge: 0,
          paid_amount: String(cashPaid),
          due_amount: String(dueAmount),
          purchase_payable_amount: String(nextPayable),
          date: purDate,
          supplier_id: suppId,
          user_id: userId,
        },
      });

      await tx.purchase_order_details.create({
        data: {
          purchase_id: newPurchase.id,
          product_id: prodId,
          quantity: String(effQty),
          cost_price: String(effUnitCost),
          subtotal: String(lineTotal),
          user_id: userId,
        },
      });

      const displayUnit = formatUnitBangla(unit);
      await recordStockMovement(
        {
          productId: prodId,
          businessUnitId: cornBu.id,
          movementType: "PURCHASE_INWARD",
          quantity: effQty,
          unitPrice: effUnitCost,
          referenceType: "PURCHASE",
          referenceId: newPurchase.id,
          referenceNo: purchaseCode,
          date: purDate,
          note: `${note ? `${note} | ` : ""}ভুট্টা ক্রয় #${purchaseCode} | [UNIT:${displayUnit}][INPUT_QTY:${rawAmount}][INPUT_COST:${inputCost}]`,
          userId,
        },
        tx
      );

      await tx.purchase_payment_details.create({
        data: {
          purchases_id: newPurchase.id,
          paid_amount: cashPaid,
          payment_method: payment_method || "Cash",
          payment_status: dueAmount <= 0 ? "Paid" : cashPaid > 0 ? "Partial" : "Due",
          purchase_due_collection_date: purDate,
          user_id: userId,
        },
      });

      if (effUnitCost > 0) {
        await tx.products.update({
          where: { id: prodId },
          data: { cost_price: String(effUnitCost) },
        });
      }

      await recordPartyTransaction(
        {
          partyType: "SUPPLIER",
          supplierId: suppId,
          businessUnitId: cornBu.id,
          transactionType: "INVOICE",
          debit: 0,
          credit: dueAmount,
          referenceType: "PURCHASE",
          referenceId: newPurchase.id,
          referenceNo: purchaseCode,
          date: purDate,
          note: `ভুট্টা ক্রয় #${purchaseCode} (${rawAmount} ${displayUnit})`,
          userId,
        },
        tx
      );

      if (cashPaid > 0) {
        const account = await getAccountByPaymentMethod(payment_method || "Cash", tx);
        if (account?.id) {
          await recordFinancialTransaction(
            {
              accountId: account.id,
              businessUnitId: cornBu.id,
              transactionType: "OUTFLOW",
              amount: cashPaid,
              referenceType: "PURCHASE_PAYMENT",
              referenceId: newPurchase.id,
              referenceNo: purchaseCode,
              date: purDate,
              note: `ভুট্টা ক্রয় পরিশোধ (${supplier.name})`,
              userId,
            },
            tx
          );
        }
      }

      await logAudit(
        {
          userId,
          action: "CREATE",
          entityType: "Purchases",
          entityId: String(newPurchase.id),
          newValues: {
            purchase_id: purchaseCode,
            product_name: prod.product_name,
            input: `${rawAmount} ${displayUnit}`,
            total_bill: lineTotal,
            paid: cashPaid,
            due: dueAmount,
          },
        },
        tx
      );

      return { purchase_id: purchaseCode, effQty, total_bill: lineTotal };
    });

    return NextResponse.json({
      status: "success",
      message: `ভুট্টার স্টক সফলভাবে যুক্ত হয়েছে! (${result.purchase_id})`,
      data: result,
    });
  } catch (error: any) {
    console.error("Corn POST Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "ভুট্টা স্টক সংরক্ষণ করা যায়নি" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;
    const body = await req.json();
    const { id, product_name, cost_price, sell_price, quantity } = body;
    if (!id) {
      return NextResponse.json({ status: "fail", message: "পণ্য আইডি আবশ্যক" }, { status: 400 });
    }

    const updated = await prisma.products.update({
      where: { id: BigInt(id) },
      data: {
        ...(product_name ? { product_name: String(product_name).trim() } : {}),
        ...(cost_price !== undefined ? { cost_price: String(cost_price) } : {}),
        ...(sell_price !== undefined ? { sell_price: String(sell_price) } : {}),
        ...(quantity !== undefined ? { quantity: String(quantity) } : {}),
      },
    });

    return NextResponse.json({
      status: "success",
      message: "ভুট্টা পণ্যের তথ্য হালনাগাদ হয়েছে!",
      id: Number(updated.id),
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: "fail", message: error?.message || "আপডেট ব্যর্থ হয়েছে" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ status: "fail", message: "ভুট্টার ধরন আইডি আবশ্যক" }, { status: 400 });
    }

    const prodId = BigInt(id);
    const existing = await prisma.products.findUnique({ where: { id: prodId } });
    if (!existing) {
      return NextResponse.json({ status: "fail", message: "ভুট্টার ধরন খুঁজে পাওয়া যায়নি" }, { status: 404 });
    }

    const [purchaseCount, orderCount, movementCount] = await Promise.all([
      prisma.purchase_order_details.count({ where: { product_id: prodId } }),
      prisma.order_details.count({ where: { product_id: prodId } }),
      prisma.stock_movements.count({ where: { product_id: prodId } }),
    ]);

    if (purchaseCount > 0 || orderCount > 0 || movementCount > 0) {
      await prisma.products.update({
        where: { id: prodId },
        data: { status: "deleted", quantity: "0" },
      });
    } else {
      await prisma.products.delete({ where: { id: prodId } });
    }

    return NextResponse.json({
      status: "success",
      message: `"${existing.product_name}" ভুট্টার ধরন সফলভাবে মুছে ফেলা হয়েছে!`,
    });
  } catch (error: any) {
    console.error("Corn DELETE Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "মুছে ফেলা যায়নি" },
      { status: 500 }
    );
  }
}
