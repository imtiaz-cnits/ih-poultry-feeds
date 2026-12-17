import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getAuthUser } from "@/lib/auth";
import { recordActivity } from "@/lib/audit-service";
import { recordStockMovement } from "@/lib/stock-service";
import { formatUnitBangla } from "@/lib/tiles-calculator";

export const dynamic = "force-dynamic";

const CACHE_KEY = "medication_schedules_v1";
const APPLICATIONS_CACHE_KEY = "medication_applications_v1";

const LEGACY_FISH_REGEX = /পুকুর|তেলাপিয়া|তেলাপিয়া|রুই|পাঙ্গাস|পাঙাশ|কাতলা|মাছ|অক্সিজেন|চুন ও জিওলাইট|জিওলাইট|পটাশিয়াম|fish|pond/i;

function isLegacyFishRecord(item: any): boolean {
  if (!item) return true;
  if (String(item.target_type || "").toUpperCase() === "FISH") return true;
  const combined = `${item.medicine_name || ""} ${item.target_name || ""} ${item.disease || ""} ${item.note || ""}`;
  return LEGACY_FISH_REGEX.test(combined);
}

const DEFAULT_SCHEDULES = [
  {
    id: 1,
    medicine_name: "রানিখেত ভ্যাকসিন (RDV / Lasota)",
    target_type: "POULTRY",
    target_name: "শেড #১ (লেয়ার শেড)",
    disease: "রানিখেত রোগ প্রতিরোধ",
    dosage: "১ ফোঁটা চোখে অথবা প্রতি ১০০০ পাখির জন্য ১০ লিটার ঠান্ডা পানিতে",
    frequency: "MONTHLY", // DAILY, WEEKLY, MONTHLY, YEARLY
    time_of_day: "MORNING", // MORNING, NOON, AFTERNOON, NIGHT
    status: "SCHEDULED",
    last_applied_date: "2026-10-15",
    next_due_date: "2026-11-15",
    applied_dates: [] as string[],
    note: "ভ্যাকসিন তৈরির ২ ঘণ্টার মধ্যে পানি শেষ করতে হবে। ক্লোরিনমুক্ত পানিতে মিশাতে হবে।",
    created_at: new Date().toISOString(),
  },
  {
    id: 2,
    medicine_name: "গামবোরো ভ্যাকসিন (IBDV Intermediate Plus)",
    target_type: "POULTRY",
    target_name: "শেড #৩ (বাচ্চা শেড)",
    disease: "গামবোরো রোগ প্রতিরোধ",
    dosage: "১ ফোঁটা চোখে ড্রপার দিয়ে",
    frequency: "WEEKLY",
    time_of_day: "MORNING",
    status: "SCHEDULED",
    last_applied_date: "2026-10-25",
    next_due_date: "2026-11-05",
    applied_dates: [] as string[],
    note: "বাচ্চার ১০ম ও ১৮তম দিনে বুস্টার ডোজ প্রয়োগ করতে হবে।",
    created_at: new Date().toISOString(),
  },
  {
    id: 3,
    medicine_name: "ভিটামিন ও অ্যামাইনো এসিড (ACI Vitamino Plus)",
    target_type: "POULTRY",
    target_name: "সকল শেড (মুরগি ও বাচ্চা)",
    disease: "গ্রোথ ও ডিম উৎপাদন বৃদ্ধি",
    dosage: "১ মিলি প্রতি ২ লিটার খাবার পানিতে",
    frequency: "DAILY",
    time_of_day: "NOON",
    status: "ACTIVE",
    last_applied_date: "2026-11-03",
    next_due_date: "2026-11-04",
    applied_dates: [] as string[],
    note: "দুপুরের নরমাল খাবার পানির সাথে ৫-৬ ঘণ্টা খেতে দিতে হবে।",
    created_at: new Date().toISOString(),
  },
  {
    id: 4,
    medicine_name: "নেক্রোসিন-ভেট (Necrocin-Vet 100ml)",
    target_type: "POULTRY",
    target_name: "নিজস্ব লেয়ার শেড-১",
    disease: "ব্যাকটেরিয়াল সংক্রমণ ও শ্বাসকষ্ট প্রতিরোধ",
    dosage: "১ মিলি প্রতি ২ লিটার খাবার পানিতে",
    frequency: "MONTHLY",
    time_of_day: "MORNING",
    status: "SCHEDULED",
    last_applied_date: "2026-10-10",
    next_due_date: "2026-11-10",
    applied_dates: [] as string[],
    note: "সকালের প্রথম খাবার পানির সাথে ৩ দিন একটানা দিতে হবে।",
    created_at: new Date().toISOString(),
  },
  {
    id: 5,
    medicine_name: "ক্যালসিয়াম ও ভিটামিন ডি৩ (Cal-D3 Vet)",
    target_type: "POULTRY",
    target_name: "নিজস্ব লেয়ার শেড-২",
    disease: "ডিমের খোসা শক্ত ও উৎপাদন বৃদ্ধি",
    dosage: "২ মিলি প্রতি লিটার খাবার পানিতে",
    frequency: "DAILY",
    time_of_day: "EVENING",
    status: "ACTIVE",
    last_applied_date: "2026-11-02",
    next_due_date: "2026-11-03",
    applied_dates: [] as string[],
    note: "সন্ধ্যায় লেয়ার মুরগির পানির সাথে মিশিয়ে দিতে হবে।",
    created_at: new Date().toISOString(),
  },
  {
    id: 6,
    medicine_name: "কৃমিনাশক ও লিভার টনিক (Levamisole + Livavit)",
    target_type: "POULTRY",
    target_name: "শেড #১ ও #২ (প্রাপ্তবয়স্ক লেয়ার)",
    disease: "কৃমি দমন ও লিভার সুরক্ষা",
    dosage: "২ মিলি প্রতি লিটার পানিতে",
    frequency: "MONTHLY",
    time_of_day: "AFTERNOON",
    status: "SCHEDULED",
    last_applied_date: "2026-10-05",
    next_due_date: "2026-11-05",
    applied_dates: [] as string[],
    note: "কৃমিনাশক দেওয়ার পরদিন টানা ৩ দিন লিভার টনিক দিতে হবে।",
    created_at: new Date().toISOString(),
  },
];

