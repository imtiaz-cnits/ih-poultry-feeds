import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/auth";
import {
  getBangladeshDate,
  getProductCategoryMap,
  lockProductsAscending,
} from "@/lib/challan-service";
import { recordStockMovement } from "@/lib/stock-service";
import { recordPartyTransaction } from "@/lib/party-ledger-service";
import { recordFinancialTransaction, getAccountByPaymentMethod } from "@/lib/financial-service";
import { logAudit, recordActivity } from "@/lib/audit-service";
import { calculateAgeInMonthsAndDays } from "@/lib/unit-service";
import { parseFlockNoteMetadata, computeThreeStagePoultryMetrics } from "@/lib/poultry-service";
import { getStageAgeConfig } from "@/lib/age-stage-config";
import { deductUnifiedEggStock } from "@/lib/egg-service";
import { createVehicleTripInTx } from "@/lib/vehicle-service";

export const dynamic = "force-dynamic";

function generateOrderNumber(): string {
  const d = new Date();
  const dateStr = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `IH-${dateStr}-${randomSuffix}`;
}

function getUnitMultiplier(unit?: string, bagWeightKg = 50): number {
  const u = String(unit || "").trim().toLowerCase();
  if (u === "hali" || u === "হালি") return 4;
  if (u === "dozen" || u === "dorjon" || u === "ডজন") return 12;
  if (u === "tray" || u === "khacha" || u === "খাঁচা" || u === "ট্রে") return 30;
  if (u === "gram" || u === "গ্রাম") return 0.001;
  if (u === "maund" || u === "mon" || u === "মণ") return bagWeightKg > 0 ? 40 / bagWeightKg : 0.8;
  if (u === "kg_from_bag") return bagWeightKg > 0 ? 1 / bagWeightKg : 0.02;
  return 1;
}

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
      customer_id,
      order_no,
      sub_total,
      delivery_charge,
      delivery_charge_payer = "CUSTOMER",
      office_delivery_charge,
      discount_amount,
      return_adjustment_amount,
      paid_amount,
      due_amount,
      previous_due_amount,
      order_note,
      invoice_date,
      payment_method,
      transaction_id,
      payment_status,
      vehicle_dispatch,
      products: incomingProducts,
      items: incomingItems,
    } = body;

    const rawProducts =
      Array.isArray(incomingProducts) && incomingProducts.length > 0
        ? incomingProducts
        : Array.isArray(incomingItems) && incomingItems.length > 0
        ? incomingItems
        : [];

    const products = rawProducts.map((p: any) => ({
      product_id: Number(p.product_id || 0),
      quantity: parseFloat(String(p.quantity || 0)),
      price: parseFloat(String(p.price || p.cost_price || 0)),
      selling_price: parseFloat(String(p.selling_price || p.unit_price || p.price || 0)),
      unit: p.unit || "Piece",
      product_name: p.product_name || "পণ্য",
      stock_source: p.stock_source || null,
    }));

    if (!customer_id) {
      return NextResponse.json(
        { status: "fail", message: "অনুগ্রহ করে কাস্টমার নির্বাচন করুন!" },
        { status: 422 }
      );
    }

    const validItems = products.filter(
      (item: any) =>
        item &&
        Number(item.quantity || 0) > 0 &&
        (item.product_id > 0 ||
          (item.stock_source &&
            (Number(item.stock_source.source_id) > 0 || item.stock_source.source_type === "EGG")))
    );

    if (validItems.length === 0) {
      return NextResponse.json(
        { status: "fail", message: "কার্ট খালি! অনুগ্রহ করে পণ্য যুক্ত করুন।" },
        { status: 400 }
      );
    }

    const orderNumber = order_no || generateOrderNumber();
    const invDate = invoice_date ? new Date(invoice_date) : getBangladeshDate();
    const poultryStageCfg = await getStageAgeConfig("POULTRY");

    // Delivery charge payer rule:
    // CUSTOMER => billed on customer invoice (`delivery_charge`), `office_delivery_charge = 0`
    // OFFICE   => NOT billed to customer (`delivery_charge = 0`), recorded in `office_delivery_charge` & noted on invoice!
    const payer: "CUSTOMER" | "OFFICE" =
      String(delivery_charge_payer || "CUSTOMER").toUpperCase() === "OFFICE" ? "OFFICE" : "CUSTOMER";
    const rawDeliveryFare = Math.max(
      0,
      Number(payer === "OFFICE" ? (office_delivery_charge ?? delivery_charge ?? 0) : (delivery_charge ?? 0))
    );
    const customerDeliveryCharge = payer === "CUSTOMER" ? rawDeliveryFare : 0;
    const officeDeliveryCharge = payer === "OFFICE" ? rawDeliveryFare : 0;

    const result = await prisma.$transaction(async (tx) => {
      const [allCategories, allUnits, firstBrand] = await Promise.all([
        tx.categories.findMany({ select: { id: true, category_name: true } }),
        tx.units.findMany({ select: { id: true, unit_name: true } }),
        tx.brands.findFirst({ select: { id: true } }),
      ]);

      let brandId = firstBrand?.id;
      if (!brandId) {
        const createdBrand = await tx.brands.create({
          data: { name: "General", status: "active", user_id: BigInt(userId) },
          select: { id: true },
        });
        brandId = createdBrand.id;
      }

      if (allCategories.length === 0) {
        const createdCat = await tx.categories.create({
          data: { category_name: "General", status: "active", user_id: BigInt(userId) },
          select: { id: true, category_name: true },
        });
        allCategories.push(createdCat);
      }

      if (allUnits.length === 0) {
        const createdUnit = await tx.units.create({
          data: { unit_name: "পিস (Pcs)", status: "active", user_id: BigInt(userId) },
          select: { id: true, unit_name: true },
        });
        allUnits.push(createdUnit);
      }

      const resolveCategoryId = (type: "EGG" | "CHICKEN" | "FEED") => {
        const match = allCategories.find((c) => {
          const n = (c.category_name || "").toLowerCase();
          if (type === "EGG") return n.includes("egg") || n.includes("ডিম");
          if (type === "FEED") return n.includes("feed") || n.includes("ফিড");
          return n.includes("chick") || n.includes("poultry") || n.includes("মুরগি") || n.includes("বাচ্চা");
        });
        return match?.id || allCategories[0].id;
      };

      const resolveUnitId = (unitLabel: string) => {
        const u = (unitLabel || "").toLowerCase();
        const match = allUnits.find((x) => {
          const n = (x.unit_name || "").toLowerCase();
          if (u === "bag" || u === "বস্তা") return n.includes("bag") || n.includes("বস্তা");
          if (u === "kg" || u === "কেজি") return n.includes("kg") || n.includes("কেজি");
          if (u === "tray" || u === "khacha" || u === "খাঁচা" || u === "ট্রে") return n.includes("tray") || n.includes("খাঁচা") || n.includes("ট্রে");
          if (u === "dozen" || u === "ডজন") return n.includes("dozen") || n.includes("ডজন");
          if (u === "hali" || u === "হালি") return n.includes("hali") || n.includes("হালি");
          return n.includes("piece") || n.includes("pcs") || n.includes("পিস");
        });
        return match?.id || allUnits[0].id;
      };

      const sourceSyncedIndices = new Set<number>();
      const postSaleProductStockOverride = new Map<number, string>();
      const lineSourceMeta = new Map<
        number,
        {
          sourceType: "CHICKEN" | "EGG" | "FEED" | "CORN";
          entityId: number;
          stage?: string;
          pieces?: number;
          gradeLabel?: string;
          unitLabel?: string;
        }
      >();

      const customerRecord = await tx.customers.findUnique({
        where: { id: BigInt(customer_id) },
        select: { customer_name: true, address_details: true, previous_due_amount: true },
      });

      // Step 0: Resolve & deduct stock for EGG / CHICKEN / FEED stock_source items
      for (let i = 0; i < validItems.length; i++) {
        const item = validItems[i];
        const src = item.stock_source;
        if (!src || !src.source_type) continue;

        const rawQty = Number(item.quantity || 0);
        const u = String(item.unit || "").trim().toLowerCase();

        if (src.source_type === "EGG") {
          const mult = getUnitMultiplier(item.unit);
          const reqPieces = Math.max(1, Math.round(rawQty * mult));
          const gradeTag = src.egg_grade ? ` [${src.egg_grade}]` : "";
          const eggRes = await deductUnifiedEggStock(tx, {
            productId: src.source_id > 0 ? src.source_id : item.product_id > 0 ? item.product_id : null,
            pieces: reqPieces,
            unitPrice: reqPieces > 0 ? (rawQty * item.selling_price) / reqPieces : item.selling_price,
            referenceType: "ORDER",
            referenceNo: orderNumber,
            date: invDate,
            note: `ক্যাশ মেমো #${orderNumber}${gradeTag}: ${rawQty} ${item.unit} (${reqPieces} পিস)`,
            userId,
            allowNegativeStock: false,
          });
          item.product_id = Number(eggRes.productId);
          postSaleProductStockOverride.set(item.product_id, String(eggRes.remainingPieces));
          lineSourceMeta.set(i, {
            sourceType: "EGG",
            entityId: Number(eggRes.productId),
            pieces: reqPieces,
            gradeLabel: src.egg_grade || item.product_name,
            unitLabel: item.unit,
          });
          sourceSyncedIndices.add(i);
        } else if (src.source_type === "CHICKEN") {
          const flock = await tx.poultry_flocks.findUnique({
            where: { id: BigInt(src.source_id) },
          });
          if (!flock) {
            throw new Error("নির্বাচিত মুরগি বা বাচ্চার স্টক পাওয়া যায়নি!");
          }

          const age = calculateAgeInMonthsAndDays(flock.housing_date, new Date());
          const noteMeta = parseFlockNoteMetadata(flock.note);
          const stageMetrics = computeThreeStagePoultryMetrics(
            age.totalDays,
            flock.current_birds_count,
            noteMeta.initWeightNum,
            poultryStageCfg
          );
          const avgBirdKg = Math.max(0.05, stageMetrics.avg_weight_g / 1000);

          let birdsSold = Math.max(1, Math.round(rawQty));
          if (u === "kg" || u === "কেজি") {
            birdsSold = Math.max(1, Math.round(rawQty / Math.max(0.25, avgBirdKg)));
          } else if (u === "gram" || u === "গ্রাম") {
            birdsSold = Math.max(1, Math.round(rawQty / 1000 / Math.max(0.25, avgBirdKg)));
          }

          if (birdsSold > flock.current_birds_count) {
            throw new Error(
              `"${flock.shed_name}" স্টকে বর্তমান আছে ${flock.current_birds_count} টি, কিন্তু চাওয়া হয়েছে ${birdsSold} টি!`
            );
          }

          const nextBirds = Math.max(0, flock.current_birds_count - birdsSold);
          await tx.poultry_flocks.update({
            where: { id: flock.id },
            data: { current_birds_count: nextBirds },
          });

          const flockTag = `FLOCK:${flock.id}`;
          let linkedProd = await tx.products.findFirst({
            where: { surface_finish: flockTag, status: { not: "deleted" } },
          });
          if (!linkedProd) {
            linkedProd = await tx.products.create({
              data: {
                product_name: item.product_name || `${flock.breed} (${flock.shed_name})`,
                product_code: [`PRD-CHK-${flock.id}-${Date.now().toString().slice(-3)}`],
                quantity: String(Math.max(flock.current_birds_count, birdsSold)),
                cost_price: String(Number(flock.cost_price_per_bird || item.price || 0)),
                sell_price: String(item.selling_price || Number(flock.sell_price_per_bird || 55)),
                status: "active",
                category_id: resolveCategoryId("CHICKEN"),
                unit_id: resolveUnitId(item.unit),
                brand_id: brandId,
                user_id: BigInt(userId),
                surface_finish: flockTag,
                grade: flock.flock_purpose === "CHICK_TRADING" ? "CHICK" : stageMetrics.age_stage === 3 ? "LARGE" : "MEDIUM",
                img_url: "/images/products/chicken-large.svg",
              },
            });
          } else {
            await tx.products.update({
              where: { id: linkedProd.id },
              data: { quantity: String(Math.max(parseFloat(linkedProd.quantity || "0"), birdsSold)) },
            });
          }
          item.product_id = Number(linkedProd.id);
          postSaleProductStockOverride.set(item.product_id, String(nextBirds));
          lineSourceMeta.set(i, {
            sourceType: "CHICKEN",
            entityId: Number(flock.id),
            stage: flock.flock_purpose === "CHICK_TRADING" ? "CHICK" : stageMetrics.age_stage === 3 ? "LARGE" : "MEDIUM",
            pieces: birdsSold,
          });
          sourceSyncedIndices.add(i);
        } else if ((src.source_type === "FEED" || src.source_type === "CORN") && item.product_id > 0) {
          // Handle Feed & Corn sales in Bag, Kg, or Maund (1 মণ = 40 Kg) cleanly!
          const prod = await tx.products.findUnique({
            where: { id: BigInt(item.product_id) },
            include: { feed_products: true, units: true },
          });
          if (!prod) throw new Error(`পণ্য #${item.product_id} পাওয়া যায়নি`);
          const defaultBagMatch = prod.product_name.match(/(\d+)\s*(?:কেজি|kg)/i);
          const inferredBagKg = defaultBagMatch ? Number(defaultBagMatch[1]) : 50;
          const bagWeight = Number(prod.feed_products?.bag_weight_kg || src.bag_weight_kg || inferredBagKg || 50);
          const dbUnitLower = String(prod.units?.unit_name || "").toLowerCase();
          const isBagStock = src.source_type === "FEED" || dbUnitLower.includes("bag") || dbUnitLower.includes("বস্তা");
          const bagsToDeduct = !isBagStock
            ? u === "maund" || u === "mon" || u === "মণ"
              ? Number((rawQty * 40).toFixed(3))
              : u === "gram" || u === "গ্রাম"
              ? Number((rawQty / 1000).toFixed(3))
              : rawQty
            : u === "maund" || u === "mon" || u === "মণ"
            ? Number(((rawQty * 40) / bagWeight).toFixed(3))
            : u === "kg" || u === "কেজি"
            ? Number((rawQty / bagWeight).toFixed(3))
            : u === "gram" || u === "গ্রাম"
            ? Number((rawQty / 1000 / bagWeight).toFixed(3))
            : rawQty;
          const availBags = parseFloat(prod.quantity || "0") || 0;
          if (bagsToDeduct > availBags + 0.001) {
            throw new Error(
              `"${prod.product_name}" পর্যাপ্ত মজুত নেই! বর্তমান স্টক: ${availBags.toFixed(2)} ${isBagStock ? "বস্তা" : "কেজি"}, চাওয়া হয়েছে: ${bagsToDeduct.toFixed(2)}`
            );
          }
          lineSourceMeta.set(i, {
            sourceType: src.source_type === "CORN" ? "CORN" : "FEED",
            entityId: Number(prod.id),
            unitLabel: item.unit,
          });
          (item as any)._computed_deduct_qty = bagsToDeduct;
          sourceSyncedIndices.add(i);
        }
      }

      const productIds = Array.from(new Set(validItems.map((item: any) => Number(item.product_id))));
      await lockProductsAscending(productIds, tx);
      const categoryMap = await getProductCategoryMap(productIds, tx);

      // Validate standard non-source-synced products (Medicine, Trays, General)
      for (let i = 0; i < validItems.length; i++) {
        if (sourceSyncedIndices.has(i)) continue;
        const item = validItems[i];
        const catInfo = categoryMap.get(String(item.product_id));
        const rawQty = parseFloat(String(item.quantity || 0));
        const reqQty = rawQty * getUnitMultiplier(item.unit);
        const prodName = catInfo?.product?.product_name || `Product #${item.product_id}`;

        const [currentProd]: any = await tx.$queryRawUnsafe(
          "SELECT quantity FROM products WHERE id = ?",
          BigInt(item.product_id)
        );
        const physicalStock = parseFloat(currentProd?.quantity || "0");
        if (reqQty > physicalStock + 0.001) {
          throw new Error(
            `"${prodName}" পর্যাপ্ত স্টক নেই! বর্তমান মজুত: ${physicalStock}, চাওয়া হয়েছে: ${reqQty}`
          );
        }
      }

      // Compute exact financial figures
      const computedSubTotal = Number(
        validItems.reduce((s: number, it: any) => s + Number(it.quantity) * Number(it.selling_price), 0).toFixed(2)
      );
      const effectiveSubTotal = Number(sub_total || computedSubTotal);
      const effectiveDiscount = Math.max(0, Number(discount_amount || 0));
      const effectiveReturnAdj = Math.max(0, Number(return_adjustment_amount || 0));
      const totalOrderValue = Math.max(
        0,
        Number((effectiveSubTotal + customerDeliveryCharge - effectiveDiscount - effectiveReturnAdj).toFixed(2))
      );
      const paidNum = Math.max(0, Number(paid_amount || 0));
      const computedDue = Math.max(0, Number((totalOrderValue - paidNum).toFixed(2)));
      const prevDueBefore =
        previous_due_amount !== undefined
          ? Number(previous_due_amount || 0)
          : parseFloat(customerRecord?.previous_due_amount || "0") || 0;

      // 4. Create Order
      const newOrder = await tx.orders.create({
        data: {
          customer_id: BigInt(customer_id),
          order_no: orderNumber,
          sub_total: effectiveSubTotal,
          delivery_charge: customerDeliveryCharge,
          delivery_charge_payer: payer,
          office_delivery_charge: officeDeliveryCharge,
          discount_amount: effectiveDiscount,
          return_adjustment_amount: effectiveReturnAdj,
          paid_amount: paidNum,
          due_amount: due_amount !== undefined ? Number(due_amount) : computedDue,
          previous_due_amount: prevDueBefore,
          order_note: order_note || null,
          invoice_date: invDate,
          user_id: BigInt(userId),
          challan_status: "NOT_REQUIRED",
        },
      });

      // 5. Create OrderDetails & Stock Movements
      const feedBu = await tx.business_units.findUnique({ where: { code: "FEED" } });
      const eggBu = await tx.business_units.findUnique({ where: { code: "EGG" } });
      const poultryBu = await tx.business_units.findUnique({ where: { code: "POULTRY" } });
      const cornBu = await tx.business_units.findUnique({ where: { code: "CORN" } });

      for (let i = 0; i < validItems.length; i++) {
        const item: any = validItems[i];
        const rawQty = parseFloat(String(item.quantity || 0));
        const decrementQty =
          item._computed_deduct_qty !== undefined
            ? Number(item._computed_deduct_qty)
            : rawQty * getUnitMultiplier(item.unit);

        const srcMeta = lineSourceMeta.get(i);
        const itemLabelLower = `${item.product_name || ""} ${item.category || ""}`.toLowerCase();
        const isCornItem =
          itemLabelLower.includes("ভুট্টা") ||
          itemLabelLower.includes("corn") ||
          itemLabelLower.includes("maize");
        const buId =
          srcMeta?.sourceType === "FEED"
            ? feedBu?.id
            : srcMeta?.sourceType === "EGG"
            ? eggBu?.id
            : srcMeta?.sourceType === "CHICKEN"
            ? poultryBu?.id
            : isCornItem
            ? cornBu?.id
            : undefined;

        await tx.order_details.create({
          data: {
            order_id: newOrder.id,
            product_id: BigInt(item.product_id),
            quantity: String(item.quantity),
            price: String(item.price || "0"),
            selling_price: String(item.selling_price || item.price || "0"),
            user_id: BigInt(userId),
            stock_lifecycle_state: "DEDUCTED_AT_INVOICE",
          },
        });

        const metaTag =
          srcMeta?.sourceType === "CHICKEN"
            ? ` | [FLOCK:${srcMeta.entityId}][STAGE:${srcMeta.stage}][SOLD_PCS:${srcMeta.pieces}][UNIT:${item.unit || "পিস"}]`
            : srcMeta?.sourceType === "EGG"
            ? ` | [EGG_GRADE:${srcMeta.gradeLabel || "ডিম"}][UNIT:${item.unit}][PIECES:${srcMeta.pieces}]`
            : ` | [UNIT:${item.unit}][NAME:${item.product_name}]`;

        await recordStockMovement(
          {
            productId: item.product_id,
            businessUnitId: buId,
            movementType: "SALE_OUTWARD",
            quantity: Math.max(0.001, decrementQty),
            unitPrice: parseFloat(String(item.selling_price || item.price || "0")),
            referenceType: "ORDER",
            referenceId: newOrder.id,
            referenceNo: orderNumber,
            date: invDate,
            note: `ক্যাশ মেমো #${orderNumber} (${item.quantity} ${item.unit})${metaTag}`,
            userId,
            allowNegativeStock: sourceSyncedIndices.has(i) && srcMeta?.sourceType !== "FEED",
          },
          tx
        );

        const overrideQty = postSaleProductStockOverride.get(Number(item.product_id));
        if (overrideQty !== undefined) {
          await tx.products.update({
            where: { id: BigInt(item.product_id) },
            data: { quantity: overrideQty },
          });
        }
      }

      // 6. Payment Details
      await tx.order_payment_details.create({
        data: {
          order_id: newOrder.id,
          paid_amount: paidNum,
          transaction_id: transaction_id || null,
          payment_method: payment_method || "Cash",
          payment_status: payment_status || (computedDue <= 0 ? "Paid" : paidNum > 0 ? "Partial" : "Due"),
          due_collection_date: invDate.toISOString().split("T")[0],
          user_id: BigInt(userId),
        },
      });

      // 7. Customer Party Ledger & Due Update
      await recordPartyTransaction(
        {
          partyType: "CUSTOMER",
          customerId: customer_id,
          transactionType: "INVOICE",
          referenceType: "ORDER",
          referenceId: newOrder.id,
          referenceNo: orderNumber,
          debit: totalOrderValue,
          credit: paidNum,
          date: invDate,
          note: `ক্যাশ মেমো #${orderNumber}${payer === "OFFICE" && officeDeliveryCharge > 0 ? ` (ডেলিভারি চার্জ ৳${officeDeliveryCharge} অফিস বহন)` : ""}`,
          userId,
        },
        tx
      );

      // 8. Financial Inflow if payment received
      if (paidNum > 0) {
        const financialAccount = await getAccountByPaymentMethod(payment_method, tx);
        if (financialAccount) {
          await recordFinancialTransaction(
            {
              accountId: financialAccount.id,
              transactionType: "INFLOW",
              amount: paidNum,
              referenceType: "SALE_PAYMENT",
              referenceId: newOrder.id,
              referenceNo: orderNumber,
              date: invDate,
              note: `বিক্রয় আদায় #${orderNumber} (${payment_method || "Cash"})`,
              userId,
            },
            tx
          );
        }
      }

      // 9. Optional Own Vehicle Dispatch Trip (atomically linked to this Sales Invoice!)
      let createdTripNo: string | null = null;
      if (vehicle_dispatch && Number(vehicle_dispatch.vehicle_id) > 0) {
        const cargoTypes = new Set(
          validItems.map((it: any) => {
            const st = it.stock_source?.source_type;
            const nm = String(it.product_name || "").toLowerCase();
            if (st === "FEED") return "FEED";
            if (st === "EGG") return "EGG";
            if (st === "CHICKEN") return "CHICKS";
            if (nm.includes("ভুট্টা") || nm.includes("corn")) return "CORN";
            return "OTHER";
          })
        );
        const inferredCargo =
          cargoTypes.size > 1 ? "MIXED" : Array.from(cargoTypes)[0] || "FEED";
        const cargoSummary = validItems
          .map((it: any) => `${it.product_name} (${it.quantity} ${it.unit})`)
          .join(", ")
          .slice(0, 240);

        const trip = await createVehicleTripInTx(tx, {
          vehicleId: Number(vehicle_dispatch.vehicle_id),
          driverId: vehicle_dispatch.driver_id ? Number(vehicle_dispatch.driver_id) : null,
          driverName: vehicle_dispatch.driver_name || null,
          driverMobile: vehicle_dispatch.driver_mobile || null,
          loaderId: vehicle_dispatch.loader_id ? Number(vehicle_dispatch.loader_id) : null,
          loaderNames: vehicle_dispatch.loader_names || null,
          cargoType: inferredCargo,
          cargoSummary,
          destination:
            vehicle_dispatch.destination?.trim() ||
            customerRecord?.address_details ||
            customerRecord?.customer_name ||
            "কাস্টমার ডেলিভারি",
          partyType: "CUSTOMER",
          customerId: Number(customer_id),
          partyName: customerRecord?.customer_name || null,
          orderId: newOrder.id,
          deliveryCharge: rawDeliveryFare,
          chargePaidBy: payer,
          loadingCost: Number(vehicle_dispatch.loading_cost || 0),
          driverAllowance: Number(vehicle_dispatch.driver_allowance || 0),
          fuelCost: Number(vehicle_dispatch.fuel_cost || 0),
          tollOtherCost: Number(vehicle_dispatch.toll_other_cost || 0),
          collectedAmount: payer === "OFFICE" ? rawDeliveryFare : Math.min(rawDeliveryFare, paidNum),
          paymentMethod: payment_method || "Cash",
          tripDate: invDate,
          status: "DELIVERED",
          note: `মেমো #${orderNumber} ডেলিভারি`,
          userId,
          recordFinancials: true,
        });
        createdTripNo = trip.trip_no;
      }

      // 10. Audit log
      await logAudit(
        {
          userId,
          action: "CREATE",
          entityType: "ORDER",
          entityId: String(newOrder.id),
          newValues: {
            order_no: orderNumber,
            total_order_value: totalOrderValue,
            paid: paidNum,
            due: computedDue,
            delivery_payer: payer,
            office_delivery_charge: officeDeliveryCharge,
            trip_no: createdTripNo,
          },
        },
        tx
      );

      return {
        orderId: Number(newOrder.id),
        orderNo: orderNumber,
        tripNo: createdTripNo,
      };
    });

    try {
      await recordActivity({
        req,
        userId,
        action: "CREATE",
        module: "Sales Portal",
        entityId: result.orderNo,
        description: `Created sales memo #${result.orderNo}${result.tripNo ? ` with vehicle trip ${result.tripNo}` : ""}`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      success: true,
      message: "ক্যাশ মেমো সফলভাবে সংরক্ষিত হয়েছে!",
      invoice_id: result.orderId,
      order_id: result.orderId,
      order_no: result.orderNo,
      trip_no: result.tripNo,
      data: { id: result.orderId, order_no: result.orderNo, trip_no: result.tripNo },
    });
  } catch (error: any) {
    console.error("Create Order Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "অর্ডার সম্পন্ন করতে ব্যর্থ হয়েছে" },
      { status: 400 }
    );
  }
}
