import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/auth";
import { recordStockMovement } from "@/lib/stock-service";
import { recordPartyTransaction } from "@/lib/party-ledger-service";
import { recordFinancialTransaction, getAccountByPaymentMethod } from "@/lib/financial-service";
import { recordActivity } from "@/lib/audit-service";
import { getMonthKey } from "@/lib/feed-egg-barter-service";

export const dynamic = "force-dynamic";

async function ensureFeedProductByCategory(
  tx: Prisma.TransactionClient,
  category: "POULTRY" | "FISH",
  bagWeight: number,
  costPerBag: number,
  userId: bigint
) {
  const isFish = category === "FISH";

  // Try to find existing feed product for this target_type
  const existingFeedMeta = await tx.feed_products.findFirst({
    where: { target_type: isFish ? "FISH" : "POULTRY" },
    include: { products: true },
    orderBy: { id: "asc" },
  });

  if (existingFeedMeta && existingFeedMeta.products && existingFeedMeta.products.status !== "deleted") {
    return existingFeedMeta.products;
  }

  // Fallback: search products by name
  const allActive = await tx.products.findMany({
    where: { status: "active" },
    include: { feed_products: true },
    orderBy: { id: "asc" },
  });

  const matched = allActive.find((p) => {
    const n = (p.product_name || "").toLowerCase();
    const isFeed = n.includes("feed") || n.includes("ফিড") || n.includes("খাবার");
    if (!isFeed) return false;
    const prodIsFish =
      p.feed_products?.target_type === "FISH" || n.includes("fish") || n.includes("মাছ");
    return isFish ? prodIsFish : !prodIsFish;
  });

  if (matched) {
    if (!matched.feed_products) {
      await tx.feed_products.create({
        data: {
          product_id: matched.id,
          feed_type: isFish ? "Fish Feed" : "Poultry Feed",
          target_type: isFish ? "FISH" : "POULTRY",
          bag_weight_kg: new Prisma.Decimal(bagWeight.toFixed(2)),
          user_id: userId,
        },
      });
    }
    return matched;
  }

  // Auto-create default references & feed product if none exist
  let brand = await tx.brands.findFirst({ orderBy: { id: "asc" } });
  if (!brand) {
    brand = await tx.brands.create({
      data: { name: "General", status: "active", user_id: userId },
    });
  }
  let cat = await tx.categories.findFirst({
    where: {
      OR: [
        { category_name: { contains: "Feed" } },
        { category_name: { contains: "ফিড" } },
      ],
    },
  });
  if (!cat) {
    cat = await tx.categories.create({
      data: { category_name: "ফিড (Feed)", status: "active", user_id: userId },
    });
  }
  let unit = await tx.units.findFirst({
    where: {
      OR: [
        { unit_name: { contains: "বস্তা" } },
        { unit_name: { contains: "Bag" } },
      ],
    },
  });
  if (!unit) {
    unit = await tx.units.create({
      data: { unit_name: "বস্তা (Bag)", status: "active", user_id: userId },
    });
  }

  const created = await tx.products.create({
    data: {
      product_name: isFish ? "মাছের ফিড (Fish Feed)" : "মুরগির ফিড (Poultry Feed)",
      product_code: [isFish ? "FEED-FISH-01" : "FEED-POULTRY-01"],
      quantity: "0",
      cost_price: costPerBag.toFixed(2),
      sell_price: costPerBag.toFixed(2),
      status: "active",
      brand_id: brand.id,
      category_id: cat.id,
      unit_id: unit.id,
      user_id: userId,
    },
  });

  await tx.feed_products.create({
    data: {
      product_id: created.id,
      feed_type: isFish ? "Fish Feed" : "Poultry Feed",
      target_type: isFish ? "FISH" : "POULTRY",
      bag_weight_kg: new Prisma.Decimal(bagWeight.toFixed(2)),
      user_id: userId,
    },
  });

  return created;
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const body = await req.json();

    // Quick Create Feed Product (from + button in Add Feed Stock modal — Req 10)
    if (body.action === "CREATE_FEED_PRODUCT") {
      const feedName = String(body.product_name || "").trim();
      const feedCat: "POULTRY" | "FISH" =
        String(body.category || "POULTRY").toUpperCase() === "FISH" ? "FISH" : "POULTRY";
      const bagKg = Math.max(1, parseFloat(body.bag_weight_kg || (feedCat === "FISH" ? "25" : "50")) || 50);
      const costP = Math.max(0, parseFloat(body.cost_price || "0") || 0);
      const sellP = Math.max(0, parseFloat(body.sell_price || body.cost_price || "0") || 0);
      const userId = BigInt(authResult.user.id);

      if (!feedName) {
        return NextResponse.json(
          { status: "fail", message: "ফিডের নাম লিখুন" },
          { status: 400 }
        );
      }

      const created = await prisma.$transaction(async (tx) => {
        let brand = await tx.brands.findFirst({ orderBy: { id: "asc" } });
        if (!brand) {
          brand = await tx.brands.create({ data: { name: "CP Bangladesh", status: "active", user_id: userId } });
        }
        let cat = await tx.categories.findFirst({
          where: {
            OR: [
              { category_name: { contains: "ফিড" } },
              { category_name: { contains: "Feed" } },
            ],
          },
        });
        if (!cat) {
          cat = await tx.categories.create({ data: { category_name: "ফিড (Feed)", status: "active", user_id: userId } });
        }
        let unit = await tx.units.findFirst({
          where: {
            OR: [{ unit_name: { contains: "বস্তা" } }, { unit_name: { contains: "Bag" } }],
          },
        });
        if (!unit) {
          unit = await tx.units.create({ data: { unit_name: "বস্তা (Bag)", status: "active", user_id: userId } });
        }

        const code = `${feedCat === "FISH" ? "FEED-F" : "FEED-P"}-${Math.floor(1000 + Math.random() * 9000)}`;
        const prod = await tx.products.create({
          data: {
            product_name: feedName,
            product_code: [code],
            quantity: "0",
            cost_price: costP.toFixed(2),
            sell_price: sellP.toFixed(2),
            status: "active",
            brand_id: brand.id,
            category_id: cat.id,
            unit_id: unit.id,
            user_id: userId,
          },
        });

        await tx.feed_products.create({
          data: {
            product_id: prod.id,
            feed_type: feedCat === "FISH" ? "Fish Feed" : "Poultry Feed",
            target_type: feedCat,
            bag_weight_kg: new Prisma.Decimal(bagKg.toFixed(2)),
            user_id: userId,
          },
        });

        return {
          id: Number(prod.id),
          product_name: prod.product_name,
          product_code: code,
          target_type: feedCat,
          bag_weight_kg: bagKg,
          cost_price: costP,
          sell_price: sellP,
          quantity: 0,
        };
      });

      return NextResponse.json({
        status: "success",
        message: `নতুন ফিড "${created.product_name}" সফলভাবে যুক্ত হয়েছে!`,
        data: created,
      });
    }

    const {
      category = "POULTRY",
      product_id,
      supplier_id,
      unit,
      amount,
      extra_kg = 0,
      bag_weight_kg = 50,
      cost_price_per_bag,
      cost_price,
      paid_amount = 0,
      payment_method = "Cash",
      add_to_stock = true,
      apply_egg_credit = true,
      date,
      note,
    } = body;

    const suppIdNum = Number(supplier_id || 0);
    const rawAmount = parseFloat(amount) || 0;
    const extraKgNum = Math.max(0, parseFloat(extra_kg || "0") || 0);
    const bagWeight = parseFloat(bag_weight_kg) || 50;

    if (!suppIdNum) {
      return NextResponse.json(
        { status: "fail", message: "অনুগ্রহ করে সরবরাহকারী (Supplier) নির্বাচন করুন" },
        { status: 400 }
      );
    }

    if (rawAmount <= 0 && extraKgNum <= 0) {
      return NextResponse.json(
        { status: "fail", message: "সঠিক স্টক পরিমাণ আবশ্যক" },
        { status: 400 }
      );
    }

    // Unit conversion: support bag (বস্তা) + extra kg, mon/maund (মণ = 40 kg) + extra kg, kg (কেজি), gram (গ্রাম)
    let bags = 0;
    let totalKg = 0;
    const unitLower = String(unit || "bag").toLowerCase();

    if (unitLower === "mon" || unitLower === "maund" || unitLower === "মণ") {
      totalKg = rawAmount * 40 + extraKgNum;
      bags = bagWeight > 0 ? totalKg / bagWeight : totalKg;
    } else if (unitLower === "kg" || unitLower === "কেজি") {
      totalKg = rawAmount;
      bags = bagWeight > 0 ? totalKg / bagWeight : totalKg;
    } else if (unitLower === "gram" || unitLower === "গ্রাম" || unitLower === "gm") {
      totalKg = rawAmount / 1000;
      bags = bagWeight > 0 ? totalKg / bagWeight : totalKg;
    } else {
      totalKg = rawAmount * bagWeight + extraKgNum;
      bags = bagWeight > 0 ? totalKg / bagWeight : rawAmount;
    }

    const costPerBag = parseFloat(cost_price_per_bag ?? cost_price) || 0;
    const totalBill = Number((bags * costPerBag).toFixed(2));
    const cashPaid = Math.max(0, Number(paid_amount || 0));
    const movementDate = date ? new Date(date) : new Date();
    const feedCat: "POULTRY" | "FISH" = String(category).toUpperCase() === "FISH" ? "FISH" : "POULTRY";
    const userId = BigInt(authResult.user.id);
    const purchaseRef = `FEED-${movementDate.toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;

    const result = await prisma.$transaction(async (tx) => {
      const supplier = await tx.suppliers.findUnique({ where: { id: BigInt(suppIdNum) } });
      if (!supplier) {
        throw new Error("নির্বাচিত সরবরাহকারী খুঁজে পাওয়া যায়নি");
      }

      let product = product_id
        ? await tx.products.findUnique({ where: { id: BigInt(product_id) } })
        : null;
      if (!product || product.status === "deleted") {
        product = await ensureFeedProductByCategory(tx, feedCat, bagWeight, costPerBag, userId);
      }

      let feedBu = await tx.business_units.findUnique({ where: { code: "FEED" } });
      if (!feedBu) {
        feedBu = await tx.business_units.create({
          data: {
            code: "FEED",
            name: "পোল্ট্রি ও মাছের খাদ্য ব্যবসা",
            status: "active",
            user_id: userId,
          },
        });
      }

      // Egg credit carryover is customer-side for IH Poultry Feeds (not supplier-side)
      const eggCreditApplied = 0;

      const effectivePaid = Number(Math.min(totalBill, cashPaid + eggCreditApplied).toFixed(2));
      const effectiveDue = Number(Math.max(0, totalBill - effectivePaid).toFixed(2));

      const unitDisplay =
        unitLower === "mon" || unitLower === "maund" || unitLower === "মণ"
          ? extraKgNum > 0
            ? `${rawAmount} মণ ${extraKgNum} কেজি`
            : `${rawAmount} মণ`
          : unitLower === "kg" || unitLower === "কেজি"
          ? `${rawAmount} কেজি`
          : unitLower === "gram" || unitLower === "গ্রাম" || unitLower === "gm"
          ? `${rawAmount} গ্রাম`
          : extraKgNum > 0
          ? `${rawAmount} বস্তা ${extraKgNum} কেজি`
          : `${rawAmount} বস্তা`;

      const catBangla = feedCat === "FISH" ? "মাছের ফিড" : "মুরগির ফিড";
      const shouldAddToStock = add_to_stock !== false;

      // 1. Record Stock Movement (Manual Opt-Out supported for direct market sales — Req 14)
      let newStockQty = parseFloat(product.quantity || "0") || 0;
      if (shouldAddToStock) {
        const stockMovement = await recordStockMovement(
          {
            productId: product.id,
            businessUnitId: feedBu.id,
            movementType: "PURCHASE_INWARD",
            quantity: bags,
            unitPrice: costPerBag,
            referenceType: "PURCHASE",
            referenceNo: purchaseRef,
            date: movementDate,
            note: note
              ? `${note} | সাপ্লায়ার: ${supplier.name} | ইনপুট: ${unitDisplay} (${totalKg.toFixed(2)} কেজি / ${bags.toFixed(2)} বস্তা)`
              : `${catBangla} স্টক ইন (${supplier.name}): ${unitDisplay} (${totalKg.toFixed(2)} কেজি / ${bags.toFixed(2)} বস্তা)`,
            userId: authResult.user.id,
          },
          tx
        );
        newStockQty = stockMovement.newStock;
      }

      // Update product cost price & feed bag weight
      if (costPerBag > 0) {
        await tx.products.update({
          where: { id: product.id },
          data: { cost_price: costPerBag.toFixed(2) },
        });
      }
      await tx.feed_products.upsert({
        where: { product_id: product.id },
        update: { bag_weight_kg: new Prisma.Decimal(bagWeight.toFixed(2)) },
        create: {
          product_id: product.id,
          feed_type: feedCat === "FISH" ? "Fish Feed" : "Poultry Feed",
          target_type: feedCat,
          bag_weight_kg: new Prisma.Decimal(bagWeight.toFixed(2)),
          user_id: userId,
        },
      });

      // 2. Create Purchase Record under Supplier (so Supplier Profile displays all feed purchases, paid & due!)
      const currentPayableBefore = parseFloat(supplier.purchase_payable_amount || "0") || 0;
      const newPurchase = await tx.purchases.create({
        data: {
          purchase_id: purchaseRef,
          referance_no: `${catBangla} (${unitDisplay})${eggCreditApplied > 0 ? ` • ডিম ক্রেডিট -৳${eggCreditApplied}` : ""}`,
          grand_subtotal: totalBill.toFixed(2),
          paid_amount: effectivePaid.toFixed(2),
          due_amount: effectiveDue.toFixed(2),
          purchase_payable_amount: (currentPayableBefore + effectiveDue).toFixed(2),
          date: movementDate,
          supplier_id: BigInt(suppIdNum),
          user_id: userId,
        },
      });

      const purchaseDetail = await tx.purchase_order_details.create({
        data: {
          product_id: product.id,
          purchase_id: newPurchase.id,
          quantity: bags.toFixed(3),
          cost_price: costPerBag.toFixed(2),
          subtotal: totalBill.toFixed(2),
          user_id: userId,
        },
      });

      if (effectivePaid > 0) {
        await tx.purchase_payment_details.create({
          data: {
            purchases_id: newPurchase.id,
            purchase_order_details_id: purchaseDetail.id,
            paid_amount: new Prisma.Decimal(effectivePaid.toFixed(2)),
            discount_amount: new Prisma.Decimal("0.00"),
            payment_method:
              eggCreditApplied > 0 && cashPaid === 0
                ? "Egg Credit Carryover"
                : payment_method || "Cash",
            payment_status: effectiveDue <= 0 ? "Paid" : "Partial",
            purchase_due_collection_date: movementDate,
            user_id: userId,
          },
        });
      }

      // 3. Record Party Ledger & Update Supplier Payable
      if (totalBill > 0) {
        await recordPartyTransaction(
          {
            partyType: "SUPPLIER",
            supplierId: BigInt(suppIdNum),
            businessUnitId: feedBu.id,
            transactionType: "INVOICE",
            referenceType: "PURCHASE",
            referenceId: newPurchase.id,
            referenceNo: purchaseRef,
            credit: totalBill,
            debit: effectivePaid,
            date: movementDate,
            note: `${catBangla} ক্রয়: ${unitDisplay} @ ৳${costPerBag}/বস্তা (নগদ: ৳${cashPaid}${eggCreditApplied > 0 ? `, পূর্বের ডিম পাওনা কর্তন: ৳${eggCreditApplied}` : ""})`,
            userId: authResult.user.id,
          },
          tx
        );
      }

      // 4. Record Carryover Audit Marker (tracks carryover separately from cash paid!)
      if (eggCreditApplied > 0) {
        const updatedSupp = await tx.suppliers.findUnique({ where: { id: BigInt(suppIdNum) } });
        await tx.party_ledger_entries.create({
          data: {
            party_type: "SUPPLIER",
            supplier_id: BigInt(suppIdNum),
            business_unit_id: feedBu.id,
            transaction_type: "ADJUSTMENT",
            reference_type: "FEED_EGG_CARRYOVER",
            reference_id: newPurchase.id,
            reference_no: purchaseRef,
            debit: new Prisma.Decimal("0.00"),
            credit: new Prisma.Decimal(eggCreditApplied.toFixed(2)),
            balance: new Prisma.Decimal(
              (parseFloat(updatedSupp?.purchase_payable_amount || "0") || 0).toFixed(2)
            ),
            date: movementDate,
            note: `পূর্বের অতিরিক্ত ডিমের পাওনা থেকে ফিড বিল সমন্বয় (${purchaseRef}): ৳${eggCreditApplied.toFixed(2)}`,
            user_id: userId,
          },
        });
      }

      // 5. Financial Outflow if cash/bank paid
      if (cashPaid > 0) {
        const finAcc = await getAccountByPaymentMethod(payment_method, tx);
        if (finAcc) {
          await recordFinancialTransaction(
            {
              accountId: finAcc.id,
              businessUnitId: feedBu.id,
              transactionType: "OUTFLOW",
              amount: cashPaid,
              referenceType: "PURCHASE_PAYMENT",
              referenceId: newPurchase.id,
              referenceNo: purchaseRef,
              date: movementDate,
              note: `ফিড ক্রয় পরিশোধ (${supplier.name} - ${payment_method})`,
              userId: authResult.user.id,
            },
            tx
          );
        }
      }

      return {
        purchase_id: purchaseRef,
        supplier_name: supplier.name,
        product_name: product.product_name,
        added_bags: bags,
        total_kg: totalKg,
        total_bill: totalBill,
        cash_paid: cashPaid,
        egg_credit_applied: eggCreditApplied,
        due_amount: effectiveDue,
        new_quantity: newStockQty,
      };
    });

    await recordActivity({
      userId: authResult.user.id,
      action: "CREATE",
      module: "FEED",
      description: `Feed stock added from ${result.supplier_name}: ${result.product_name} (${bags.toFixed(2)} bags / ${totalKg.toFixed(2)} kg, Bill: ৳${result.total_bill}, Paid: ৳${result.cash_paid}, Egg Credit: ৳${result.egg_credit_applied}, Due: ৳${result.due_amount})`,
      req,
    });

    return NextResponse.json({
      status: "success",
      message:
        result.egg_credit_applied > 0
          ? `ফিড স্টক সফলভাবে যুক্ত হয়েছে! পূর্বের অতিরিক্ত ডিমের পাওনা ৳${result.egg_credit_applied.toLocaleString()} স্বয়ংক্রিয়ভাবে কর্তন করা হয়েছে।`
          : "ফিড স্টক ও সরবরাহকারীর হিসাব সফলভাবে যুক্ত হয়েছে!",
      data: result,
    });
  } catch (error: any) {
    console.error("Feed Stock In Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "ফিড স্টক যোগ করতে ব্যর্থ হয়েছে" },
      { status: 500 }
    );
  }
}

/**
 * PUT: Edit a Feed Stock Purchase Entry (syncs stock, supplier payable, ledger & financials)
 */
export async function PUT(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const body = await req.json();
    const {
      id,
      category = "POULTRY",
      supplier_id,
      unit = "bag",
      amount,
      bag_weight_kg = 50,
      cost_price_per_bag,
      cost_price,
      paid_amount = 0,
      payment_method = "Cash",
      date,
      note,
    } = body;

    if (!id) {
      return NextResponse.json({ status: "fail", message: "ফিড এন্ট্রি আইডি আবশ্যক" }, { status: 400 });
    }

    const purchaseId = BigInt(id);
    const suppIdNum = Number(supplier_id || 0);
    const rawAmount = parseFloat(amount);
    const bagWeight = parseFloat(bag_weight_kg) || 50;

    if (!suppIdNum) {
      return NextResponse.json({ status: "fail", message: "সরবরাহকারী নির্বাচন করুন" }, { status: 400 });
    }
    if (isNaN(rawAmount) || rawAmount <= 0) {
      return NextResponse.json({ status: "fail", message: "সঠিক পরিমাণ দিন" }, { status: 400 });
    }

    let newBags = 0;
    let newTotalKg = 0;
    const unitLower = String(unit || "bag").toLowerCase();
    if (unitLower === "mon" || unitLower === "maund" || unitLower === "মণ") {
      newTotalKg = rawAmount * 40;
      newBags = bagWeight > 0 ? newTotalKg / bagWeight : newTotalKg;
    } else if (unitLower === "kg" || unitLower === "কেজি") {
      newTotalKg = rawAmount;
      newBags = bagWeight > 0 ? newTotalKg / bagWeight : newTotalKg;
    } else if (unitLower === "gram" || unitLower === "গ্রাম" || unitLower === "gm") {
      newTotalKg = rawAmount / 1000;
      newBags = bagWeight > 0 ? newTotalKg / bagWeight : newTotalKg;
    } else {
      newBags = rawAmount;
      newTotalKg = newBags * bagWeight;
    }

    const newCostPerBag = parseFloat(cost_price_per_bag ?? cost_price) || 0;
    const newTotalBill = Number((newBags * newCostPerBag).toFixed(2));
    const newCashPaid = Math.max(0, Number(paid_amount || 0));
    const newDate = date ? new Date(date) : new Date();
    const feedCat: "POULTRY" | "FISH" = String(category).toUpperCase() === "FISH" ? "FISH" : "POULTRY";
    const userId = BigInt(authResult.user.id);

    const updatedResult = await prisma.$transaction(async (tx) => {
      const existing = await tx.purchases.findUnique({
        where: { id: purchaseId },
        include: {
          purchase_order_details: true,
          purchase_payment_details: true,
        },
      });
      if (!existing) {
        throw new Error("ফিড ক্রয় রেকর্ড পাওয়া যায়নি");
      }

      const newSupplier = await tx.suppliers.findUnique({ where: { id: BigInt(suppIdNum) } });
      if (!newSupplier) {
        throw new Error("নির্বাচিত সরবরাহকারী পাওয়া যায়নি");
      }

      const oldDetail = existing.purchase_order_details[0];
      const oldBags = oldDetail ? parseFloat(oldDetail.quantity || "0") || 0 : 0;
      const oldBill = parseFloat(existing.grand_subtotal || "0") || 0;
      const oldPaid = parseFloat(existing.paid_amount || "0") || 0;
      const oldDueDelta = Number((oldBill - oldPaid).toFixed(2));

      // Check if carryover credit was applied on this purchase
      const carryoverRow = await tx.party_ledger_entries.findFirst({
        where: {
          reference_type: "FEED_EGG_CARRYOVER",
          reference_id: existing.id,
        },
      });
      const carryoverAmt = carryoverRow ? Number(carryoverRow.credit || 0) : 0;

      const newEffectivePaid = Number(Math.min(newTotalBill, newCashPaid + carryoverAmt).toFixed(2));
      const newEffectiveDue = Number(Math.max(0, newTotalBill - newEffectivePaid).toFixed(2));
      const newDueDelta = Number((newTotalBill - newEffectivePaid).toFixed(2));

      // 1. Revert old product stock & apply new product stock
      const targetProduct = await ensureFeedProductByCategory(tx, feedCat, bagWeight, newCostPerBag, userId);
      if (oldDetail && oldDetail.product_id) {
        const oldProd = await tx.products.findUnique({ where: { id: oldDetail.product_id } });
        if (oldProd) {
          const curQty = parseFloat(oldProd.quantity || "0") || 0;
          await tx.products.update({
            where: { id: oldProd.id },
            data: { quantity: Math.max(0, curQty - oldBags).toFixed(3) },
          });
        }
      }
      const freshTargetProd = await tx.products.findUnique({ where: { id: targetProduct.id } });
      const targetCurQty = parseFloat(freshTargetProd?.quantity || "0") || 0;
      await tx.products.update({
        where: { id: targetProduct.id },
        data: {
          quantity: (targetCurQty + newBags).toFixed(3),
          cost_price: newCostPerBag > 0 ? newCostPerBag.toFixed(2) : freshTargetProd?.cost_price,
        },
      });
      await tx.feed_products.upsert({
        where: { product_id: targetProduct.id },
        update: { bag_weight_kg: new Prisma.Decimal(bagWeight.toFixed(2)) },
        create: {
          product_id: targetProduct.id,
          feed_type: feedCat === "FISH" ? "Fish Feed" : "Poultry Feed",
          target_type: feedCat,
          bag_weight_kg: new Prisma.Decimal(bagWeight.toFixed(2)),
          user_id: userId,
        },
      });

      // 2. Revert old supplier payable & apply new supplier payable
      const oldSupplier = await tx.suppliers.findUnique({ where: { id: existing.supplier_id } });
      if (oldSupplier) {
        const oldSuppBal = parseFloat(oldSupplier.purchase_payable_amount || "0") || 0;
        await tx.suppliers.update({
          where: { id: oldSupplier.id },
          data: { purchase_payable_amount: Number((oldSuppBal - oldDueDelta).toFixed(2)).toFixed(2) },
        });
      }
      const refreshedNewSupp = await tx.suppliers.findUnique({ where: { id: BigInt(suppIdNum) } });
      const newSuppBalBefore = parseFloat(refreshedNewSupp?.purchase_payable_amount || "0") || 0;
      const newSuppBalAfter = Number((newSuppBalBefore + newDueDelta).toFixed(2));
      await tx.suppliers.update({
        where: { id: BigInt(suppIdNum) },
        data: { purchase_payable_amount: newSuppBalAfter.toFixed(2) },
      });

      const unitDisplay =
        unitLower === "mon" || unitLower === "maund" || unitLower === "মণ"
          ? `${rawAmount} মণ`
          : unitLower === "kg" || unitLower === "কেজি"
          ? `${rawAmount} কেজি`
          : unitLower === "gram" || unitLower === "গ্রাম" || unitLower === "gm"
          ? `${rawAmount} গ্রাম`
          : `${rawAmount} বস্তা`;
      const catBangla = feedCat === "FISH" ? "মাছের ফিড" : "মুরগির ফিড";

      // 3. Update purchases & purchase_order_details
      await tx.purchases.update({
        where: { id: existing.id },
        data: {
          supplier_id: BigInt(suppIdNum),
          referance_no: `${catBangla} (${unitDisplay})${carryoverAmt > 0 ? ` • ডিম ক্রেডিট -৳${carryoverAmt}` : ""}`,
          grand_subtotal: newTotalBill.toFixed(2),
          paid_amount: newEffectivePaid.toFixed(2),
          due_amount: newEffectiveDue.toFixed(2),
          purchase_payable_amount: newSuppBalAfter.toFixed(2),
          date: newDate,
        },
      });

      if (oldDetail) {
        await tx.purchase_order_details.update({
          where: { id: oldDetail.id },
          data: {
            product_id: targetProduct.id,
            quantity: newBags.toFixed(3),
            cost_price: newCostPerBag.toFixed(2),
            subtotal: newTotalBill.toFixed(2),
          },
        });
      }

      // 4. Update stock_movements record
      const existingMove = await tx.stock_movements.findFirst({
        where: { reference_no: existing.purchase_id, movement_type: "PURCHASE_INWARD" },
      });
      if (existingMove) {
        await tx.stock_movements.update({
          where: { id: existingMove.id },
          data: {
            product_id: targetProduct.id,
            quantity: new Prisma.Decimal(newBags.toFixed(3)),
            unit_price: new Prisma.Decimal(newCostPerBag.toFixed(2)),
            total_value: new Prisma.Decimal(newTotalBill.toFixed(2)),
            date: newDate,
            note: note
              ? `${note} | সাপ্লায়ার: ${newSupplier.name} | ইনপুট: ${unitDisplay} (${newTotalKg.toFixed(2)} কেজি / ${newBags.toFixed(2)} বস্তা)`
              : `${catBangla} স্টক ইন (${newSupplier.name}): ${unitDisplay} (${newTotalKg.toFixed(2)} কেজি / ${newBags.toFixed(2)} বস্তা)`,
          },
        });
      }

      // 5. Update party_ledger_entries PURCHASE row
      const ledgerRow = await tx.party_ledger_entries.findFirst({
        where: {
          reference_no: existing.purchase_id,
          reference_type: "PURCHASE",
        },
      });
      if (ledgerRow) {
        await tx.party_ledger_entries.update({
          where: { id: ledgerRow.id },
          data: {
            supplier_id: BigInt(suppIdNum),
            credit: new Prisma.Decimal(newTotalBill.toFixed(2)),
            debit: new Prisma.Decimal(newEffectivePaid.toFixed(2)),
            balance: new Prisma.Decimal(newSuppBalAfter.toFixed(2)),
            date: newDate,
            note: `${catBangla} ক্রয়: ${unitDisplay} @ ৳${newCostPerBag}/বস্তা (নগদ: ৳${newCashPaid}${carryoverAmt > 0 ? `, পূর্বের ডিম পাওনা কর্তন: ৳${carryoverAmt}` : ""})`,
          },
        });
      }

      // 6. Update purchase payment details if present
      if (existing.purchase_payment_details.length > 0) {
        await tx.purchase_payment_details.update({
          where: { id: existing.purchase_payment_details[0].id },
          data: {
            paid_amount: new Prisma.Decimal(newEffectivePaid.toFixed(2)),
            payment_method: payment_method || "Cash",
            payment_status: newEffectiveDue <= 0 ? "Paid" : "Partial",
            purchase_due_collection_date: newDate,
          },
        });
      }

      return {
        id: Number(existing.id),
        purchase_id: existing.purchase_id,
        supplier_name: newSupplier.name,
        bags: newBags,
        total_bill: newTotalBill,
      };
    });

    try {
      await recordActivity({
        userId: authResult.user.id,
        action: "UPDATE",
        module: "FEED",
        entityId: String(id),
        description: `Updated feed stock #${updatedResult.purchase_id} (${updatedResult.supplier_name}): ${updatedResult.bags.toFixed(2)} bags, Bill: ৳${updatedResult.total_bill}`,
        req,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "ফিড স্টক ও চুক্তির তথ্য সফলভাবে হালনাগাদ করা হয়েছে!",
      data: updatedResult,
    });
  } catch (error: any) {
    console.error("Feed Stock PUT Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "ফিড স্টক হালনাগাদ করতে ব্যর্থ হয়েছে" },
      { status: 500 }
    );
  }
}