async function getStoredSchedules(): Promise<any[]> {
  try {
    const row = await prisma.cache.findUnique({
      where: { key: CACHE_KEY },
    });
    if (row && row.value) {
      const parsed = JSON.parse(row.value);
      if (Array.isArray(parsed)) {
        const cleaned = parsed
          .filter((item) => !isLegacyFishRecord(item))
          .map((item) => ({ ...item, target_type: "POULTRY" }));
        if (cleaned.length !== parsed.length) {
          try {
            await saveSchedules(cleaned);
          } catch {}
        }
        return cleaned;
      }
    }
  } catch (err) {
    console.error("Failed to read medication cache:", err);
  }

  // Seed default if not existing
  try {
    await prisma.cache.upsert({
      where: { key: CACHE_KEY },
      create: {
        key: CACHE_KEY,
        value: JSON.stringify(DEFAULT_SCHEDULES),
        expiration: 2147483647,
      },
      update: {},
    });
  } catch (e) {}

  return DEFAULT_SCHEDULES;
}

async function saveSchedules(schedules: any[]) {
  await prisma.cache.upsert({
    where: { key: CACHE_KEY },
    create: {
      key: CACHE_KEY,
      value: JSON.stringify(schedules),
      expiration: 2147483647,
    },
    update: {
      value: JSON.stringify(schedules),
      expiration: 2147483647,
    },
  });
}

async function getStoredApplications(): Promise<any[]> {
  try {
    const row = await prisma.cache.findUnique({
      where: { key: APPLICATIONS_CACHE_KEY },
    });
    if (row && row.value) {
      const parsed = JSON.parse(row.value);
      if (Array.isArray(parsed)) {
        const cleaned = parsed
          .filter((item) => !isLegacyFishRecord(item))
          .map((item) => ({ ...item, target_type: "POULTRY" }));
        if (cleaned.length !== parsed.length) {
          try {
            await saveApplications(cleaned);
          } catch {}
        }
        return cleaned;
      }
    }
  } catch (err) {
    console.error("Failed to read medication applications cache:", err);
  }
  return [];
}

async function saveApplications(apps: any[]) {
  await prisma.cache.upsert({
    where: { key: APPLICATIONS_CACHE_KEY },
    create: {
      key: APPLICATIONS_CACHE_KEY,
      value: JSON.stringify(apps),
      expiration: 2147483647,
    },
    update: {
      value: JSON.stringify(apps),
      expiration: 2147483647,
    },
  });
}

