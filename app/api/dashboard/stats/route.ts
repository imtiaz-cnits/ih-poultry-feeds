import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { BRAND } from "@/lib/brand";
import { formatEggsTrayPcs } from "@/lib/unit-calculator";
import { buildPartyDueSummary, fetchPartyDueMetaMap } from "@/lib/due-schedule-service";
import { isPublicCustomerRecord } from "@/lib/public-customer-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const period = searchParams.get("period") || "today";
    const fromDateParam = searchParams.get("from_date");
    const toDateParam = searchParams.get("to_date");

    const now = new Date();
    let startDate: Date | null = null;
    let endDate: Date | null = null;

    if (period === "today") {
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (period === "yesterday") {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      startDate = new Date(y.getFullYear(), y.getMonth(), y.getDate(), 0, 0, 0, 0);
      endDate = new Date(y.getFullYear(), y.getMonth(), y.getDate(), 23, 59, 59, 999);
    } else if (period === "week") {
      const d = new Date(now);
      d.setDate(d.getDate() - 7);
      startDate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
      endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (period === "month") {
      const d = new Date(now);
      d.setDate(d.getDate() - 30);
      startDate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
      endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (period === "custom" || fromDateParam || toDateParam) {
      if (fromDateParam && !toDateParam) {
        const [fy, fm, fd] = fromDateParam.split("-").map(Number);
        startDate = new Date(fy, fm - 1, fd, 0, 0, 0, 0);
        endDate = new Date(fy, fm - 1, fd, 23, 59, 59, 999);
      } else if (!fromDateParam && toDateParam) {
        const [ty, tm, td] = toDateParam.split("-").map(Number);
        startDate = new Date(ty, tm - 1, td, 0, 0, 0, 0);
        endDate = new Date(ty, tm - 1, td, 23, 59, 59, 999);
      } else if (fromDateParam && toDateParam) {
        const [fy, fm, fd] = fromDateParam.split("-").map(Number);
        const [ty, tm, td] = toDateParam.split("-").map(Number);
        startDate = new Date(fy, fm - 1, fd, 0, 0, 0, 0);
        endDate = new Date(ty, tm - 1, td, 23, 59, 59, 999);
      }
    } // "all": startDate and endDate remain null

    const dateFilter = startDate && endDate ? { gte: startDate, lte: endDate } : undefined;

    const [
      totalProducts,
      totalCustomers,
      totalSuppliers,
      totalOrders,
      recentOrders,
      periodOrders,
      periodExpenses,
      periodPurchases,
      periodDueCollections,
      periodReturns,
      customerDuesAgg,
      customersBaseDues,
      purchasesDueList,
      suppliersBaseDues,
      periodVehicleTrips,
      periodVehicleExpenses,
      allVehicleTripsDue,
      activeVehiclesCount,
      feedProducts,
      activeFlocks,
      unifiedEggProduct,
      financialAccounts,
      publicRetailProduct,
    ] = await Promise.all([
      prisma.products.count({ where: { status: { not: "system" } } }),
      prisma.customers.count(),
      prisma.suppliers.count(),
      prisma.orders.count(),
      prisma.orders.findMany({
        take: 10,
        orderBy: { id: "desc" },
        include: {
          customers: true,
        },
      }),
      prisma.orders.findMany({
        where: dateFilter ? { created_at: dateFilter } : undefined,
      }),
      prisma.expenses.findMany({
        where: dateFilter ? { created_at: dateFilter } : undefined,
        select: { expense_amount: true },
      }),
      prisma.purchases.findMany({
        where: dateFilter ? { created_at: dateFilter } : undefined,
        select: { due_amount: true },
      }),
      prisma.customer_payment_details.findMany({
        where: dateFilter ? { created_at: dateFilter } : undefined,
        select: { paid_amount: true, discount_amount: true },
      }),
      prisma.product_returns.findMany({
        where: dateFilter ? { created_at: dateFilter } : undefined,
        select: { amount: true },
      }),
      prisma.orders.aggregate({
        _sum: { due_amount: true },
      }),
      prisma.customers.findMany({
        select: {
          id: true,
          customer_id: true,
          customer_name: true,
          mobile: true,
          previous_due_amount: true,
          customer_status: true,
          credit_limit: true,
        },
      }),
      prisma.purchases.findMany({
        select: { due_amount: true },
      }),
      prisma.suppliers.findMany({
        select: {
          id: true,
          purchase_payable_amount: true,
          supplier_status: true,
        },
      }),
      prisma.vehicle_trips.findMany({
        where: {
          status: { not: "CANCELLED" },
          ...(dateFilter ? { trip_date: dateFilter } : {}),
        },
      }),
      prisma.vehicle_expenses.findMany({
        where: dateFilter ? { date: dateFilter } : undefined,
        select: { amount: true },
      }),
      prisma.vehicle_trips.aggregate({
        where: { status: { not: "CANCELLED" } },
        _sum: { due_amount: true },
      }),
      prisma.vehicles.count({
        where: { status: "ACTIVE" },
      }),
      prisma.feed_products.findMany({
        include: {
          products: { select: { quantity: true, product_name: true } },
        },
      }),
      prisma.poultry_flocks.findMany({
        where: { status: "ACTIVE" },
        select: { flock_purpose: true, current_birds_count: true },
      }),
      prisma.products.findFirst({
        where: {
          status: "active",
          OR: [
            { surface_finish: "EGG_UNIFIED" },
            { product_name: { contains: "ডিম" } },
            { product_name: { contains: "Egg" } },
          ],
        },
        orderBy: { id: "asc" },
        select: { quantity: true },
      }),
      prisma.financial_accounts.findMany({
        where: { status: "ACTIVE" },
        select: { balance: true },
      }),
      prisma.products.findFirst({
        where: { surface_finish: "PUBLIC_RETAIL" },
        select: { id: true },
      }),
    ]);

    // Financial Computations for Selected Period
    let income = 0;
    let orderCashCollection = 0;
    let orderDiscountAmount = 0;
    let orderDueAmount = 0;
    let officeDeliveryExpense = 0;

    periodOrders.forEach((o) => {
      income += Number(o.sub_total || 0);
      orderCashCollection += Number(o.paid_amount || 0);
      orderDiscountAmount += Number(o.discount_amount || 0);
      orderDueAmount += Number(o.due_amount || 0);
      officeDeliveryExpense += Number(o.office_delivery_charge || 0);
    });

    const dueCollectionsPaid = periodDueCollections.reduce((sum, c) => sum + Number(c.paid_amount || 0), 0);
    const dueCollectionsDiscount = periodDueCollections.reduce((sum, c) => sum + Number(c.discount_amount || 0), 0);

    const cashCollection = orderCashCollection + dueCollectionsPaid;
    const discountAmount = orderDiscountAmount + dueCollectionsDiscount;

    const expense = periodExpenses.reduce((sum, e) => sum + Number(e.expense_amount || 0), 0);
    const returnAmount = periodReturns.reduce((sum, r) => sum + Number(r.amount || 0), 0);

    // Net Trading Profit = (Sales Revenue - Returns - Discounts) - Operating Expenses - Office-Borne Delivery Charges
    const netRevenue = income - returnAmount - discountAmount;
    const profit = Math.max(0, netRevenue - expense - officeDeliveryExpense);

    // Separate Vehicle & Transport P&L Computation
    let vehicleRevenue = 0;
    let customerPaidFare = 0;
    let officePaidFare = 0;
    let tripDirectCosts = 0;

    for (const trip of periodVehicleTrips) {
      const fare = Number(trip.delivery_charge || 0);
      vehicleRevenue += fare;
      if (trip.charge_paid_by === "OFFICE") {
        officePaidFare += fare;
      } else {
        customerPaidFare += fare;
      }
      tripDirectCosts +=
        Number(trip.loading_cost || 0) +
        Number(trip.driver_allowance || 0) +
        Number(trip.fuel_cost || 0) +
        Number(trip.toll_other_cost || 0);
    }

    const vehicleGeneralExp = periodVehicleExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const vehicleTotalExpenses = tripDirectCosts + vehicleGeneralExp;
    const vehicleNetProfit = vehicleRevenue - vehicleTotalExpenses;
    const vehicleDue = Number(allVehicleTripsDue._sum.due_amount || 0);

    // Feed Mix (90% Poultry Feed / 10% Fish Feed) & Own Farm Stock Snapshot
    let poultryFeedBags = 0;
    let fishFeedBags = 0;
    for (const fp of feedProducts) {
      const qty = Number(fp.products?.quantity || 0);
      const ft = (fp.feed_type || "").toLowerCase();
      const name = (fp.products?.product_name || "").toLowerCase();
      if (ft.includes("fish") || ft.includes("মাছ") || name.includes("fish") || name.includes("মাছ")) {
        fishFeedBags += qty;
      } else {
        poultryFeedBags += qty;
      }
    }

    let ownLayerBirds = 0;
    let tradingChicks = 0;
    for (const fl of activeFlocks) {
      if (fl.flock_purpose === "CHICK_TRADING") {
        tradingChicks += Number(fl.current_birds_count || 0);
      } else {
        ownLayerBirds += Number(fl.current_birds_count || 0);
      }
    }

    const eggPieces = Number(unifiedEggProduct?.quantity || 0);
    const eggTrays = Math.round((eggPieces / 30) * 100) / 100;
    const eggStockLabel = formatEggsTrayPcs(eggPieces);

    const [custMetaMap, suppMetaMap] = await Promise.all([
      fetchPartyDueMetaMap("CUSTOMER"),
      fetchPartyDueMetaMap("SUPPLIER"),
    ]);

    // Real-time Total Customer Receivable & Supplier Payable Breakdown (Dynamic Always-Accurate Totals)
    let totalCustomerDue = 0;
    let activeCustomerDue = 0;
    let closedCustomerDue = 0;
    let overLimitCustomersCount = 0;
    let overdueCustomersCount = 0;

    for (const c of customersBaseDues) {
      if (isPublicCustomerRecord(c)) continue;
      const due = Number(c.previous_due_amount || 0);
      const meta = custMetaMap.get(Number(c.id));
      totalCustomerDue += due;
      if ((c.customer_status || "ACTIVE") === "CLOSED") {
        closedCustomerDue += due;
      } else {
        activeCustomerDue += due;
      }
      const limit = meta?.creditLimit ?? Number(c.credit_limit || BRAND.DEFAULT_DUE_LIMIT);
      if (due >= limit && due > 0) overLimitCustomersCount += 1;
      const sch = buildPartyDueSummary(due, meta);
      if (sch.isOverdue) overdueCustomersCount += 1;
    }

    let totalSupplierPayable = 0;
    let activeSupplierPayable = 0;
    let closedSupplierPayable = 0;
    let overLimitSuppliersCount = 0;
    let overdueSuppliersCount = 0;

    for (const sup of suppliersBaseDues) {
      const due = Number(sup.purchase_payable_amount || 0);
      const meta = suppMetaMap.get(Number(sup.id));
      totalSupplierPayable += due;
      if ((sup.supplier_status || "ACTIVE") === "CLOSED") {
        closedSupplierPayable += due;
      } else {
        activeSupplierPayable += due;
      }
      const limit = meta?.creditLimit ?? BRAND.DEFAULT_DUE_LIMIT;
      if (due >= limit && due > 0) overLimitSuppliersCount += 1;
      const sch = buildPartyDueSummary(due, meta);
      if (sch.isOverdue) overdueSuppliersCount += 1;
    }

    const totalCashBankBalance = Number(
      financialAccounts.reduce((s, a) => s + Number(a.balance || 0), 0).toFixed(2)
    );

    let publicSalesTotal = 0;
    if (publicRetailProduct) {
      const pubRows = await prisma.order_details.findMany({
        where: {
          product_id: publicRetailProduct.id,
          ...(dateFilter ? { created_at: dateFilter } : {}),
        },
        select: { quantity: true, selling_price: true },
      });
      publicSalesTotal = pubRows.reduce(
        (s, r) => s + (parseFloat(r.quantity || "0") || 0) * (parseFloat(r.selling_price || "0") || 0),
        0
      );
    }

    // Period Receivable / Payable (keep backward compatibility + total cumulative)
    const periodReceivableDue = dateFilter ? orderDueAmount : totalCustomerDue;
    const periodPayableDue = dateFilter
      ? periodPurchases.reduce((s, p) => s + Number(p.due_amount || 0), 0)
      : totalSupplierPayable;
    const receivableDue = totalCustomerDue;
    const payableDue = totalSupplierPayable;

    const serializedRecentOrders = recentOrders.map((o) => ({
      id: Number(o.id),
      order_no: o.order_no,
      customer_name: o.customers?.customer_name || "Walking Customer",
      sub_total: Number(o.sub_total || 0),
      paid_amount: Number(o.paid_amount || 0),
      due_amount: Number(o.due_amount || 0),
      created_at: o.created_at,
    }));

    // 1. Calculate Last 15 Days Trend for Sales & Net Profit
    const trendDays = 15;
    const startTrendDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (trendDays - 1), 0, 0, 0, 0);

    const [trendOrders, trendExpenses, trendReturns] = await Promise.all([
      prisma.orders.findMany({
        where: { created_at: { gte: startTrendDate } },
        select: {
          created_at: true,
          sub_total: true,
          discount_amount: true,
          paid_amount: true,
          office_delivery_charge: true,
        },
      }),
      prisma.expenses.findMany({
        where: { created_at: { gte: startTrendDate } },
        select: { created_at: true, expense_amount: true },
      }),
      prisma.product_returns.findMany({
        where: { created_at: { gte: startTrendDate } },
        select: { created_at: true, amount: true },
      }),
    ]);

    const trendMap: { [dateStr: string]: { date: string; label: string; sales: number; profit: number } } = {};
    for (let i = 0; i < trendDays; i++) {
      const d = new Date(startTrendDate);
      d.setDate(d.getDate() + i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const dateStr = `${y}-${m}-${day}`;
      const monthShort = d.toLocaleDateString("en-US", { month: "short" });
      const label = `${d.getDate()} ${monthShort}`;
      trendMap[dateStr] = {
        date: dateStr,
        label,
        sales: 0,
        profit: 0,
      };
    }

    trendOrders.forEach((o) => {
      const d = new Date(o.created_at);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const dateStr = `${y}-${m}-${day}`;
      if (trendMap[dateStr]) {
        const subTotal = Number(o.sub_total || 0);
        const discount = Number(o.discount_amount || 0);
        const officeDel = Number(o.office_delivery_charge || 0);
        trendMap[dateStr].sales += subTotal;
        trendMap[dateStr].profit += Math.max(0, subTotal - discount - officeDel);
      }
    });

    trendExpenses.forEach((e) => {
      const d = new Date(e.created_at);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const dateStr = `${y}-${m}-${day}`;
      if (trendMap[dateStr]) {
        trendMap[dateStr].profit = Math.max(0, trendMap[dateStr].profit - Number(e.expense_amount || 0));
      }
    });

    trendReturns.forEach((r) => {
      const d = new Date(r.created_at);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const dateStr = `${y}-${m}-${day}`;
      if (trendMap[dateStr]) {
        trendMap[dateStr].profit = Math.max(0, trendMap[dateStr].profit - Number(r.amount || 0));
      }
    });

    const trend = Object.values(trendMap);

    // 2. Financial Distribution (Monthly Collection, Customer Dues, Monthly Expenses)
    const thirtyDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30, 0, 0, 0, 0);
    const [monthlyOrdersAgg, monthlyExpensesAgg] = await Promise.all([
      prisma.orders.findMany({
        where: { created_at: { gte: thirtyDaysAgo } },
        select: { paid_amount: true },
      }),
      prisma.expenses.findMany({
        where: { created_at: { gte: thirtyDaysAgo } },
        select: { expense_amount: true },
      }),
    ]);

    const monthlyCollection = monthlyOrdersAgg.reduce((sum, o) => sum + Number(o.paid_amount || 0), 0);
    const monthlyExpenses = monthlyExpensesAgg.reduce((sum, e) => sum + Number(e.expense_amount || 0), 0);
    const customerDues = receivableDue;
    const totalVolume = monthlyCollection + customerDues + monthlyExpenses;

    const distribution = {
      monthlyCollection: Math.round(monthlyCollection * 100) / 100,
      customerDues: Math.round(customerDues * 100) / 100,
      monthlyExpenses: Math.round(monthlyExpenses * 100) / 100,
      totalVolume: Math.round(totalVolume * 100) / 100,
    };

    return NextResponse.json({
      status: "success",
      data: {
        summary: {
          income,
          cashCollection,
          expense,
          officeDeliveryExpense,
          profit,
          receivableDue: Math.round(receivableDue * 100) / 100,
          payableDue: Math.round(payableDue * 100) / 100,
          periodReceivableDue: Math.round(periodReceivableDue * 100) / 100,
          periodPayableDue: Math.round(periodPayableDue * 100) / 100,
          activeCustomerDue: Math.round(activeCustomerDue * 100) / 100,
          closedCustomerDue: Math.round(closedCustomerDue * 100) / 100,
          overLimitCustomersCount,
          overdueCustomersCount,
          activeSupplierPayable: Math.round(activeSupplierPayable * 100) / 100,
          closedSupplierPayable: Math.round(closedSupplierPayable * 100) / 100,
          overLimitSuppliersCount,
          overdueSuppliersCount,
          totalCashBankBalance,
          publicSalesTotal: Math.round(publicSalesTotal * 100) / 100,
          returnAmount,
          discountAmount,
          totalProducts,
          totalCustomers,
          totalSuppliers,
          totalOrders,
        },
        vehicleSummary: {
          activeVehicles: activeVehiclesCount,
          totalTrips: periodVehicleTrips.length,
          vehicleRevenue: Math.round(vehicleRevenue * 100) / 100,
          customerPaidFare: Math.round(customerPaidFare * 100) / 100,
          officePaidFare: Math.round(officePaidFare * 100) / 100,
          vehicleExpenses: Math.round(vehicleTotalExpenses * 100) / 100,
          vehicleNetProfit: Math.round(vehicleNetProfit * 100) / 100,
          vehicleDue: Math.round(vehicleDue * 100) / 100,
        },
        farmSummary: {
          poultryFeedBags: Math.round(poultryFeedBags * 100) / 100,
          fishFeedBags: Math.round(fishFeedBags * 100) / 100,
          ownLayerBirds,
          tradingChicks,
          eggPieces,
          eggTrays,
          eggStockLabel,
        },
        period,
        recentOrders: serializedRecentOrders,
        trend,
        distribution,
      },
    });
  } catch (error: any) {
    console.error("Dashboard Stats Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to calculate stats" },
      { status: 500 }
    );
  }
}