/**
 * DELETE: Delete a Feed Stock Purchase Entry (blocks deletion if egg exchange exists under it!)
 */
export async function DELETE(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ status: "fail", message: "ফিড এন্ট্রি আইডি আবশ্যক" }, { status: 400 });
    }

    const purchaseId = BigInt(id);

    const existing = await prisma.purchases.findUnique({
      where: { id: purchaseId },
      include: {
        suppliers: true,
        purchase_order_details: true,
      },
    });
    if (!existing) {
      return NextResponse.json({ status: "fail", message: "ফিড ক্রয় রেকর্ড পাওয়া যায়নি" }, { status: 404 });
    }

    // Check if there are any egg exchange entries under this supplier (in this contract month or linked)
    const contractMonth = existing.date ? getMonthKey(existing.date) : "";
    const supplierEggExchanges = await prisma.party_ledger_entries.findMany({
      where: {
        party_type: "SUPPLIER",
        supplier_id: existing.supplier_id,
        reference_type: "FEED_EGG_EXCHANGE",
      },
      select: { id: true, date: true, note: true },
    });

    const hasLinkedEggExchange = supplierEggExchanges.some((e) => {
      if (!contractMonth) return true;
      const m = e.note?.match(/"month":"(\d{4}-\d{2})"/);
      const entryMonth = m ? m[1] : e.date ? getMonthKey(e.date) : "";
      return entryMonth === contractMonth;
    });

    // Also block if this is the supplier's only remaining feed purchase while any egg exchange exists for them
    const otherFeedCount = await prisma.purchases.count({
      where: {
        supplier_id: existing.supplier_id,
        purchase_id: { startsWith: "FEED-" },
        id: { not: existing.id },
      },
    });

    if (hasLinkedEggExchange || (otherFeedCount === 0 && supplierEggExchanges.length > 0)) {
      return NextResponse.json(
        {
          status: "fail",
          message:
            "এই ফিড ক্রয়/চুক্তির অধীনে ডিম বিনিময় এন্ট্রি বিদ্যমান থাকায় এটি মুছে ফেলা যাবে না! প্রথমে সংশ্লিষ্ট ডিম বিনিময় এন্ট্রি মুছে ফেলুন।",
        },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      // 1. Revert product stock
      for (const detail of existing.purchase_order_details) {
        const boughtBags = parseFloat(detail.quantity || "0") || 0;
        if (boughtBags > 0 && detail.product_id) {
          const prod = await tx.products.findUnique({ where: { id: detail.product_id } });
          if (prod) {
            const curQty = parseFloat(prod.quantity || "0") || 0;
            await tx.products.update({
              where: { id: prod.id },
              data: { quantity: Math.max(0, curQty - boughtBags).toFixed(3) },
            });
          }
        }
      }

      // 2. Revert supplier payable amount
      const oldBill = parseFloat(existing.grand_subtotal || "0") || 0;
      const oldPaid = parseFloat(existing.paid_amount || "0") || 0;
      const oldDueDelta = Number((oldBill - oldPaid).toFixed(2));
      const supplier = await tx.suppliers.findUnique({ where: { id: existing.supplier_id } });
      if (supplier) {
        const curPayable = parseFloat(supplier.purchase_payable_amount || "0") || 0;
        await tx.suppliers.update({
          where: { id: supplier.id },
          data: { purchase_payable_amount: Number((curPayable - oldDueDelta).toFixed(2)).toFixed(2) },
        });
      }

      // 3. Revert financial account outflow if any
      const finTxns = await tx.financial_transactions.findMany({
        where: { reference_no: existing.purchase_id },
      });
      for (const ft of finTxns) {
        if (ft.transaction_type === "OUTFLOW") {
          await tx.financial_accounts.update({
            where: { id: ft.account_id },
            data: { balance: { increment: ft.amount } },
          });
        }
        await tx.financial_transactions.delete({ where: { id: ft.id } });
      }

      // 4. Clean up stock_movements, party_ledger_entries, payment_details, order_details, and purchase
      await tx.stock_movements.deleteMany({
        where: { reference_no: existing.purchase_id },
      });
      await tx.party_ledger_entries.deleteMany({
        where: {
          OR: [
            { reference_no: existing.purchase_id },
            { reference_type: "FEED_EGG_CARRYOVER", reference_id: existing.id },
          ],
        },
      });
      await tx.purchase_payment_details.deleteMany({
        where: { purchases_id: existing.id },
      });
      await tx.purchase_order_details.deleteMany({
        where: { purchase_id: existing.id },
      });
      await tx.purchases.delete({
        where: { id: existing.id },
      });
    });

    try {
      await recordActivity({
        userId: authResult.user.id,
        action: "DELETE",
        module: "FEED",
        entityId: String(id),
        description: `Deleted feed purchase #${existing.purchase_id} (${existing.suppliers?.name || "Supplier"})`,
        req,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "ফিড স্টক ও চুক্তি সফলভাবে মুছে ফেলা হয়েছে!",
    });
  } catch (error: any) {
    console.error("Feed Stock DELETE Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "মুছে ফেলা যায়নি" },
      { status: 500 }
    );
  }
}
