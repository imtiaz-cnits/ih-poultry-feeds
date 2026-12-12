import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { Prisma } from "@prisma/client";
import { calculateAgeInMonthsAndDays } from "@/lib/unit-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthUser(req);
    const fallbackUser = await prisma.users.findFirst({ select: { id: true } });
    const userId = user?.id ? BigInt(user.id) : (fallbackUser ? fallbackUser.id : BigInt(1));

    const body = await req.json();
    const {
      type, // "EGG" | "CHICKEN" | "FISH"
      source_id,
      product_name,
      quantity,
      unit, // "Pcs" | "Hali" | "Khacha" | "Kg" | "Gram"
      sell_price,
      cost_price,
      metadata,
    } = body;

    const qtyNum = parseFloat(quantity);
    if (!product_name || isNaN(qtyNum) || qtyNum <= 0) {
      return NextResponse.json(
        { status: "fail", message: "সঠিক পণ্যের নাম ও পরিমাণ প্রদান করুন" },
        { status: 400 }
      );
    }

    const sellPriceNum = parseFloat(sell_price) || 0;
    const costPriceNum = parseFloat(cost_price) || 0;

    // Run within a Prisma transaction
    const result = await prisma.$transaction(async (tx) => {
      // 1. Deduct stock from source based on type
      if (type === "EGG") {
        let piecesToDeduct = qtyNum;
        if (unit === "Hali") {
          piecesToDeduct = qtyNum * 4;
        } else if (unit === "Khacha" || unit === "Tray") {
          piecesToDeduct = qtyNum * 30;
        }

        if (source_id) {
          const col = await tx.egg_collections.findUnique({
            where: { id: BigInt(source_id) },
          });
          if (col) {
            const currentAccepted = col.accepted_quantity || 0;
            const newAccepted = Math.max(0, currentAccepted - Math.round(piecesToDeduct));
            await tx.egg_collections.update({
              where: { id: col.id },
              data: { accepted_quantity: newAccepted },
            });
          }
        }
      } else if (type === "CHICKEN") {
        if (source_id) {
          const flock = await tx.poultry_flocks.findUnique({
            where: { id: BigInt(source_id) },
          });
          if (!flock) {
            throw new Error("নির্বাচিত মুরগি বা বাচ্চার শেড পাওয়া যায়নি!");
          }
          if (qtyNum > flock.current_birds_count) {
            throw new Error(
              `শেডে বর্তমান মুরগি/বাচ্চা আছে ${flock.current_birds_count} টি, এর বেশি প্রোডাক্টে যোগ করা সম্ভব নয়!`
            );
          }
        }
      }

      // 2. Determine target Category, Unit & Brand safely (never rely on hardcoded FK IDs)
      const [allCategories, allUnits, firstBrand] = await Promise.all([
        tx.categories.findMany({ select: { id: true, category_name: true } }),
        tx.units.findMany({ select: { id: true, unit_name: true } }),
        tx.brands.findFirst({ select: { id: true } }),
      ]);

      let brandId = firstBrand?.id;
      if (!brandId) {
        const createdBrand = await tx.brands.create({
          data: { name: "General", status: "active", user_id: userId },
          select: { id: true },
        });
        brandId = createdBrand.id;
      }

      const matchedCat = allCategories.find((c) => {
        const n = (c.category_name || "").toLowerCase();
        if (type === "CHICKEN") return n.includes("chick") || n.includes("poultry") || n.includes("মুরগি");
        if (type === "FISH") return n.includes("fish") || n.includes("মাছ") || n.includes("aqua");
        return n.includes("egg") || n.includes("ডিম");
      });
      let targetCategoryId = matchedCat?.id || allCategories[0]?.id;
      if (!targetCategoryId) {
        const catName =
          type === "CHICKEN"
            ? "মুরগি ও বাচ্চা (Poultry)"
            : type === "FISH"
            ? "মাছ (Fisheries)"
            : "ডিম (Poultry Eggs)";
        const createdCat = await tx.categories.create({
          data: { category_name: catName, status: "active", user_id: userId },
          select: { id: true },
        });
        targetCategoryId = createdCat.id;
      }

      const unitLower = String(unit || "Pcs").toLowerCase();
      const matchedUnit = allUnits.find((u) => {
        const n = (u.unit_name || "").toLowerCase();
        if (unitLower === "kg" || unitLower === "gram") return n.includes("kg") || n.includes("কেজি");
        if (unitLower === "hali") return n.includes("hali") || n.includes("হালি");
        if (unitLower === "khacha" || unitLower === "tray") return n.includes("tray") || n.includes("খাঁচা") || n.includes("ট্রে");
        return n.includes("piece") || n.includes("pcs") || n.includes("পিস");
      });
      let targetUnitId = matchedUnit?.id || allUnits[0]?.id;
      if (!targetUnitId) {
        const unitLabel =
          unitLower === "kg" || unitLower === "gram"
            ? "কেজি (Kg)"
            : unitLower === "hali"
            ? "হালি (Hali)"
            : unitLower === "khacha" || unitLower === "tray"
            ? "খাঁচা / ট্রে (Tray)"
            : "পিস (Piece)";
        const createdUnit = await tx.units.create({
          data: { unit_name: unitLabel, status: "active", user_id: userId },
          select: { id: true },
        });
        targetUnitId = createdUnit.id;
      }

      // Quantity to add to commercial product (if Gram, convert to Kg)
      const addedCommercialQty = unit === "Gram" ? qtyNum / 1000 : qtyNum;

      // 3. Find or Create Product in commercial inventory
      const flockTag = type === "CHICKEN" && source_id ? `FLOCK:${source_id}` : null;
      const chickenSizeGroup =
        type === "CHICKEN" ? String(metadata?.size_group || "LARGE") : null;
      const chickenWeight =
        type === "CHICKEN" && metadata?.weight ? String(metadata.weight).trim() : null;
      const chickenImg =
        type === "CHICKEN"
          ? chickenSizeGroup === "MEDIUM"
            ? "/images/products/chicken-medium.svg"
            : "/images/products/chicken-large.svg"
          : undefined;

      let existingProduct = flockTag
        ? await tx.products.findFirst({
            where: {
              surface_finish: flockTag,
              status: { not: "deleted" },
            },
          })
        : null;

      if (!existingProduct) {
        existingProduct = await tx.products.findFirst({
          where: {
            product_name: { equals: product_name.trim() },
            status: { not: "deleted" },
          },
        });
      }

      let maxFlockBirds = Infinity;
      if (type === "CHICKEN" && source_id) {
        const f = await tx.poultry_flocks.findUnique({ where: { id: BigInt(source_id) } });
        if (f) maxFlockBirds = f.current_birds_count;
      }

      let productRecord;
      let finalStock = addedCommercialQty;
      if (existingProduct) {
        const currentQty = parseFloat(existingProduct.quantity || "0");
        finalStock =
          type === "CHICKEN"
            ? Math.min(
                maxFlockBirds,
                metadata?.replace_qty ? addedCommercialQty : currentQty + addedCommercialQty
              )
            : currentQty + addedCommercialQty;
        productRecord = await tx.products.update({
          where: { id: existingProduct.id },
          data: {
            product_name: product_name.trim(),
            quantity: String(finalStock),
            sell_price: String(sellPriceNum > 0 ? sellPriceNum : existingProduct.sell_price),
            cost_price: String(costPriceNum > 0 ? costPriceNum : existingProduct.cost_price),
            ...(flockTag ? { surface_finish: flockTag } : {}),
            ...(chickenSizeGroup ? { grade: chickenSizeGroup } : {}),
            ...(chickenWeight ? { door_side: chickenWeight } : {}),
            ...(chickenImg ? { img_url: chickenImg } : {}),
            status: "active",
            updated_at: new Date(),
          },
        });
      } else {
        const codeSuffix = Math.floor(1000 + Math.random() * 9000);
        const prefix = type === "EGG" ? "EGG" : type === "CHICKEN" ? "CHK" : "FSH";
        const generatedCode = [`PRD-${prefix}-${codeSuffix}`];
        finalStock = type === "CHICKEN" ? Math.min(maxFlockBirds, addedCommercialQty) : addedCommercialQty;

        productRecord = await tx.products.create({
          data: {
            product_name: product_name.trim(),
            product_code: generatedCode,
            quantity: String(finalStock),
            cost_price: String(costPriceNum),
            sell_price: String(sellPriceNum),
            status: "active",
            category_id: targetCategoryId,
            unit_id: targetUnitId,
            brand_id: brandId,
            user_id: userId,
            ...(flockTag ? { surface_finish: flockTag } : {}),
            ...(chickenSizeGroup ? { grade: chickenSizeGroup } : {}),
            ...(chickenWeight ? { door_side: chickenWeight } : {}),
            ...(chickenImg ? { img_url: chickenImg } : {}),
          },
        });
      }

      // 4. Record Stock Movement
      const buCode = type === "EGG" ? "EGG" : "POULTRY";
      const bu = await tx.business_units.findUnique({ where: { code: buCode } });

      await tx.stock_movements.create({
        data: {
          product_id: productRecord.id,
          business_unit_id: bu ? bu.id : null,
          movement_type: "STOCK_CONVERSION_INWARD",
          quantity: new Prisma.Decimal(addedCommercialQty.toFixed(2)),
          unit_price: new Prisma.Decimal(costPriceNum.toFixed(2)),
          total_value: new Prisma.Decimal((addedCommercialQty * costPriceNum).toFixed(2)),
          stock_after: new Prisma.Decimal(finalStock.toFixed(2)),
          reference_type: "STOCK_TO_PRODUCT_CONVERSION",
          reference_no: `CNV-${Date.now()}`,
          date: new Date(),
          note: `খামার স্টক হতে বিক্রয়যোগ্য পণ্যে রূপান্তর: ${qtyNum} ${unit} (${product_name})`,
          user_id: userId,
        },
      });

      return productRecord;
    });

    return NextResponse.json({
      status: "success",
      message: `${product_name} সফলভাবে বিক্রয়যোগ্য পণ্যে যুক্ত করা হয়েছে এবং স্টক থেকে সমন্বয় করা হয়েছে!`,
      data: {
        product_id: Number(result.id),
        product_name: result.product_name,
        total_quantity: result.quantity,
      },
    });
  } catch (error: any) {
    console.error("Stock Convert to Product Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "পণ্য হিসেবে যুক্ত করতে ব্যর্থ হয়েছে" },
      { status: 500 }
    );
  }
}