// GET: List all medication schedules, applied history & live DB medicine stock
export async function GET(req: NextRequest) {
  try {
    const [list, applications, rawMedicineProducts] = await Promise.all([
      getStoredSchedules(),
      getStoredApplications(),
      prisma.products.findMany({
        where: {
          status: { not: "deleted" },
          OR: [
            { categories: { category_name: { contains: "Medicine" } } },
            { categories: { category_name: { contains: "ঔষধ" } } },
            { categories: { category_name: { contains: "ওষুধ" } } },
            { product_name: { contains: "ভ্যাকসিন" } },
            { product_name: { contains: "ভিটামিন" } },
            { product_name: { contains: "নেক্রোসিন" } },
          ],
        },
        orderBy: { id: "desc" },
        include: {
          categories: { select: { category_name: true } },
          units: { select: { unit_name: true } },
        },
      }),
    ]);

    const medicine_stock = rawMedicineProducts
      .filter((p) => {
        const sf = String(p.surface_finish || "");
        return (
          sf !== "EGG_UNIFIED" &&
          !sf.startsWith("EGG_GRADE:") &&
          !sf.startsWith("FLOCK:") &&
          sf !== "PUBLIC_RETAIL"
        );
      })
      .map((p) => {
        const qty = parseFloat(p.quantity || "0") || 0;
        const costPrice = parseFloat(p.cost_price || "0") || 0;
        const sellPrice = parseFloat(p.sell_price || "0") || 0;
        return {
          id: Number(p.id),
          product_name: p.product_name,
          product_code: Array.isArray(p.product_code) ? (p.product_code as string[])[0] : "",
          quantity: Number(qty.toFixed(3)),
          unit: formatUnitBangla(p.units?.unit_name || "বোতল"),
          raw_unit: p.units?.unit_name || "বোতল",
          cost_price: costPrice,
          sell_price: sellPrice,
          stock_value: Number((qty * costPrice).toFixed(2)),
          category: p.categories?.category_name || "ঔষধ ও ভ্যাকসিন (Medicine)",
        };
      });

    return NextResponse.json({
      status: "success",
      data: list,
      applications,
      medicine_stock,
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to load medications" },
      { status: 500 }
    );
  }
}

// POST: Add Medicine Stock (synced to products & Sales Portal) OR add own-poultry schedule
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Branch A: Add new Medicine product or increment stock of an existing medicine product
    if (body.action === "ADD_MEDICINE_STOCK") {
      const authUser = await getAuthUser(req);
      const fallbackUser = await prisma.users.findFirst({ select: { id: true } });
      const userId = BigInt(authUser?.id || (fallbackUser ? Number(fallbackUser.id) : 1));

      const existingProductId = Number(body.existing_product_id || 0);
      const qtyToAdd = parseFloat(String(body.quantity || "0")) || 0;
      const costPrice = parseFloat(String(body.cost_price || "0")) || 0;
      const sellPrice = parseFloat(String(body.sell_price || "0")) || 0;
      const unitLabel = String(body.unit || "বোতল").trim();
      const noteText = String(body.note || "").trim();

      if (existingProductId > 0) {
        if (qtyToAdd <= 0) {
          return NextResponse.json(
            { status: "fail", message: "স্টক যোগের সঠিক পরিমাণ (০ এর বেশি) দিন" },
            { status: 400 }
          );
        }

        const updated = await prisma.$transaction(async (tx) => {
          const prod = await tx.products.findUnique({ where: { id: BigInt(existingProductId) } });
          if (!prod || prod.status === "deleted") {
            throw new Error("ওষুধ পণ্যটি পাওয়া যায়নি");
          }
          const nextCost = costPrice > 0 ? costPrice : parseFloat(prod.cost_price || "0") || 0;
          const nextSell = sellPrice > 0 ? sellPrice : parseFloat(prod.sell_price || "0") || nextCost;

          await tx.products.update({
            where: { id: prod.id },
            data: {
              cost_price: String(nextCost),
              sell_price: String(nextSell),
              status: "active",
            },
          });

          await recordStockMovement(
            {
              productId: Number(prod.id),
              movementType: "PURCHASE_INWARD",
              quantity: qtyToAdd,
              unitPrice: nextCost,
              referenceType: "ADJUSTMENT",
              referenceNo: `MED-IN-${Date.now().toString().slice(-5)}`,
              date: new Date(),
              note: noteText || `ওষুধ স্টক যোগ (+${qtyToAdd}) — ${prod.product_name}`,
              userId: Number(userId),
            },
            tx
          );

          return tx.products.findUnique({ where: { id: prod.id } });
        });

        try {
          await recordActivity({
            req,
            userId: Number(userId),
            action: "UPDATE",
            module: "Medicine Stock",
            entityId: String(existingProductId),
            description: `Added +${qtyToAdd} stock to medicine "${updated?.product_name}"`,
          });
        } catch {}

        return NextResponse.json({
          status: "success",
          message: `"${updated?.product_name}" এর স্টকে +${qtyToAdd} সফলভাবে যোগ হয়েছে (সেলস পোর্টালে স্বয়ংক্রিয়ভাবে যুক্ত)`,
          data: {
            id: Number(updated?.id || existingProductId),
            product_name: updated?.product_name,
            quantity: parseFloat(updated?.quantity || "0") || 0,
          },
        });
      }

      // Create a brand new Medicine product in `products` so it shows in BOTH /medications and /sales-portal
      const productName = String(body.product_name || "").trim();
      if (!productName) {
        return NextResponse.json({ status: "fail", message: "ওষুধ বা ভ্যাকসিনের নাম আবশ্যক" }, { status: 400 });
      }
      if (qtyToAdd < 0) {
        return NextResponse.json({ status: "fail", message: "পরিমাণ সঠিক নয়" }, { status: 400 });
      }

      const created = await prisma.$transaction(async (tx) => {
        let medCat = await tx.categories.findFirst({
          where: {
            OR: [
              { category_name: { contains: "Medicine" } },
              { category_name: { contains: "ঔষধ" } },
              { category_name: { contains: "ওষুধ" } },
            ],
          },
        });
        if (!medCat) {
          medCat = await tx.categories.create({
            data: { category_name: "ঔষধ ও ভ্যাকসিন (Medicine)", status: "active", user_id: userId },
          });
        }

        let unitRec = await tx.units.findFirst({
          where: { unit_name: { contains: unitLabel } },
        });
        if (!unitRec) {
          unitRec = await tx.units.create({
            data: { unit_name: unitLabel, status: "active", user_id: userId },
          });
        }

        let brand = await tx.brands.findFirst();
        if (!brand) {
          brand = await tx.brands.create({ data: { name: "General", status: "active", user_id: userId } });
        }

        const count = await tx.products.count();
        const code = `MED-${String(count + 101).padStart(4, "0")}`;
        const effSell = sellPrice > 0 ? sellPrice : costPrice;

        const prod = await tx.products.create({
          data: {
            product_name: productName,
            quantity: "0",
            cost_price: String(costPrice),
            sell_price: String(effSell),
            status: "active",
            product_code: [code],
            brand_id: brand.id,
            category_id: medCat.id,
            unit_id: unitRec.id,
            user_id: userId,
          },
        });

        if (qtyToAdd > 0) {
          await recordStockMovement(
            {
              productId: Number(prod.id),
              movementType: "PURCHASE_INWARD",
              quantity: qtyToAdd,
              unitPrice: costPrice,
              referenceType: "ADJUSTMENT",
              referenceNo: code,
              date: new Date(),
              note: noteText || `নতুন ওষুধ ওপেনিং স্টক (${qtyToAdd} ${unitLabel}) — ${productName}`,
              userId: Number(userId),
            },
            tx
          );
        }

        return prod;
      });

      try {
        await recordActivity({
          req,
          userId: Number(userId),
          action: "CREATE",
          module: "Medicine Stock",
          entityId: String(created.id),
          description: `Added new medicine "${productName}" (${qtyToAdd} ${unitLabel})`,
        });
      } catch {}

      return NextResponse.json({
        status: "success",
        message: `"${productName}" স্টকে যুক্ত হয়েছে এবং বিক্রয় পোর্টালেও দেখাবে!`,
        data: { id: Number(created.id), product_name: created.product_name },
      });
    }

    const {
      medicine_name,
      target_name,
      disease,
      dosage,
      frequency,
      time_of_day,
      last_applied_date,
      next_due_date,
      note,
    } = body;

    if (!medicine_name || !target_name || !dosage) {
      return NextResponse.json(
        { status: "fail", message: "ওষুধের নাম, শেডের নাম এবং ডোজ আবশ্যক" },
        { status: 400 }
      );
    }

    const currentList = await getStoredSchedules();
    const newId = currentList.length > 0 ? Math.max(...currentList.map((x: any) => Number(x.id) || 0)) + 1 : 1;
    const todayStr = new Date().toISOString().split("T")[0];

    const newRecord = {
      id: newId,
      medicine_name: String(medicine_name).trim(),
      target_type: "POULTRY",
      target_name: String(target_name).trim(),
      disease: disease ? String(disease).trim() : "নিয়মিত পরিচর্যা ও রোগ প্রতিরোধ",
      dosage: String(dosage).trim(),
      frequency: frequency || "DAILY",
      time_of_day: time_of_day || "MORNING",
      status: "ACTIVE",
      last_applied_date: last_applied_date || "",
      next_due_date: next_due_date || todayStr,
      applied_dates: [] as string[],
      note: note ? String(note).trim() : "",
      created_at: new Date().toISOString(),
    };

    currentList.unshift(newRecord);
    await saveSchedules(currentList);

    try {
      const authUser = await getAuthUser(req);
      await recordActivity({
        req,
        userId: authUser?.id,
        action: "CREATE",
        module: "Medication & Vaccine",
        entityId: String(newId),
        description: `Created medicine schedule "${newRecord.medicine_name}" for ${newRecord.target_name} (${newRecord.dosage})`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "ওষুধ ও ভ্যাকসিন শিডিউল সফলভাবে সংরক্ষিত হয়েছে",
      data: newRecord,
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to record medication" },
      { status: 500 }
    );
  }
}

// PUT: Update medicine stock product OR update own-poultry medication schedule
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();

    if (body.action === "UPDATE_MEDICINE_STOCK") {
      const productId = Number(body.id || 0);
      if (!productId) {
        return NextResponse.json({ status: "fail", message: "ওষুধ আইডি আবশ্যক" }, { status: 400 });
      }
      const authUser = await getAuthUser(req);
      const fallbackUser = await prisma.users.findFirst({ select: { id: true } });
      const userId = BigInt(authUser?.id || (fallbackUser ? Number(fallbackUser.id) : 1));

      const productName = String(body.product_name || "").trim();
      const nextQty = parseFloat(String(body.quantity ?? "0"));
      const costPrice = parseFloat(String(body.cost_price ?? "0")) || 0;
      const sellPrice = parseFloat(String(body.sell_price ?? "0")) || costPrice;
      const unitLabel = String(body.unit || "").trim();

      if (!productName) {
        return NextResponse.json({ status: "fail", message: "ওষুধের নাম আবশ্যক" }, { status: 400 });
      }

      await prisma.$transaction(async (tx) => {
        const existing = await tx.products.findUnique({ where: { id: BigInt(productId) } });
        if (!existing) throw new Error("ওষুধ পাওয়া যায়নি");

        let unitId = existing.unit_id;
        if (unitLabel) {
          let unitRec = await tx.units.findFirst({ where: { unit_name: { contains: unitLabel } } });
          if (!unitRec) {
            unitRec = await tx.units.create({
              data: { unit_name: unitLabel, status: "active", user_id: userId },
            });
          }
          unitId = unitRec.id;
        }

        const prevQty = parseFloat(existing.quantity || "0") || 0;
        const safeNextQty = Number.isFinite(nextQty) && nextQty >= 0 ? nextQty : prevQty;
        const diff = Number((safeNextQty - prevQty).toFixed(3));

        await tx.products.update({
          where: { id: existing.id },
          data: {
            product_name: productName,
            cost_price: String(costPrice),
            sell_price: String(sellPrice),
            unit_id: unitId,
          },
        });

        if (Math.abs(diff) > 0.0001) {
          await recordStockMovement(
            {
              productId,
              movementType: diff > 0 ? "ADJUSTMENT" : "DAMAGE_LOSS",
              quantity: Math.abs(diff),
              unitPrice: costPrice,
              referenceType: "ADJUSTMENT",
              referenceNo: `MED-ADJ-${Date.now().toString().slice(-5)}`,
              date: new Date(),
              note: `ওষুধ স্টক আপডেট (${prevQty} → ${safeNextQty}) — ${productName}`,
              userId: Number(userId),
              allowNegativeStock: true,
            },
            tx
          );
        }
      });

      return NextResponse.json({
        status: "success",
        message: `"${productName}" সফলভাবে আপডেট হয়েছে!`,
      });
    }

    const {
      id,
      medicine_name,
      target_name,
      disease,
      dosage,
      frequency,
      time_of_day,
      last_applied_date,
      next_due_date,
      note,
    } = body;

    if (!id) {
      return NextResponse.json({ status: "fail", message: "ID is required for editing" }, { status: 400 });
    }

    if (!medicine_name || !target_name || !dosage) {
      return NextResponse.json(
        { status: "fail", message: "ওষুধের নাম, শেডের নাম এবং ডোজ আবশ্যক" },
        { status: 400 }
      );
    }

    const currentList = await getStoredSchedules();
    const idx = currentList.findIndex((x: any) => Number(x.id) === Number(id));
    if (idx === -1) {
      return NextResponse.json({ status: "fail", message: "শিডিউল পাওয়া যায়নি" }, { status: 404 });
    }

    currentList[idx] = {
      ...currentList[idx],
      medicine_name: String(medicine_name).trim(),
      target_type: "POULTRY",
      target_name: String(target_name).trim(),
      disease: disease ? String(disease).trim() : currentList[idx].disease,
      dosage: String(dosage).trim(),
      frequency: frequency || currentList[idx].frequency,
      time_of_day: time_of_day || currentList[idx].time_of_day,
      last_applied_date: last_applied_date !== undefined ? last_applied_date : currentList[idx].last_applied_date,
      next_due_date: next_due_date || currentList[idx].next_due_date,
      note: note !== undefined ? String(note).trim() : currentList[idx].note,
      updated_at: new Date().toISOString(),
    };

    await saveSchedules(currentList);

    try {
      const authUser = await getAuthUser(req);
      await recordActivity({
        req,
        userId: authUser?.id,
        action: "UPDATE",
        module: "Medication & Vaccine",
        entityId: String(id),
        description: `Updated medicine schedule "${currentList[idx].medicine_name}" for ${currentList[idx].target_name}`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "ওষুধ ও ভ্যাকসিন শিডিউল সফলভাবে আপডেট করা হয়েছে",
      data: currentList[idx],
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to update medication schedule" },
      { status: 500 }
    );
  }
}

// PATCH: Apply a scheduled medication and record it into Poultry / Fish applied history
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, applied_date, note } = body;

    if (!id) {
      return NextResponse.json(
        { status: "fail", message: "শিডিউল আইডি আবশ্যক" },
        { status: 400 }
      );
    }

    const [currentList, currentApps] = await Promise.all([
      getStoredSchedules(),
      getStoredApplications(),
    ]);

    const idx = currentList.findIndex((x: any) => Number(x.id) === Number(id));
    if (idx === -1) {
      return NextResponse.json(
        { status: "fail", message: "শিডিউল পাওয়া যায়নি" },
        { status: 404 }
      );
    }

    const schedule = currentList[idx];
    const applyDate =
      applied_date && String(applied_date).trim()
        ? String(applied_date).trim()
        : new Date().toISOString().split("T")[0];

    const existingDates: string[] = Array.isArray(schedule.applied_dates)
      ? schedule.applied_dates
      : [];
    const updatedDates = existingDates.includes(applyDate)
      ? existingDates
      : [applyDate, ...existingDates];

    currentList[idx] = {
      ...schedule,
      last_applied_date: applyDate,
      applied_dates: updatedDates,
      updated_at: new Date().toISOString(),
    };

    const newAppId =
      currentApps.length > 0
        ? Math.max(...currentApps.map((a: any) => Number(a.id) || 0)) + 1
        : 1;

    const appRecord = {
      id: newAppId,
      schedule_id: Number(schedule.id),
      medicine_name: schedule.medicine_name,
      target_type: schedule.target_type || "POULTRY",
      target_name: schedule.target_name,
      disease: schedule.disease || "",
      dosage: schedule.dosage,
      frequency: schedule.frequency || "DAILY",
      time_of_day: schedule.time_of_day || "MORNING",
      applied_date: applyDate,
      applied_at: new Date().toISOString(),
      next_due_date: schedule.next_due_date || applyDate,
      note:
        note !== undefined && String(note).trim()
          ? String(note).trim()
          : schedule.note || "",
    };

    currentApps.unshift(appRecord);

    await Promise.all([
      saveSchedules(currentList),
      saveApplications(currentApps),
    ]);

    try {
      const authUser = await getAuthUser(req);
      await recordActivity({
        req,
        userId: authUser?.id,
        action: "APPLY",
        module: "Medication & Vaccine",
        entityId: String(schedule.id),
        description: `Applied medicine "${schedule.medicine_name}" (${schedule.target_type}) to ${schedule.target_name} on ${applyDate}`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "ওষুধ সফলভাবে প্রয়োগ হিসেবে সংরক্ষণ করা হয়েছে!",
      data: currentList[idx],
      application: appRecord,
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: "fail", message: error?.message || "ওষুধ প্রয়োগ সংরক্ষণ ব্যর্থ হয়েছে" },
      { status: 500 }
    );
  }
}

