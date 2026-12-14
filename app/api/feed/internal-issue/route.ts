import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/auth";
import { recordInternalFeedIssue, getFeedStockAndProfitability } from "@/lib/feed-service";
import { recordActivity } from "@/lib/audit-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const report = await getFeedStockAndProfitability();
    const [feedProducts, feedPurchases, feedInwardMoves, feedOutwardIssues] = await Promise.all([
      prisma.products.findMany({
        where: {
          status: "active",
          OR: [
            { feed_products: { isNot: null } },
            { product_name: { contains: "Feed" } },
            { product_name: { contains: "ফিড" } },
            { product_name: { contains: "খাবার" } },
          ],
        },
        select: {
          id: true,
          product_name: true,
          product_code: true,
          quantity: true,
          cost_price: true,
          sell_price: true,
          categories: { select: { category_name: true } },
          units: { select: { unit_name: true } },
          feed_products: {
            select: {
              bag_weight_kg: true,
              feed_type: true,
              target_type: true,
            },
          },
        },
        orderBy: { id: "desc" },
        take: 50,
      }),
      prisma.purchases.findMany({
        where: {
          OR: [
            { purchase_id: { startsWith: "FEED-" } },
            {
              purchase_order_details: {
                some: {
                  products: {
                    feed_products: { isNot: null },
                  },
                },
              },
            },
          ],
        },
        include: {
          suppliers: { select: { id: true, name: true, company: true, mobile: true } },
          purchase_order_details: {
            include: {
              products: {
                select: {
                  id: true,
                  product_name: true,
                  quantity: true,
                  cost_price: true,
                  feed_products: { select: { bag_weight_kg: true, target_type: true } },
                },
              },
            },
          },
          purchase_payment_details: {
            select: { payment_method: true },
          },
        },
        orderBy: { id: "desc" },
        take: 200,
      }),
      prisma.stock_movements.findMany({
        where: {
          movement_type: "PURCHASE_INWARD",
          reference_no: { startsWith: "FEED-" },
        },
        select: { reference_no: true, note: true },
      }),
      prisma.internal_feed_issues.findMany({
        select: {
          id: true,
          product_id: true,
          destination_type: true,
          bags: true,
          note: true,
        },
      }),
    ]);

    const moveNoteByRef = new Map<string, string>();
    for (const m of feedInwardMoves) {
      if (m.reference_no && m.note) moveNoteByRef.set(m.reference_no, m.note);
    }

    // Track feeding deductions per (supplier_id:target_type) when tagged, plus untagged fallback pool per target_type
    const taggedIssuedByKey = new Map<string, number>();
    const untaggedIssuedByCat = new Map<string, number>();

    for (const iss of feedOutwardIssues) {
      const bagsNum = Number(iss.bags || 0);
      if (bagsNum <= 0) continue;
      const cat = iss.destination_type === "FISH_POND" ? "FISH" : "POULTRY";
      const suppMatch = (iss.note || "").match(/\[FEED_SUPP:(\d+)\]/);
      if (suppMatch) {
        const key = `${parseInt(suppMatch[1], 10)}:${cat}`;
        taggedIssuedByKey.set(key, Number(((taggedIssuedByKey.get(key) || 0) + bagsNum).toFixed(3)));
      } else {
        untaggedIssuedByCat.set(cat, Number(((untaggedIssuedByCat.get(cat) || 0) + bagsNum).toFixed(3)));
      }
    }

    // Consolidate feed purchases by (supplier_id, target_type) so same supplier + category merges into 1 row
    // Leftover bags from earlier purchases merge automatically with new purchases!
    const groupMap = new Map<
      string,
      {
        key: string;
        latest_id: number;
        latest_purchase_id: string;
        latest_date: string;
        supplier_id: number;
        supplier_name: string;
        supplier_company: string;
        supplier_mobile: string;
        product_id: number;
        product_name: string;
        target_type: "POULTRY" | "FISH";
        bought_bags: number;
        bought_kg: number;
        total_bill: number;
        paid_amount: number;
        due_amount: number;
        latest_bag_weight: number;
        latest_payment_method: string;
        purchases_list: Array<{
          id: number;
          purchase_id: string;
          date: string;
          bought_bags: number;
          bag_weight_kg: number;
          cost_price: number;
          total_bill: number;
          paid_amount: number;
          payment_method: string;
          note: string;
        }>;
      }
    >();

    // Process oldest -> newest so latest metadata stays on top and purchases_list is newest-first
    const chronologicalPurchases = [...feedPurchases].reverse();
    for (const p of chronologicalPurchases) {
      const detail = p.purchase_order_details[0];
      const prod = detail?.products;
      const boughtBags = detail ? parseFloat(detail.quantity || "0") || 0 : 0;
      const bill = parseFloat(p.grand_subtotal || "0") || 0;
      const costPerBag = detail
        ? parseFloat(detail.cost_price || "0") || 0
        : boughtBags > 0
        ? bill / boughtBags
        : 0;

      const moveNote = moveNoteByRef.get(p.purchase_id) || "";
      let bagWeightKg = prod?.feed_products?.bag_weight_kg
        ? Number(prod.feed_products.bag_weight_kg)
        : 50;
      const kgBagMatch = moveNote.match(/\(([\d.]+)\s*কেজি\s*\/\s*([\d.]+)\s*বস্তা\)/);
      if (kgBagMatch) {
        const parsedKg = parseFloat(kgBagMatch[1]);
        const parsedBags = parseFloat(kgBagMatch[2]);
        if (parsedKg > 0 && parsedBags > 0) {
          bagWeightKg = Number((parsedKg / parsedBags).toFixed(2));
        }
      }

      const isFish =
        prod?.feed_products?.target_type === "FISH" ||
        (p.referance_no || "").includes("মাছ") ||
        (prod?.product_name || "").includes("মাছ") ||
        (prod?.product_name || "").toLowerCase().includes("fish");
      const targetType: "POULTRY" | "FISH" = isFish ? "FISH" : "POULTRY";
      const sId = Number(p.supplier_id);
      const key = `${sId}:${targetType}`;
      const dateStr = p.date ? p.date.toISOString().split("T")[0] : "";

      let userNote = "";
      if (moveNote && moveNote.includes(" | সাপ্লায়ার:")) {
        userNote = moveNote.split(" | সাপ্লায়ার:")[0].trim();
      }

      const existing = groupMap.get(key) || {
        key,
        latest_id: Number(p.id),
        latest_purchase_id: p.purchase_id,
        latest_date: dateStr,
        supplier_id: sId,
        supplier_name: p.suppliers?.name || "অজানা সরবরাহকারী",
        supplier_company: p.suppliers?.company || "",
        supplier_mobile: p.suppliers?.mobile || "",
        product_id: prod ? Number(prod.id) : 0,
        product_name: prod?.product_name || (isFish ? "মাছের ফিড" : "মুরগির ফিড"),
        target_type: targetType,
        bought_bags: 0,
        bought_kg: 0,
        total_bill: 0,
        paid_amount: 0,
        due_amount: 0,
        latest_bag_weight: bagWeightKg,
        latest_payment_method: p.purchase_payment_details?.[0]?.payment_method || "Cash",
        purchases_list: [],
      };

      existing.latest_id = Number(p.id);
      existing.latest_purchase_id = p.purchase_id;
      existing.latest_date = dateStr;
      if (prod?.id) existing.product_id = Number(prod.id);
      existing.bought_bags = Number((existing.bought_bags + boughtBags).toFixed(2));
      existing.bought_kg = Number((existing.bought_kg + boughtBags * bagWeightKg).toFixed(2));
      existing.total_bill = Number((existing.total_bill + bill).toFixed(2));
      existing.paid_amount = Number((existing.paid_amount + (parseFloat(p.paid_amount || "0") || 0)).toFixed(2));
      existing.due_amount = Number((existing.due_amount + (parseFloat(p.due_amount || "0") || 0)).toFixed(2));
      existing.latest_bag_weight = bagWeightKg;
      existing.latest_payment_method = p.purchase_payment_details?.[0]?.payment_method || "Cash";
      existing.purchases_list.unshift({
        id: Number(p.id),
        purchase_id: p.purchase_id,
        date: dateStr,
        bought_bags: Number(boughtBags.toFixed(2)),
        bag_weight_kg: bagWeightKg,
        cost_price: Number(costPerBag.toFixed(2)),
        total_bill: Number(bill.toFixed(2)),
        paid_amount: parseFloat(p.paid_amount || "0") || 0,
        payment_method: p.purchase_payment_details?.[0]?.payment_method || "Cash",
        note: userNote,
      });

      groupMap.set(key, existing);
    }

    // Apply tagged deductions directly to each supplier+category pool, then FIFO allocate untagged legacy issues
    const groupsChrono = Array.from(groupMap.values()).sort((a, b) => a.latest_id - b.latest_id);
    const untaggedPool = new Map<string, number>(untaggedIssuedByCat);

    const feedStockEntries = groupsChrono
      .map((grp) => {
        const directIssued = taggedIssuedByKey.get(grp.key) || 0;
        let remAfterDirect = Math.max(0, Number((grp.bought_bags - directIssued).toFixed(2)));

        const legacyPool = untaggedPool.get(grp.target_type) || 0;
        const legacyDeduct = Math.min(remAfterDirect, legacyPool);
        untaggedPool.set(grp.target_type, Math.max(0, Number((legacyPool - legacyDeduct).toFixed(2))));

        const totalIssued = Number((directIssued + legacyDeduct).toFixed(2));
        const remainingBags = Math.max(0, Number((grp.bought_bags - totalIssued).toFixed(2)));
        const avgBagWeight =
          grp.bought_bags > 0
            ? Number((grp.bought_kg / grp.bought_bags).toFixed(2))
            : grp.latest_bag_weight;
        const remainingKg = Number((remainingBags * avgBagWeight).toFixed(2));
        const weightedCostPerBag =
          grp.bought_bags > 0 ? Number((grp.total_bill / grp.bought_bags).toFixed(2)) : 0;
        const dynamicCostPerKg =
          grp.bought_kg > 0 ? Number((grp.total_bill / grp.bought_kg).toFixed(2)) : 0;

        return {
          id: grp.latest_id,
          purchase_id:
            grp.purchases_list.length > 1
              ? `${grp.purchases_list.length}টি ক্রয় চালান`
              : grp.latest_purchase_id,
          date: grp.latest_date,
          supplier_id: grp.supplier_id,
          supplier_name: grp.supplier_name,
          supplier_company: grp.supplier_company,
          supplier_mobile: grp.supplier_mobile,
          product_id: grp.product_id,
          product_name: grp.product_name,
          target_type: grp.target_type,
          bag_weight_kg: avgBagWeight,
          bought_bags: grp.bought_bags,
          bought_kg: grp.bought_kg,
          issued_bags: totalIssued,
          remaining_bags: remainingBags,
          remaining_kg: remainingKg,
          cost_price: weightedCostPerBag,
          cost_per_kg: dynamicCostPerKg,
          total_bill: grp.total_bill,
          paid_amount: grp.paid_amount,
          due_amount: grp.due_amount,
          payment_method: grp.latest_payment_method,
          note: grp.purchases_list[0]?.note || "",
          purchase_count: grp.purchases_list.length,
          purchases_list: grp.purchases_list,
        };
      })
      .sort((a, b) => b.id - a.id);

    const liveFeedProducts = feedProducts.map((p) => {
      const qty = parseFloat(p.quantity || "0") || 0;
      const cost = parseFloat(p.cost_price || "0") || 0;
      const sell = parseFloat(p.sell_price || "0") || cost;
      const isFish =
        p.feed_products?.target_type === "FISH" ||
        (p.product_name || "").includes("মাছ") ||
        (p.product_name || "").toLowerCase().includes("fish");
      const bagWeightKg = p.feed_products?.bag_weight_kg
        ? Number(p.feed_products.bag_weight_kg)
        : isFish
        ? 25
        : 50;
      return {
        id: Number(p.id),
        product_name: p.product_name,
        product_code: Array.isArray(p.product_code) ? (p.product_code as string[])[0] : "",
        quantity: qty,
        cost_price: cost,
        sell_price: sell,
        stock_value: Number((qty * cost).toFixed(2)),
        unit_name: p.units?.unit_name || "বস্তা (Bag)",
        category_name: p.categories?.category_name || (isFish ? "মাছের ফিড" : "মুরগির ফিড"),
        bag_weight_kg: bagWeightKg,
        target_type: isFish ? "FISH" : "POULTRY",
      };
    });

    const liveTotalFeedBags = Number(
      liveFeedProducts.reduce((s, p) => s + p.quantity, 0).toFixed(2)
    );

    return NextResponse.json({
      status: "success",
      data: {
        ...report,
        summary: {
          ...report.summary,
          expected_inventory_bags: liveTotalFeedBags,
        },
        feed_stock_entries: feedStockEntries,
        feed_products: liveFeedProducts,
      },
    });
  } catch (error: any) {
    console.error("Internal Feed Issues GET Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to load feed issue records" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const body = await req.json();
    const {
      product_id,
      supplier_id,
      feeding_time,
      destination_type,
      destination_id,
      destination_name,
      bags,
      bag_weight_kg,
      date,
      note,
    } = body;

    if (!product_id || !bags || Number(bags) <= 0 || !destination_name) {
      return NextResponse.json(
        {
          status: "fail",
          message: "Product, valid bag quantity, and destination name are required!",
        },
        { status: 400 }
      );
    }

    const catTag = destination_type === "FISH_POND" ? "FISH" : "POULTRY";
    const taggedNote = [
      note ? String(note).trim() : "",
      feeding_time ? `[TIME:${String(feeding_time).trim()}]` : "",
      supplier_id ? `[FEED_SUPP:${Number(supplier_id)}][FEED_CAT:${catTag}]` : "",
    ]
      .filter(Boolean)
      .join(" ");

    const result = await recordInternalFeedIssue({
      productId: product_id,
      destinationType: "POULTRY_FARM",
      destinationId: destination_id,
      destinationName: destination_name,
      bags: Number(bags),
      bagWeightKg: bag_weight_kg ? Number(bag_weight_kg) : 50,
      date: date ? new Date(date) : new Date(),
      note: taggedNote || undefined,
      userId: authResult.user.id,
    });

    try {
      await recordActivity({
        req,
        userId: authResult.user.id,
        action: "ISSUE",
        module: "Feed Management",
        entityId: result.issueCode,
        description: `Issued ${result.bagsIssued} bags of feed (${result.totalKg} kg, cost: ৳ ${result.totalCostAllocated.toLocaleString()}) to ${result.destinationName}`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "Internal feed issue recorded successfully. Transferred to destination.",
      data: {
        issue_no: result.issueCode,
        bags_issued: result.bagsIssued,
        total_kg: result.totalKg,
        cost_transferred: result.totalCostAllocated,
        remaining_stock: result.remainingFeedStock,
        destination: result.destinationName,
      },
    });
  } catch (error: any) {
    console.error("Internal Feed Issue POST Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to issue feed" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const body = await req.json();
    const { id, product_id, supplier_id, feeding_time, destination_type, destination_id, destination_name, bags, bag_weight_kg, date, note } = body;
    if (!id) {
      return NextResponse.json({ status: "fail", message: "রেকর্ড আইডি আবশ্যক" }, { status: 400 });
    }

    const issueId = BigInt(id);
    const existing = await prisma.internal_feed_issues.findUnique({
      where: { id: issueId },
    });
    if (!existing) {
      return NextResponse.json({ status: "fail", message: "হস্তান্তর রেকর্ড পাওয়া যায়নি" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      // 1. Revert previous stock deduction
      const oldProd = await tx.products.findUnique({ where: { id: existing.product_id } });
      if (oldProd) {
        const curQty = parseFloat(oldProd.quantity || "0");
        await tx.products.update({
          where: { id: existing.product_id },
          data: { quantity: (curQty + Number(existing.bags)).toString() },
        });
      }

      // 2. Apply new values
      const newProdId = product_id ? BigInt(product_id) : existing.product_id;
      const targetProd = await tx.products.findUnique({ where: { id: newProdId } });
      if (!targetProd) throw new Error("ফিড পণ্য পাওয়া যায়নি");

      const newBags = bags ? Number(bags) : Number(existing.bags);
      const bagWeight = bag_weight_kg ? Number(bag_weight_kg) : 50;
      const totalKg = newBags * bagWeight;
      const costPerBag = parseFloat(targetProd.cost_price || "0");
      const totalCost = newBags * costPerBag;

      const currentQty = parseFloat(targetProd.quantity || "0");
      if (currentQty < newBags) {
        throw new Error(`পর্যাপ্ত স্টক নেই! বর্তমান স্টক: ${currentQty} বস্তা`);
      }

      await tx.products.update({
        where: { id: newProdId },
        data: { quantity: (currentQty - newBags).toString() },
      });

      const destType = "POULTRY_FARM";
      const destId = destination_id ? BigInt(destination_id) : existing.destination_id;
      const destName = destination_name || existing.destination_name;

      const existingSuppMatch = (existing.note || "").match(/\[FEED_SUPP:(\d+)\]/);
      const effectiveSuppId = supplier_id ? Number(supplier_id) : existingSuppMatch ? parseInt(existingSuppMatch[1], 10) : null;
      const catTag = "POULTRY";
      const baseNote = note !== undefined ? String(note).trim() : (existing.note || "").replace(/\[FEED_SUPP:\d+\]|\[FEED_CAT:[A-Z]+\]|\[TIME:[^\]]+\]/g, "").trim();
      const updatedNote = [
        baseNote,
        feeding_time ? `[TIME:${String(feeding_time).trim()}]` : "",
        effectiveSuppId ? `[FEED_SUPP:${effectiveSuppId}][FEED_CAT:${catTag}]` : "",
      ]
        .filter(Boolean)
        .join(" ");

      await tx.internal_feed_issues.update({
        where: { id: issueId },
        data: {
          product_id: newProdId,
          destination_type: destType,
          destination_id: destId,
          destination_name: destName,
          bags: new Prisma.Decimal(newBags.toFixed(2)),
          total_kg: new Prisma.Decimal(totalKg.toFixed(2)),
          unit_cost_per_kg: new Prisma.Decimal((bagWeight > 0 ? costPerBag / bagWeight : costPerBag).toFixed(2)),
          total_cost: new Prisma.Decimal(totalCost.toFixed(2)),
          date: date ? new Date(date) : existing.date,
          note: updatedNote || null,
        },
      });
    });

    return NextResponse.json({
      status: "success",
      message: "খাবার প্রদানের রেকর্ড সফলভাবে আপডেট করা হয়েছে",
    });
  } catch (error: any) {
    console.error("Internal Feed Issue PUT Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "রেকর্ড আপডেট করতে ব্যর্থ হয়েছে" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { status: "fail", message: "Issue ID is required" },
        { status: 400 }
      );
    }

    const issue = await prisma.internal_feed_issues.findUnique({
      where: { id: BigInt(id) },
    });

    if (!issue) {
      return NextResponse.json(
        { status: "fail", message: "হস্তান্তর রেকর্ড পাওয়া যায়নি" },
        { status: 404 }
      );
    }

    await prisma.$transaction(async (tx) => {
      // 1. Restore product quantity
      const prod = await tx.products.findUnique({ where: { id: issue.product_id } });
      if (prod) {
        const currentQty = parseFloat(prod.quantity || "0");
        const restoredQty = currentQty + Number(issue.bags);
        await tx.products.update({
          where: { id: issue.product_id },
          data: { quantity: restoredQty.toString() },
        });
      }

      // 2. Delete the issue record
      await tx.internal_feed_issues.delete({
        where: { id: BigInt(id) },
      });
    });

    try {
      await recordActivity({
        req,
        userId: authResult.user.id,
        action: "CANCEL",
        module: "Feed Management",
        entityId: String(id),
        description: `Cancelled internal feed issue #${id} and restored ${issue.bags} bags to stock`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "হস্তান্তর রেকর্ড সফলভাবে বাতিল ও ফিড স্টক ফেরত দেওয়া হয়েছে",
    });
  } catch (error: any) {
    console.error("Internal Feed Issue DELETE Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to delete issue record" },
      { status: 500 }
    );
  }
}


