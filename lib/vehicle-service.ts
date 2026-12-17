import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { recordFinancialTransaction, getAccountByPaymentMethod } from "@/lib/financial-service";
import { isPublicCustomerRecord } from "@/lib/public-customer-service";

export async function getOrCreateTransportBU(txOrPrisma: any = prisma, userId?: bigint | number) {
  let bu = await txOrPrisma.business_units.findUnique({ where: { code: "TRANSPORT" } });
  if (!bu) {
    bu = await txOrPrisma.business_units.create({
      data: {
        code: "TRANSPORT",
        name: "নিজস্ব গাড়ি ও পরিবহন (Vehicle & Delivery Operations)",
        status: "active",
        user_id: userId ? BigInt(userId) : BigInt(1),
      },
    });
  }
  return bu;
}

export function generateTripNo(): string {
  const d = new Date();
  const dateStr = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `TRP-${dateStr}-${suffix}`;
}

export function generateVehicleExpenseNo(): string {
  const d = new Date();
  const dateStr = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `VEX-${dateStr}-${suffix}`;
}

export interface VehicleDashboardFilters {
  vehicleId?: number | null;
  startDate?: string | null;
  endDate?: string | null;
}

export async function getVehicleDashboardData(filters?: VehicleDashboardFilters) {
  const dateWhere: any = {};
  if (filters?.startDate && filters?.endDate) {
    const s = new Date(filters.startDate);
    s.setHours(0, 0, 0, 0);
    const e = new Date(filters.endDate);
    e.setHours(23, 59, 59, 999);
    dateWhere.gte = s;
    dateWhere.lte = e;
  } else if (filters?.startDate) {
    const s = new Date(filters.startDate);
    s.setHours(0, 0, 0, 0);
    dateWhere.gte = s;
  } else if (filters?.endDate) {
    const e = new Date(filters.endDate);
    e.setHours(23, 59, 59, 999);
    dateWhere.lte = e;
  }

  const hasDateFilter = Object.keys(dateWhere).length > 0;
  const vIdFilter = filters?.vehicleId ? BigInt(filters.vehicleId) : undefined;

  const [vehicles, staff, trips, expenses, customers, suppliers] = await Promise.all([
    prisma.vehicles.findMany({
      include: {
        default_driver: { select: { id: true, name: true, mobile: true } },
      },
      orderBy: { id: "desc" },
    }),
    prisma.vehicle_staff.findMany({
      orderBy: { id: "desc" },
    }),
    prisma.vehicle_trips.findMany({
      where: {
        ...(vIdFilter ? { vehicle_id: vIdFilter } : {}),
        ...(hasDateFilter ? { trip_date: dateWhere } : {}),
      },
      include: {
        vehicles: { select: { id: true, vehicle_no: true, vehicle_name: true, vehicle_type: true } },
        driver: { select: { id: true, name: true, mobile: true } },
        customers: { select: { id: true, customer_name: true, mobile: true } },
        suppliers: { select: { id: true, name: true, company: true, mobile: true } },
        orders: { select: { id: true, order_no: true, delivery_charge: true, office_delivery_charge: true, delivery_charge_payer: true } },
      },
      orderBy: { id: "desc" },
      take: 300,
    }),
    prisma.vehicle_expenses.findMany({
      where: {
        ...(vIdFilter ? { vehicle_id: vIdFilter } : {}),
        ...(hasDateFilter ? { date: dateWhere } : {}),
      },
      include: {
        vehicles: { select: { id: true, vehicle_no: true, vehicle_name: true } },
        vehicle_staff: { select: { id: true, name: true, staff_role: true } },
      },
      orderBy: { id: "desc" },
      take: 300,
    }),
    prisma.customers.findMany({
      select: {
        id: true,
        customer_id: true,
        customer_name: true,
        mobile: true,
        address_details: true,
        customer_status: true,
      },
      orderBy: { id: "desc" },
      take: 200,
    }),
    prisma.suppliers.findMany({
      select: { id: true, name: true, company: true, mobile: true },
      orderBy: { id: "desc" },
      take: 200,
    }),
  ]);

  let totalTripRevenue = 0;
  let customerPaidRevenue = 0;
  let officePaidRevenue = 0;
  let supplierPaidRevenue = 0;
  let totalTripDirectCosts = 0;
  let totalLoadingCosts = 0;
  let totalDriverAllowances = 0;
  let totalTripFuelCosts = 0;
  let totalCollected = 0;
  let totalDue = 0;

  // Per-vehicle P&L accumulator
  const perVehicleMap = new Map<
    number,
    {
      vehicle_id: number;
      vehicle_no: string;
      vehicle_name: string;
      vehicle_type: string;
      capacity_info: string;
      status: string;
      default_driver_name: string;
      trip_count: number;
      total_revenue: number;
      customer_paid_revenue: number;
      office_paid_revenue: number;
      trip_direct_costs: number;
      general_expenses: number;
      total_expenses: number;
      net_profit: number;
    }
  >();

  for (const v of vehicles) {
    perVehicleMap.set(Number(v.id), {
      vehicle_id: Number(v.id),
      vehicle_no: v.vehicle_no,
      vehicle_name: v.vehicle_name,
      vehicle_type: v.vehicle_type,
      capacity_info: v.capacity_info || "",
      status: v.status,
      default_driver_name: v.default_driver?.name || "—",
      trip_count: 0,
      total_revenue: 0,
      customer_paid_revenue: 0,
      office_paid_revenue: 0,
      trip_direct_costs: 0,
      general_expenses: 0,
      total_expenses: 0,
      net_profit: 0,
    });
  }

  // Per-party transport ledger accumulator (separate transport customer/supplier account)
  const partyMap = new Map<
    string,
    {
      party_key: string;
      party_type: string;
      party_id: number | null;
      party_name: string;
      mobile: string;
      trip_count: number;
      total_charge: number;
      customer_charge: number;
      office_charge: number;
      collected_amount: number;
      due_amount: number;
    }
  >();

  const serializedTrips = trips.map((t) => {
    const charge = Number(t.delivery_charge || 0);
    const loadingCost = Number(t.loading_cost || 0);
    const driverAllow = Number(t.driver_allowance || 0);
    const fuelCost = Number(t.fuel_cost || 0);
    const tollCost = Number(t.toll_other_cost || 0);
    const tripDirectCost = loadingCost + driverAllow + fuelCost + tollCost;
    const tripProfit = charge - tripDirectCost;
    const collected = Number(t.collected_amount || 0);
    const due = Number(t.due_amount || 0);

    if (t.status !== "CANCELLED") {
      totalTripRevenue += charge;
      if (t.charge_paid_by === "OFFICE") officePaidRevenue += charge;
      else if (t.charge_paid_by === "SUPPLIER") supplierPaidRevenue += charge;
      else customerPaidRevenue += charge;

      totalTripDirectCosts += tripDirectCost;
      totalLoadingCosts += loadingCost;
      totalDriverAllowances += driverAllow;
      totalTripFuelCosts += fuelCost;
      totalCollected += collected;
      totalDue += due;

      const vEntry = perVehicleMap.get(Number(t.vehicle_id));
      if (vEntry) {
        vEntry.trip_count += 1;
        vEntry.total_revenue += charge;
        if (t.charge_paid_by === "OFFICE") vEntry.office_paid_revenue += charge;
        else vEntry.customer_paid_revenue += charge;
        vEntry.trip_direct_costs += tripDirectCost;
      }

      const resolvedPartyName =
        t.customers?.customer_name ||
        t.suppliers?.name ||
        t.party_name ||
        (t.party_type === "INTERNAL" ? "অভ্যন্তরীণ পরিবহন" : "অন্যান্য পার্টি");
      const resolvedPartyId = t.customer_id
        ? Number(t.customer_id)
        : t.supplier_id
        ? Number(t.supplier_id)
        : null;
      const resolvedMobile = t.customers?.mobile || t.suppliers?.mobile || "";
      const pKey = `${t.party_type}:${resolvedPartyId || resolvedPartyName}`;

      const pEntry = partyMap.get(pKey) || {
        party_key: pKey,
        party_type: t.party_type,
        party_id: resolvedPartyId,
        party_name: resolvedPartyName,
        mobile: resolvedMobile,
        trip_count: 0,
        total_charge: 0,
        customer_charge: 0,
        office_charge: 0,
        collected_amount: 0,
        due_amount: 0,
      };
      pEntry.trip_count += 1;
      pEntry.total_charge += charge;
      if (t.charge_paid_by === "OFFICE") pEntry.office_charge += charge;
      else pEntry.customer_charge += charge;
      pEntry.collected_amount += collected;
      pEntry.due_amount += due;
      partyMap.set(pKey, pEntry);
    }

    return {
      id: Number(t.id),
      trip_no: t.trip_no,
      trip_date: t.trip_date.toISOString().split("T")[0],
      vehicle_id: Number(t.vehicle_id),
      vehicle_no: t.vehicles?.vehicle_no || "—",
      vehicle_name: t.vehicles?.vehicle_name || "—",
      driver_id: t.driver_id ? Number(t.driver_id) : null,
      driver_name: t.driver_name || t.driver?.name || "—",
      driver_mobile: t.driver_mobile || t.driver?.mobile || "",
      loader_id: t.loader_id ? Number(t.loader_id) : null,
      loader_names: t.loader_names || "—",
      cargo_type: t.cargo_type,
      cargo_summary: t.cargo_summary || "",
      destination: t.destination,
      party_type: t.party_type,
      customer_id: t.customer_id ? Number(t.customer_id) : null,
      supplier_id: t.supplier_id ? Number(t.supplier_id) : null,
      party_name:
        t.customers?.customer_name ||
        t.suppliers?.name ||
        t.party_name ||
        "—",
      order_id: t.order_id ? Number(t.order_id) : null,
      order_no: t.orders?.order_no || null,
      delivery_charge: Number(charge.toFixed(2)),
      charge_paid_by: t.charge_paid_by,
      loading_cost: Number(loadingCost.toFixed(2)),
      driver_allowance: Number(driverAllow.toFixed(2)),
      fuel_cost: Number(fuelCost.toFixed(2)),
      toll_other_cost: Number(tollCost.toFixed(2)),
      trip_direct_cost: Number(tripDirectCost.toFixed(2)),
      trip_profit: Number(tripProfit.toFixed(2)),
      collected_amount: Number(collected.toFixed(2)),
      due_amount: Number(due.toFixed(2)),
      status: t.status,
      note: t.note || "",
    };
  });

  let totalGeneralExpenses = 0;
  const serializedExpenses = expenses.map((e) => {
    const amt = Number(e.amount || 0);
    totalGeneralExpenses += amt;

    const vEntry = perVehicleMap.get(Number(e.vehicle_id));
    if (vEntry) {
      vEntry.general_expenses += amt;
    }

    return {
      id: Number(e.id),
      expense_no: e.expense_no,
      vehicle_id: Number(e.vehicle_id),
      vehicle_no: e.vehicles?.vehicle_no || "—",
      vehicle_name: e.vehicles?.vehicle_name || "—",
      staff_id: e.staff_id ? Number(e.staff_id) : null,
      staff_name: e.vehicle_staff?.name || null,
      expense_category: e.expense_category,
      amount: Number(amt.toFixed(2)),
      payment_method: e.payment_method,
      date: e.date.toISOString().split("T")[0],
      note: e.note || "",
    };
  });

  // Finalize per-vehicle P&L
  const perVehiclePnl = Array.from(perVehicleMap.values()).map((v) => {
    const totalExp = v.trip_direct_costs + v.general_expenses;
    return {
      ...v,
      total_revenue: Number(v.total_revenue.toFixed(2)),
      customer_paid_revenue: Number(v.customer_paid_revenue.toFixed(2)),
      office_paid_revenue: Number(v.office_paid_revenue.toFixed(2)),
      trip_direct_costs: Number(v.trip_direct_costs.toFixed(2)),
      general_expenses: Number(v.general_expenses.toFixed(2)),
      total_expenses: Number(totalExp.toFixed(2)),
      net_profit: Number((v.total_revenue - totalExp).toFixed(2)),
    };
  });

  const totalVehicleExpenses = totalTripDirectCosts + totalGeneralExpenses;
  const vehicleNetProfit = totalTripRevenue - totalVehicleExpenses;

  // Dynamic Driver & Loader Individual Bill & Expense Stats
  const staffWithLedgers = staff.map((s) => {
    const staffIdNum = Number(s.id);
    const isDriver = s.staff_role === "DRIVER";
    const nameLower = s.name.trim().toLowerCase();

    const matchedTrips = serializedTrips.filter((t) => {
      if (t.status === "CANCELLED") return false;
      if (isDriver) {
        const driverList = (t.driver_name || "")
          .split(",")
          .map((x) => x.trim().toLowerCase())
          .filter(Boolean);
        return t.driver_id === staffIdNum || driverList.includes(nameLower);
      }
      // Loader / Helper: matches explicit loader_id OR appears in comma-separated loader_names
      const loaderList = (t.loader_names || "")
        .split(",")
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean);
      return t.loader_id === staffIdNum || loaderList.includes(nameLower);
    });

    const matchedExpenses = serializedExpenses.filter((e) => e.staff_id === staffIdNum);

    const tripBillTotal = matchedTrips.reduce(
      (sum, t) => sum + (isDriver ? t.driver_allowance : t.loading_cost),
      0
    );
    const tripFuelAndToll = matchedTrips.reduce(
      (sum, t) => sum + (isDriver ? t.fuel_cost + t.toll_other_cost : 0),
      0
    );
    const tripFareTotal = matchedTrips.reduce((sum, t) => sum + t.delivery_charge, 0);
    const expenseBillTotal = matchedExpenses.reduce((sum, e) => sum + e.amount, 0);
    const grandTotalBill = tripBillTotal + expenseBillTotal;

    return {
      id: staffIdNum,
      name: s.name,
      mobile: s.mobile,
      staff_role: s.staff_role,
      license_no: s.license_no || "",
      address: s.address || "",
      monthly_salary: Number(s.monthly_salary || 0),
      per_trip_rate: Number(s.per_trip_rate || 0),
      status: s.status,
      note: s.note || "",
      trip_count: matchedTrips.length,
      trip_bill_total: Number(tripBillTotal.toFixed(2)),
      trip_fuel_and_toll: Number(tripFuelAndToll.toFixed(2)),
      trip_fare_total: Number(tripFareTotal.toFixed(2)),
      expense_bill_total: Number(expenseBillTotal.toFixed(2)),
      grand_total_bill: Number(grandTotalBill.toFixed(2)),
    };
  });

  return {
    summary: {
      total_vehicles: vehicles.length,
      active_vehicles: vehicles.filter((v) => v.status === "ACTIVE").length,
      total_trips: serializedTrips.filter((t) => t.status !== "CANCELLED").length,
      delivered_trips: serializedTrips.filter((t) => t.status === "DELIVERED").length,
      total_trip_revenue: Number(totalTripRevenue.toFixed(2)),
      customer_paid_revenue: Number(customerPaidRevenue.toFixed(2)),
      office_paid_revenue: Number(officePaidRevenue.toFixed(2)),
      supplier_paid_revenue: Number(supplierPaidRevenue.toFixed(2)),
      total_trip_direct_costs: Number(totalTripDirectCosts.toFixed(2)),
      total_loading_costs: Number(totalLoadingCosts.toFixed(2)),
      total_driver_allowances: Number(totalDriverAllowances.toFixed(2)),
      total_trip_fuel_costs: Number(totalTripFuelCosts.toFixed(2)),
      total_general_expenses: Number(totalGeneralExpenses.toFixed(2)),
      total_vehicle_expenses: Number(totalVehicleExpenses.toFixed(2)),
      vehicle_net_profit: Number(vehicleNetProfit.toFixed(2)),
      total_collected: Number(totalCollected.toFixed(2)),
      total_due: Number(totalDue.toFixed(2)),
    },
    per_vehicle_pnl: perVehiclePnl,
    vehicles: vehicles.map((v) => ({
      id: Number(v.id),
      vehicle_no: v.vehicle_no,
      vehicle_name: v.vehicle_name,
      vehicle_type: v.vehicle_type,
      capacity_info: v.capacity_info || "",
      default_driver_id: v.default_driver_id ? Number(v.default_driver_id) : null,
      default_driver_name: v.default_driver?.name || null,
      status: v.status,
      note: v.note || "",
    })),
    staff: staffWithLedgers,
    trips: serializedTrips,
    expenses: serializedExpenses,
    party_summary: Array.from(partyMap.values()).sort((a, b) => b.total_charge - a.total_charge),
    customers: customers
      .filter((c) => !isPublicCustomerRecord(c))
      .map((c) => ({
        id: Number(c.id),
        name: c.customer_name,
        mobile: c.mobile,
        address: c.address_details || "",
      })),
    suppliers: suppliers.map((s) => ({
      id: Number(s.id),
      name: s.name,
      company: s.company,
      mobile: s.mobile,
    })),
  };
}