// DELETE: Delete a medicine stock product, a schedule, or an applied medication record
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const stockProductId = Number(searchParams.get("stock_product_id"));
    const applicationId = Number(searchParams.get("application_id"));
    const id = Number(searchParams.get("id"));

    if (stockProductId) {
      await prisma.products.update({
        where: { id: BigInt(stockProductId) },
        data: { status: "deleted", quantity: "0" },
      });
      try {
        const authUser = await getAuthUser(req);
        await recordActivity({
          req,
          userId: authUser?.id,
          action: "DELETE",
          module: "Medicine Stock",
          entityId: String(stockProductId),
          description: `Deleted medicine stock product #${stockProductId}`,
        });
      } catch {}
      return NextResponse.json({
        status: "success",
        message: "ওষুধটি স্টক তালিকা থেকে মুছে ফেলা হয়েছে",
      });
    }

    if (applicationId) {
      const [currentApps, currentSchedules] = await Promise.all([
        getStoredApplications(),
        getStoredSchedules(),
      ]);
      const targetApp = currentApps.find((a: any) => Number(a.id) === applicationId);
      const updatedApps = currentApps.filter((a: any) => Number(a.id) !== applicationId);
      await saveApplications(updatedApps);

      // Sync applied_dates on parent schedule if no remaining application exists for that schedule + date
      if (targetApp) {
        const stillHasSameDate = updatedApps.some(
          (a: any) =>
            Number(a.schedule_id) === Number(targetApp.schedule_id) &&
            a.applied_date === targetApp.applied_date
        );
        if (!stillHasSameDate) {
          const sIdx = currentSchedules.findIndex(
            (s: any) => Number(s.id) === Number(targetApp.schedule_id)
          );
          if (sIdx !== -1 && Array.isArray(currentSchedules[sIdx].applied_dates)) {
            currentSchedules[sIdx].applied_dates = currentSchedules[sIdx].applied_dates.filter(
              (d: string) => d !== targetApp.applied_date
            );
            await saveSchedules(currentSchedules);
          }
        }
      }

      try {
        const authUser = await getAuthUser(req);
        await recordActivity({
          req,
          userId: authUser?.id,
          action: "DELETE",
          module: "Medication & Vaccine",
          entityId: String(applicationId),
          description: `Deleted applied medication log #${applicationId}`,
        });
      } catch {}

      return NextResponse.json({
        status: "success",
        message: "প্রয়োগ রেকর্ড সফলভাবে মুছে ফেলা হয়েছে",
      });
    }

    if (!id) {
      return NextResponse.json({ status: "fail", message: "ID is required" }, { status: 400 });
    }

    let currentList = await getStoredSchedules();
    currentList = currentList.filter((x: any) => Number(x.id) !== id);
    await saveSchedules(currentList);

    try {
      const authUser = await getAuthUser(req);
      await recordActivity({
        req,
        userId: authUser?.id,
        action: "DELETE",
        module: "Medication & Vaccine",
        entityId: String(id),
        description: `Deleted medicine/vaccine schedule #${id}`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: "ওষুধ শিডিউল সফলভাবে মুছে ফেলা হয়েছে",
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to delete" },
      { status: 500 }
    );
  }
}
