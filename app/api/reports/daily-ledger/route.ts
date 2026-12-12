import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const todayStr = new Date().toISOString().split("T")[0];
    const startDateStr = searchParams.get("start_date") || todayStr;
    const endDateStr = searchParams.get("end_date") || startDateStr;

    const startDate = new Date(startDateStr);
    startDate.setHours(0, 0, 0, 0);

    const endDate = new Date(endDateStr);
    endDate.setHours(23, 59, 59, 999);

    // 1. Fetch latest opening balance before or on startDate
    const manualOpening = await prisma.opening_balances.findFirst({
      where: {
        date: {
          lte: endDate,
        },
      },
      orderBy: { date: "desc" },
    });

    const initialOpeningBalance = manualOpening
      ? parseFloat(String(manualOpening.amount || 0))
      : 0;

    // 2. Fetch Sales Cash Collections
    const orderPayments = await prisma.order_payment_details.findMany({
      where: {
        created_at: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        orders: {
          include: {
            customers: {
              select: { customer_name: true },
            },
          },
        },
      },
    });

    const salesInflows = orderPayments.map((op) => {
      const orderNo = op.orders?.order_no || `#ORD-${op.order_id}`;
      const customerName = op.orders?.customers?.customer_name || "Walk-in Customer";
      const amount = parseFloat(String(op.paid_amount || 0));

      return {
        id: `sale-${op.id}`,
        timestamp: op.created_at.toISOString(),
        date_formatted: op.created_at.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        particulars: `নগদ বিক্রি - ইনভয়েস ${orderNo}`,
        party_name: customerName,
        type: "inflow" as const,
        category: "ক্যাশ সেলস (Sales)",
        inflow: amount,
        outflow: 0,
        ref_no: orderNo,
        payment_method: op.payment_method || "Cash",
      };
    });

    // 3. Fetch Customer Due Collections
    const customerDuePayments = await prisma.customer_payment_details.findMany({
      where: {
        created_at: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        customers: {
          select: { customer_name: true },
        },
      },
    });

    const dueInflows = customerDuePayments.map((dp) => {
      const customerName = dp.customers?.customer_name || "Customer";
      const amount = parseFloat(String(dp.paid_amount || dp.previous_due_amount || 0));

      return {
        id: `due-${dp.id}`,
        timestamp: dp.created_at.toISOString(),
        date_formatted: dp.created_at.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        particulars: "কাস্টমার বকেয়া আদায়",
        party_name: customerName,
        type: "inflow" as const,
        category: "বকেয়া কালেকশন (Due Collection)",
        inflow: amount,
        outflow: 0,
        ref_no: `CUST-PAY-${dp.id}`,
        payment_method: dp.payment_method || "Cash",
      };
    });

    // 4. Fetch Operating Expenses
    const rawExpenses = await prisma.expenses.findMany({
      where: {
        created_at: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        expense_types: {
          select: { type_name: true },
        },
        users_expenses_staff_idTousers: {
          select: { name: true, role: true },
        },
      },
    });

    const expenseOutflows = rawExpenses.map((exp) => {
      const typeName = exp.expense_types?.type_name || "General Expense";
      const staffInfo = exp.users_expenses_staff_idTousers?.name
        ? ` (${exp.users_expenses_staff_idTousers.name})`
        : "";
      const amount = parseFloat(String(exp.expense_amount || 0));

      return {
        id: `exp-${exp.id}`,
        timestamp: exp.created_at.toISOString(),
        date_formatted: exp.created_at.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        particulars: `দোকানের খরচ - ${exp.expense_details || typeName}${staffInfo}`,
        party_name: typeName,
        type: "outflow" as const,
        category: "দোকান খরচ (Expense)",
        inflow: 0,
        outflow: amount,
        ref_no: `EXP-${exp.id}`,
        payment_method: "Cash",
      };
    });

    // 5. Fetch Supplier Payments (Due Payments)
    const supplierDuePayments = await prisma.supplier_due_collections.findMany({
      where: {
        created_at: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        suppliers: {
          select: { name: true, company: true },
        },
      },
    });

    const supplierOutflows = supplierDuePayments.map((sp) => {
      const supplierName = sp.suppliers?.name || "Supplier";
      const amount = parseFloat(String(sp.paid_amount || 0));

      return {
        id: `sup-${sp.id}`,
        timestamp: sp.created_at.toISOString(),
        date_formatted: sp.created_at.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        particulars: "সাপ্লায়ার বকেয়া পরিশোধ",
        party_name: supplierName,
        type: "outflow" as const,
        category: "সাপ্লায়ার পরিশোধ (Supplier Due)",
        inflow: 0,
        outflow: amount,
        ref_no: `SUP-PAY-${sp.id}`,
        payment_method: sp.payment_method || "Cash",
      };
    });

    // 5b. Fetch Vehicle Transport Cash Inflows (Standalone non-order trips) & Trip Direct Costs
    const vehicleTrips = await prisma.vehicle_trips.findMany({
      where: {
        trip_date: {
          gte: startDate,
          lte: endDate,
        },
        status: { not: "CANCELLED" },
      },
      include: {
        vehicles: { select: { vehicle_no: true, vehicle_name: true } },
      },
    });

    const vehicleTripInflows = vehicleTrips
      .filter((t) => !t.order_id && t.charge_paid_by !== "OFFICE" && Number(t.collected_amount || 0) > 0)
      .map((t) => ({
        id: `vtrip-in-${t.id}`,
        timestamp: t.trip_date.toISOString(),
        date_formatted: t.trip_date.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        particulars: `গাড়ি ভাড়া আদায় (${t.vehicles?.vehicle_no || ""}) - ${t.destination}`,
        party_name: t.party_name || "Transport Customer",
        type: "inflow" as const,
        category: "গাড়ি ভাড়া (Vehicle Fare)",
        inflow: Number(t.collected_amount || 0),
        outflow: 0,
        ref_no: t.trip_no,
        payment_method: "Cash",
      }));

    const vehicleTripCostOutflows = vehicleTrips
      .map((t) => {
        const directCost =
          Number(t.loading_cost || 0) +
          Number(t.driver_allowance || 0) +
          Number(t.fuel_cost || 0) +
          Number(t.toll_other_cost || 0);
        return { trip: t, directCost };
      })
      .filter(({ directCost }) => directCost > 0)
      .map(({ trip, directCost }) => ({
        id: `vtrip-out-${trip.id}`,
        timestamp: trip.trip_date.toISOString(),
        date_formatted: trip.trip_date.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        particulars: `ট্রিপ খরচ (${trip.vehicles?.vehicle_no || ""}) - লোডিং/ড্রাইভার/জ্বালানি`,
        party_name: trip.destination,
        type: "outflow" as const,
        category: "ট্রিপ ব্যয় (Trip Direct Cost)",
        inflow: 0,
        outflow: directCost,
        ref_no: trip.trip_no,
        payment_method: "Cash",
      }));

    // 5c. Fetch General Vehicle Expenses (Diesel, Repair, Salary, Fitness)
    const rawVehicleExpenses = await prisma.vehicle_expenses.findMany({
      where: {
        date: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        vehicles: { select: { vehicle_no: true, vehicle_name: true } },
        vehicle_staff: { select: { name: true } },
      },
    });

    const vehicleExpenseOutflows = rawVehicleExpenses.map((ve) => ({
      id: `vexp-${ve.id}`,
      timestamp: ve.date.toISOString(),
      date_formatted: ve.date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      particulars: `গাড়ির খরচ (${ve.vehicles?.vehicle_no || ""}) - ${ve.expense_category}${ve.note ? `: ${ve.note}` : ""}`,
      party_name: ve.vehicle_staff?.name || ve.vehicles?.vehicle_name || "Vehicle Expense",
      type: "outflow" as const,
      category: "গাড়ি রক্ষণাবেক্ষণ (Vehicle Exp)",
      inflow: 0,
      outflow: Number(ve.amount || 0),
      ref_no: `VEXP-${ve.id}`,
      payment_method: ve.payment_method || "Cash",
    }));

    // 6. Combine all transactions and sort chronologically
    const allTransactions = [
      ...salesInflows,
      ...dueInflows,
      ...vehicleTripInflows,
      ...expenseOutflows,
      ...supplierOutflows,
      ...vehicleTripCostOutflows,
      ...vehicleExpenseOutflows,
    ].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    let runningBalance = initialOpeningBalance;
    let totalInflow = 0;
    let totalOutflow = 0;

    const ledgerData = allTransactions.map((tx) => {
      totalInflow += tx.inflow;
      totalOutflow += tx.outflow;
      runningBalance += tx.inflow - tx.outflow;

      return {
        ...tx,
        running_balance: runningBalance,
      };
    });

    return NextResponse.json({
      status: "success",
      summary: {
        opening_balance: initialOpeningBalance,
        total_inflow: totalInflow,
        total_outflow: totalOutflow,
        net_balance: runningBalance,
        total_count: ledgerData.length,
        start_date: startDateStr,
        end_date: endDateStr,
      },
      data: ledgerData,
    });
  } catch (error: any) {
    console.error("Daily Ledger API Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "Failed to generate daily ledger" },
      { status: 500 }
    );
  }
}