/**
 * Helper to create a vehicle trip inside an existing Prisma transaction (e.g., from Sales Portal Order Checkout!)
 */
export async function createVehicleTripInTx(
  tx: Prisma.TransactionClient,
  params: {
    vehicleId: bigint | number;
    driverId?: bigint | number | null;
    driverName?: string | null;
    driverMobile?: string | null;
    loaderId?: bigint | number | null;
    loaderNames?: string | null;
    cargoType?: string;
    cargoSummary?: string | null;
    destination: string;
    partyType?: "CUSTOMER" | "SUPPLIER" | "INTERNAL" | "EXTERNAL";
    customerId?: bigint | number | null;
    supplierId?: bigint | number | null;
    partyName?: string | null;
    orderId?: bigint | number | null;
    deliveryCharge: number;
    chargePaidBy: "CUSTOMER" | "OFFICE" | "SUPPLIER";
    loadingCost?: number;
    driverAllowance?: number;
    fuelCost?: number;
    tollOtherCost?: number;
    collectedAmount?: number;
    paymentMethod?: string;
    tripDate?: Date;
    status?: string;
    note?: string | null;
    userId: bigint | number;
    recordFinancials?: boolean;
  }
) {
  const vehicle = await tx.vehicles.findUnique({
    where: { id: BigInt(params.vehicleId) },
    include: { default_driver: true },
  });
  if (!vehicle) {
    throw new Error("নির্বাচিত গাড়ি পাওয়া যায়নি");
  }

  let driverId: bigint | null = params.driverId ? BigInt(params.driverId) : vehicle.default_driver_id;
  let driverName = params.driverName?.trim() || "";
  let driverMobile = params.driverMobile?.trim() || "";
  if (driverId) {
    const drv = await tx.vehicle_staff.findUnique({ where: { id: driverId } });
    if (drv) {
      if (!driverName) driverName = drv.name;
      if (!driverMobile) driverMobile = drv.mobile || "";
    }
  } else if (vehicle.default_driver) {
    if (!driverName) driverName = vehicle.default_driver.name;
    if (!driverMobile) driverMobile = vehicle.default_driver.mobile || "";
  }

  let loaderId: bigint | null = params.loaderId ? BigInt(params.loaderId) : null;
  let loaderNames = params.loaderNames?.trim() || "";
  if (loaderId && !loaderNames) {
    const ldr = await tx.vehicle_staff.findUnique({ where: { id: loaderId } });
    if (ldr) loaderNames = ldr.name;
  } else if (!loaderId && loaderNames) {
    const firstLoaderName = loaderNames.split(",")[0]?.trim();
    if (firstLoaderName) {
      const matchedLoader = await tx.vehicle_staff.findFirst({
        where: { name: firstLoaderName, staff_role: { in: ["LOADER", "HELPER"] } },
      });
      if (matchedLoader) loaderId = matchedLoader.id;
    }
  }

  const tripNo = generateTripNo();
  const tDate = params.tripDate || new Date();
  const charge = Math.max(0, Number(params.deliveryCharge || 0));
  const loadingCost = Math.max(0, Number(params.loadingCost || 0));
  const driverAllow = Math.max(0, Number(params.driverAllowance || 0));
  const fuelCost = Math.max(0, Number(params.fuelCost || 0));
  const tollCost = Math.max(0, Number(params.tollOtherCost || 0));

  // If paid by OFFICE, vehicle collects full internal charge from office (0 customer due on trip)
  const collected =
    params.chargePaidBy === "OFFICE"
      ? charge
      : Math.min(charge, Math.max(0, Number(params.collectedAmount ?? 0)));
  const due = params.chargePaidBy === "OFFICE" ? 0 : Math.max(0, Number((charge - collected).toFixed(2)));

  const trip = await tx.vehicle_trips.create({
    data: {
      trip_no: tripNo,
      trip_date: tDate,
      vehicle_id: BigInt(params.vehicleId),
      driver_id: driverId,
      driver_name: driverName || null,
      driver_mobile: driverMobile || null,
      loader_id: loaderId,
      loader_names: loaderNames || null,
      cargo_type: params.cargoType || "FEED",
      cargo_summary: params.cargoSummary?.trim() || null,
      destination: params.destination.trim() || "নির্ধারিত গন্তব্য",
      party_type: params.partyType || "CUSTOMER",
      customer_id: params.customerId ? BigInt(params.customerId) : null,
      supplier_id: params.supplierId ? BigInt(params.supplierId) : null,
      party_name: params.partyName?.trim() || null,
      order_id: params.orderId ? BigInt(params.orderId) : null,
      delivery_charge: new Prisma.Decimal(charge.toFixed(2)),
      charge_paid_by: params.chargePaidBy || "CUSTOMER",
      loading_cost: new Prisma.Decimal(loadingCost.toFixed(2)),
      driver_allowance: new Prisma.Decimal(driverAllow.toFixed(2)),
      fuel_cost: new Prisma.Decimal(fuelCost.toFixed(2)),
      toll_other_cost: new Prisma.Decimal(tollCost.toFixed(2)),
      collected_amount: new Prisma.Decimal(collected.toFixed(2)),
      due_amount: new Prisma.Decimal(due.toFixed(2)),
      status: params.status || "DELIVERED",
      note: params.note?.trim() || null,
      user_id: BigInt(params.userId),
    },
  });

  if (params.recordFinancials !== false) {
    const transportBu = await getOrCreateTransportBU(tx, params.userId);
    const finAcc = await getAccountByPaymentMethod(params.paymentMethod || "Cash", tx);

    // Record standalone transport fare collection if NOT already part of an Order payment
    if (!params.orderId && params.chargePaidBy !== "OFFICE" && collected > 0 && finAcc) {
      await recordFinancialTransaction(
        {
          accountId: finAcc.id,
          businessUnitId: transportBu.id,
          transactionType: "INFLOW",
          amount: collected,
          referenceType: "TRANSPORT_FARE",
          referenceId: trip.id,
          referenceNo: tripNo,
          date: tDate,
          note: `গাড়ি ভাড়া আদায় (${vehicle.vehicle_no} • ${params.destination})`,
          userId: params.userId,
        },
        tx
      );
    }

    // Record direct trip cash expenses (loading + driver allowance + fuel + toll) as OUTFLOW
    const directOutflow = loadingCost + driverAllow + fuelCost + tollCost;
    if (directOutflow > 0 && finAcc) {
      const tripExpenseAcc = params.orderId
        ? (await getAccountByPaymentMethod("Cash", tx)) || finAcc
        : finAcc;
      await recordFinancialTransaction(
        {
          accountId: tripExpenseAcc.id,
          businessUnitId: transportBu.id,
          transactionType: "OUTFLOW",
          amount: directOutflow,
          referenceType: "TRANSPORT_TRIP_EXPENSE",
          referenceId: trip.id,
          referenceNo: tripNo,
          date: tDate,
          note: `ট্রিপ খরচ (${vehicle.vehicle_no} • লোডিং: ৳${loadingCost}, ড্রাইভার: ৳${driverAllow}, তেল: ৳${fuelCost}, টোল: ৳${tollCost})`,
          userId: params.userId,
          allowOverdraft: true,
        },
        tx
      );
    }
  }

  return trip;
}
