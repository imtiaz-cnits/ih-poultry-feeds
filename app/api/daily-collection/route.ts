import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

const BANGLA_DAYS = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const { searchParams } = new URL(req.url);
    const todayStr = new Date().toISOString().split("T")[0];
    const dateStr = searchParams.get("date") || todayStr;

    const [y, m, d] = dateStr.split("-").map(Number);
    const startDate = new Date(y, m - 1, d, 0, 0, 0, 0);
    const endDate = new Date(y, m - 1, d, 23, 59, 59, 999);
    const weekdayBn = BANGLA_DAYS[startDate.getDay()] || "";

    const [orders, customerPayments, expenses, vehicleExpenses, vehicleTrips, customers, expenseTypes] =
      await Promise.all([
        prisma.orders.findMany({
          where: {
            OR: [
              { invoice_date: { gte: startDate, lte: endDate } },
              { invoice_date: null, created_at: { gte: startDate, lte: endDate } },
            ],
          },
          include: {
            customers: { select: { id: true, customer_name: true } },
            order_details: {
              include: {
                products: { select: { id: true, product_name: true, surface_finish: true } },
              },
            },
            order_payment_details: { take: 1, orderBy: { id: "desc" } },
          },
          orderBy: { id: "asc" },
        }),
        prisma.customer_payment_details.findMany({
          where: {
            OR: [
              { due_collection_date: { gte: startDate, lte: endDate } },
              { due_collection_date: null, created_at: { gte: startDate, lte: endDate } },
            ],
          },
          include: {
            customers: { select: { id: true, customer_name: true } },
          },
          orderBy: { id: "asc" },
        }),
        prisma.expenses.findMany({
          where: {
            OR: [
              { date: dateStr },
              { created_at: { gte: startDate, lte: endDate } },
            ],
          },
          include: {
            expense_types: { select: { type_name: true } },
          },
          orderBy: { id: "asc" },
        }),
        prisma.vehicle_expenses.findMany({
          where: { date: { gte: startDate, lte: endDate } },
          include: {
            vehicles: { select: { vehicle_no: true } },
            vehicle_staff: { select: { name: true } },
          },
          orderBy: { id: "asc" },
        }),
        prisma.vehicle_trips.findMany({
          where: { trip_date: { gte: startDate, lte: endDate }, status: { not: "CANCELLED" } },
          include: {
            vehicles: { select: { vehicle_no: true } },
            customers: { select: { customer_name: true } },
          },
          orderBy: { id: "asc" },
        }),
        prisma.customers.findMany({
          select: { id: true, customer_name: true, mobile: true, previous_due_amount: true },
          orderBy: { id: "desc" },
          take: 200,
        }),
        prisma.expense_types.findMany({
          where: { status: "active" },
          select: { id: true, type_name: true },
          orderBy: { id: "asc" },
        }),
      ]);

    // Column 1 & 2: Egg Sales (ডিম | টাকা / ক্রেতা)
    const eggSales: Array<{
      id: string;
      qty_label: string;
      pieces: number;
      amount: number;
      paid_amount: number;
      party_or_cash: string;
      is_due: boolean;
      order_id: number;
      order_no: string;
    }> = [];

    // Column 3: Collections (কালেকশন — কাস্টমার বকেয়া আদায় + নগদ ফিড/বিক্রয় জমা + গাড়ি ভাড়া আদায়)
    const collections: Array<{
      id: string;
      source: "DUE_COLLECTION" | "CASH_SALE" | "VEHICLE_FARE";
      label: string;
      amount: number;
      payment_method: string;
      ref_no: string;
    }> = [];

    // Column 4: Expenses (খরচ — দোকান/অফিস খরচ + গাড়ির খরচ + লোডিং/ড্রাইভার খরচ)
    const dailyExpenses: Array<{
      id: string;
      source: "GENERAL" | "VEHICLE" | "TRIP";
      label: string;
      amount: number;
      ref_no: string;
    }> = [];

    for (const o of orders) {
      const custName = o.customers?.customer_name || "নগদ কাস্টমার";
      const paid = Number(o.paid_amount || 0);
      const due = Number(o.due_amount || 0);
      const payMethod = o.order_payment_details?.[0]?.payment_method || "Cash";

      const hasEgg = o.order_details.some(
        (d) =>
          d.products?.surface_finish === "EGG_UNIFIED" ||
          (d.products?.product_name || "").includes("ডিম")
      );
      const hasFeedOrOther = o.order_details.some(
        (d) =>
          d.products?.surface_finish !== "EGG_UNIFIED" &&
          !(d.products?.product_name || "").includes("ডিম")
      );

      if (hasEgg) {
        for (const d of o.order_details) {
          if (
            d.products?.surface_finish === "EGG_UNIFIED" ||
            (d.products?.product_name || "").includes("ডিম")
          ) {
            const qty = parseFloat(d.quantity || "0") || 0;
            const lineTotal = qty * (parseFloat(d.selling_price || "0") || 0);
            eggSales.push({
              id: `egg-${d.id}`,
              qty_label: `${qty} একক`,
              pieces: Math.round(qty),
              amount: Number(lineTotal.toFixed(2)),
              paid_amount: paid,
              party_or_cash: due > 0 && paid === 0 ? `${custName} (বাকি)` : `${custName} • ৳${paid.toLocaleString()}`,
              is_due: due > 0 && paid === 0,
              order_id: Number(o.id),
              order_no: o.order_no || `#${o.id}`,
            });
          }
        }
      }

      if (paid > 0 && (hasFeedOrOther || !hasEgg)) {
        collections.push({
          id: `sale-${o.id}`,
          source: "CASH_SALE",
          label: `${custName} (নগদ খাদ্য/পণ্য)`,
          amount: Number(paid.toFixed(2)),
          payment_method: payMethod,
          ref_no: o.order_no || `#${o.id}`,
        });
      }
    }

    for (const cp of customerPayments) {
      const amt = parseFloat(cp.paid_amount || "0") || 0;
      if (amt <= 0) continue;
      collections.push({
        id: `due-${cp.id}`,
        source: "DUE_COLLECTION",
        label: cp.customers?.customer_name || "কাস্টমার",
        amount: Number(amt.toFixed(2)),
        payment_method: cp.payment_method || "Cash",
        ref_no: `COL-${cp.id}`,
      });
    }

    for (const tr of vehicleTrips) {
      if (!tr.order_id && tr.charge_paid_by !== "OFFICE" && Number(tr.collected_amount || 0) > 0) {
        collections.push({
          id: `trip-fare-${tr.id}`,
          source: "VEHICLE_FARE",
          label: `গাড়ি ভাড়া (${tr.vehicles?.vehicle_no || ""} • ${tr.customers?.customer_name || tr.party_name || tr.destination})`,
          amount: Number(tr.collected_amount),
          payment_method: "Cash",
          ref_no: tr.trip_no,
        });
      }
      const tripCost =
        Number(tr.loading_cost || 0) +
        Number(tr.driver_allowance || 0) +
        Number(tr.fuel_cost || 0) +
        Number(tr.toll_other_cost || 0);
      if (tripCost > 0) {
        dailyExpenses.push({
          id: `trip-exp-${tr.id}`,
          source: "TRIP",
          label: `ট্রিপ খরচ (${tr.vehicles?.vehicle_no || ""} • লোডার: ${tr.loader_names || "—"})`,
          amount: Number(tripCost.toFixed(2)),
          ref_no: tr.trip_no,
        });
      }
    }

    for (const ex of expenses) {
      const amt = Number(ex.expense_amount || 0);
      if (amt <= 0) continue;
      dailyExpenses.push({
        id: `exp-${ex.id}`,
        source: "GENERAL",
        label: ex.expense_details?.trim() || ex.expense_types?.type_name || "খরচ",
        amount: Number(amt.toFixed(2)),
        ref_no: `EXP-${ex.id}`,
      });
    }

    for (const vx of vehicleExpenses) {
      const amt = Number(vx.amount || 0);
      if (amt <= 0) continue;
      dailyExpenses.push({
        id: `vexp-${vx.id}`,
        source: "VEHICLE",
        label: `গাড়ি (${vx.vehicles?.vehicle_no || ""}): ${vx.note || vx.expense_category}${vx.vehicle_staff?.name ? ` (${vx.vehicle_staff.name})` : ""}`,
        amount: Number(amt.toFixed(2)),
        ref_no: vx.expense_no,
      });
    }

    const totalEggCash = eggSales.reduce((s, x) => s + (x.is_due ? 0 : x.amount), 0);
    const totalEggSaleAmount = eggSales.reduce((s, x) => s + x.amount, 0);
    const totalCollections = collections.reduce((s, x) => s + x.amount, 0);
    const totalExpenses = dailyExpenses.reduce((s, x) => s + x.amount, 0);
    const totalCashIn = totalEggCash + totalCollections;
    const netCashInHand = totalCashIn - totalExpenses;

    return NextResponse.json({
      status: "success",
      data: {
        date: dateStr,
        weekday_bn: weekdayBn,
        egg_sales: eggSales,
        collections,
        expenses: dailyExpenses,
        summary: {
          total_egg_sale_amount: Number(totalEggSaleAmount.toFixed(2)),
          total_egg_cash: Number(totalEggCash.toFixed(2)),
          total_collections: Number(totalCollections.toFixed(2)),
          total_cash_in: Number(totalCashIn.toFixed(2)),
          total_expenses: Number(totalExpenses.toFixed(2)),
          net_cash_in_hand: Number(netCashInHand.toFixed(2)),
        },
        customers: customers.map((c) => ({
          id: Number(c.id),
          name: c.customer_name,
          mobile: c.mobile,
          due: parseFloat(c.previous_due_amount || "0") || 0,
        })),
        expense_types: expenseTypes.map((et) => ({
          id: Number(et.id),
          type_name: et.type_name,
        })),
      },
    });
  } catch (error: any) {
    console.error("Daily Collection GET Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "ডেইলি কালেকশন লোড ব্যর্থ হয়েছে" },
      { status: 500 }
    );
  }
}
