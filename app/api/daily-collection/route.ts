import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/auth";
import { recordActivity } from "@/lib/audit-service";

export const dynamic = "force-dynamic";

const BANGLA_DAYS = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];

function toLocalDateStr(d: Date | string | null | undefined): string {
  if (!d) return "";
  if (typeof d === "string") {
    const trimmed = d.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
    }
    return "";
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getWeekdayBn(dateStr: string): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3) return "";
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return BANGLA_DAYS[dt.getDay()] || "";
}

function parseCategoryFromTrx(raw: string | null | undefined): { category: string; cleanNote: string } {
  const str = String(raw || "").trim();
  const match = str.match(/^\[CAT:([^\]]+)\]\s*(.*)$/);
  if (match) {
    return { category: match[1].trim(), cleanNote: (match[2] || "").trim() };
  }
  return { category: "খাদ্য", cleanNote: str };
}

function detectOrderCategory(orderDetails: Array<{ products: { product_name: string | null; surface_finish: string | null; categories?: { category_name: string | null } | null } | null }>): string {
  const cats = new Set<string>();
  for (const d of orderDetails) {
    const sf = String(d.products?.surface_finish || "");
    const text = `${d.products?.product_name || ""} ${d.products?.categories?.category_name || ""}`.toLowerCase();
    if (sf === "EGG_UNIFIED" || text.includes("ডিম") || text.includes("egg")) cats.add("ডিম");
    else if (text.includes("বাচ্চা") || text.includes("chick")) cats.add("বাচ্চা");
    else if (sf.startsWith("FLOCK:") || text.includes("মুরগি") || text.includes("লেয়ার") || text.includes("ব্রয়লার")) cats.add("মুরগি");
    else if (text.includes("ট্রে") || text.includes("tray")) cats.add("ট্রে");
    else if (text.includes("ঔষধ") || text.includes("ভ্যাকসিন") || text.includes("ভিটামিন") || text.includes("medicine") || text.includes("vet")) cats.add("ঔষধ");
    else if (text.includes("ভুট্টা") || text.includes("corn")) cats.add("ভুট্টা");
    else cats.add("খাদ্য");
  }
  const arr = Array.from(cats);
  return arr.length > 0 ? arr.slice(0, 2).join(" / ") : "খাদ্য";
}

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const { searchParams } = new URL(req.url);
    const now = new Date();
    const todayStr = toLocalDateStr(now);
    const dateStr = searchParams.get("date") || todayStr;

    const [y, m, d] = dateStr.split("-").map(Number);
    const startDate = new Date(y, m - 1, d, 0, 0, 0, 0);
    const endDate = new Date(y, m - 1, d, 23, 59, 59, 999);
    const weekdayBn = getWeekdayBn(dateStr);

    // 90-day lookback window for Previous Days History tab
    const historyStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 90, 0, 0, 0, 0);

    const [
      orders,
      customerPayments,
      expenses,
      vehicleExpenses,
      vehicleTrips,
      customers,
      expenseTypes,
      recentOrders,
      recentPayments,
      recentExpenses,
      recentVehicleExpenses,
    ] = await Promise.all([
      prisma.orders.findMany({
        where: {
          OR: [
            { invoice_date: { gte: startDate, lte: endDate } },
            { invoice_date: null, created_at: { gte: startDate, lte: endDate } },
          ],
        },
        include: {
          customers: { select: { id: true, customer_name: true, previous_due_amount: true } },
          order_details: {
            include: {
              products: {
                select: {
                  id: true,
                  product_name: true,
                  surface_finish: true,
                  categories: { select: { category_name: true } },
                },
              },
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
          customers: { select: { id: true, customer_name: true, previous_due_amount: true } },
        },
        orderBy: { id: "asc" },
      }),
      prisma.expenses.findMany({
        where: {
          OR: [{ date: dateStr }, { created_at: { gte: startDate, lte: endDate } }],
        },
        include: {
          expense_types: { select: { id: true, type_name: true } },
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
        select: {
          id: true,
          customer_name: true,
          mobile: true,
          previous_due_amount: true,
          customer_status: true,
        },
        orderBy: { id: "desc" },
        take: 300,
      }),
      prisma.expense_types.findMany({
        where: { status: "active" },
        select: { id: true, type_name: true },
        orderBy: { id: "asc" },
      }),
      // History aggregation queries (last 90 days)
      prisma.orders.findMany({
        where: { created_at: { gte: historyStart } },
        select: { invoice_date: true, created_at: true, paid_amount: true },
      }),
      prisma.customer_payment_details.findMany({
        where: { created_at: { gte: historyStart } },
        select: { due_collection_date: true, created_at: true, paid_amount: true },
      }),
      prisma.expenses.findMany({
        where: { created_at: { gte: historyStart } },
        select: { date: true, created_at: true, expense_amount: true },
      }),
      prisma.vehicle_expenses.findMany({
        where: { date: { gte: historyStart } },
        select: { date: true, amount: true },
      }),
    ]);

    // Unified Daily Collection Entries: Category | Name | Collection Amount | Expense Amount
    interface DailyEntry {
      id: string;
      raw_id: number;
      entry_type: "DUE_COLLECTION" | "CASH_SALE" | "VEHICLE_FARE" | "GENERAL_EXPENSE" | "VEHICLE_EXPENSE" | "TRIP_EXPENSE";
      editable: boolean;
      deletable: boolean;
      category: string;
      name: string;
      note: string;
      payment_method: string;
      amount: number;
      expense_amount: number;
      previous_due: number | null;
      remaining_due: number | null;
      customer_id: number | null;
      expense_type_id: number | null;
      ref_no: string;
    }

    const entries: DailyEntry[] = [];
    let totalEggSaleAmount = 0;
    let totalEggCash = 0;

    // 1. Customer Due Collections (Editable & Deletable!)
    for (const cp of customerPayments) {
      const amt = parseFloat(cp.paid_amount || "0") || 0;
      if (amt <= 0) continue;
      const { category, cleanNote } = parseCategoryFromTrx(cp.transaction_id);
      const prevDue = parseFloat(cp.previous_due_amount || "0") || 0;
      const remDue = parseFloat(cp.due_amount || "0") || 0;
      entries.push({
        id: `due-${cp.id}`,
        raw_id: Number(cp.id),
        entry_type: "DUE_COLLECTION",
        editable: true,
        deletable: true,
        category,
        name: cp.customers?.customer_name || "কাস্টমার",
        note: cleanNote,
        payment_method: cp.payment_method || "Cash",
        amount: Number(amt.toFixed(2)),
        expense_amount: 0,
        previous_due: Number(prevDue.toFixed(2)),
        remaining_due: Number(remDue.toFixed(2)),
        customer_id: Number(cp.customer_id),
        expense_type_id: null,
        ref_no: `COL-${cp.id}`,
      });
    }

    // 2. Same-day Sales (Orders with paid_amount > 0 or Egg Sales)
    for (const o of orders) {
      const custName = o.customers?.customer_name || "নগদ কাস্টমার";
      const paid = Number(o.paid_amount || 0);
      const due = Number(o.due_amount || 0);
      const prevDue = Number(o.previous_due_amount || 0);
      const payMethod = o.order_payment_details?.[0]?.payment_method || "Cash";
      const category = detectOrderCategory(o.order_details);

      for (const od of o.order_details) {
        if (
          od.products?.surface_finish === "EGG_UNIFIED" ||
          (od.products?.product_name || "").includes("ডিম")
        ) {
          const lineAmt = (parseFloat(od.quantity || "0") || 0) * (parseFloat(od.selling_price || "0") || 0);
          totalEggSaleAmount += lineAmt;
        }
      }
      if (category.includes("ডিম")) {
        totalEggCash += paid;
      }

      if (paid > 0) {
        entries.push({
          id: `sale-${o.id}`,
          raw_id: Number(o.id),
          entry_type: "CASH_SALE",
          editable: false,
          deletable: false,
          category,
          name: custName,
          note: `মেমো #${o.order_no || o.id}`,
          payment_method: payMethod,
          amount: Number(paid.toFixed(2)),
          expense_amount: 0,
          previous_due: prevDue > 0 ? Number(prevDue.toFixed(2)) : null,
          remaining_due: due > 0 ? Number(due.toFixed(2)) : 0,
          customer_id: o.customer_id ? Number(o.customer_id) : null,
          expense_type_id: null,
          ref_no: o.order_no || `#${o.id}`,
        });
      }
    }

    // 3. Standalone Vehicle Trip Fares & Direct Trip Costs
    for (const tr of vehicleTrips) {
      if (!tr.order_id && tr.charge_paid_by !== "OFFICE" && Number(tr.collected_amount || 0) > 0) {
        entries.push({
          id: `trip-fare-${tr.id}`,
          raw_id: Number(tr.id),
          entry_type: "VEHICLE_FARE",
          editable: false,
          deletable: false,
          category: "গাড়ি ভাড়া",
          name: tr.customers?.customer_name || tr.party_name || tr.destination,
          note: `${tr.vehicles?.vehicle_no || ""} • ${tr.trip_no}`,
          payment_method: "Cash",
          amount: Number(Number(tr.collected_amount).toFixed(2)),
          expense_amount: 0,
          previous_due: null,
          remaining_due: null,
          customer_id: tr.customer_id ? Number(tr.customer_id) : null,
          expense_type_id: null,
          ref_no: tr.trip_no,
        });
      }

      const tripCost =
        Number(tr.loading_cost || 0) +
        Number(tr.driver_allowance || 0) +
        Number(tr.fuel_cost || 0) +
        Number(tr.toll_other_cost || 0);
      if (tripCost > 0) {
        entries.push({
          id: `trip-exp-${tr.id}`,
          raw_id: Number(tr.id),
          entry_type: "TRIP_EXPENSE",
          editable: false,
          deletable: false,
          category: "গাড়ি / লোডিং",
          name: `ট্রিপ খরচ (${tr.vehicles?.vehicle_no || ""})`,
          note: `লোডার: ${tr.loader_names || "—"} • ${tr.destination}`,
          payment_method: "Cash",
          amount: 0,
          expense_amount: Number(tripCost.toFixed(2)),
          previous_due: null,
          remaining_due: null,
          customer_id: null,
          expense_type_id: null,
          ref_no: tr.trip_no,
        });
      }
    }

    // 4. General Daily Expenses (Editable & Deletable!)
    for (const ex of expenses) {
      const amt = Number(ex.expense_amount || 0);
      if (amt <= 0) continue;
      entries.push({
        id: `exp-${ex.id}`,
        raw_id: Number(ex.id),
        entry_type: "GENERAL_EXPENSE",
        editable: true,
        deletable: true,
        category: ex.expense_types?.type_name || "দৈনিক খরচ",
        name: ex.expense_details?.trim() || ex.expense_types?.type_name || "খরচ",
        note: "",
        payment_method: "Cash",
        amount: 0,
        expense_amount: Number(amt.toFixed(2)),
        previous_due: null,
        remaining_due: null,
        customer_id: null,
        expense_type_id: Number(ex.expense_type_id),
        ref_no: `EXP-${ex.id}`,
      });
    }

    // 5. Vehicle Expenses (Deletable!)
    for (const vx of vehicleExpenses) {
      const amt = Number(vx.amount || 0);
      if (amt <= 0) continue;
      entries.push({
        id: `vexp-${vx.id}`,
        raw_id: Number(vx.id),
        entry_type: "VEHICLE_EXPENSE",
        editable: false,
        deletable: true,
        category: "গাড়ি খরচ",
        name: `${vx.vehicles?.vehicle_no || "গাড়ি"}${vx.vehicle_staff?.name ? ` (${vx.vehicle_staff.name})` : ""}`,
        note: vx.note || vx.expense_category || "",
        payment_method: vx.payment_method || "Cash",
        amount: 0,
        expense_amount: Number(amt.toFixed(2)),
        previous_due: null,
        remaining_due: null,
        customer_id: null,
        expense_type_id: null,
        ref_no: vx.expense_no,
      });
    }

    const totalCollections = entries.reduce((s, e) => s + e.amount, 0);
    const totalExpenses = entries.reduce((s, e) => s + e.expense_amount, 0);
    const netCashInHand = totalCollections - totalExpenses;

    // Build Previous Days History Map (grouped by YYYY-MM-DD)
    const historyMap = new Map<
      string,
      { date: string; weekday_bn: string; total_collection: number; total_expense: number; entry_count: number }
    >();

    const touchHistory = (dtStr: string) => {
      if (!dtStr) return null;
      let rec = historyMap.get(dtStr);
      if (!rec) {
        rec = {
          date: dtStr,
          weekday_bn: getWeekdayBn(dtStr),
          total_collection: 0,
          total_expense: 0,
          entry_count: 0,
        };
        historyMap.set(dtStr, rec);
      }
      return rec;
    };

    for (const ro of recentOrders) {
      const paid = Number(ro.paid_amount || 0);
      if (paid <= 0) continue;
      const rec = touchHistory(toLocalDateStr(ro.invoice_date || ro.created_at));
      if (rec) {
        rec.total_collection += paid;
        rec.entry_count += 1;
      }
    }
    for (const rp of recentPayments) {
      const paid = parseFloat(rp.paid_amount || "0") || 0;
      if (paid <= 0) continue;
      const rec = touchHistory(toLocalDateStr(rp.due_collection_date || rp.created_at));
      if (rec) {
        rec.total_collection += paid;
        rec.entry_count += 1;
      }
    }
    for (const re of recentExpenses) {
      const amt = Number(re.expense_amount || 0);
      if (amt <= 0) continue;
      const rec = touchHistory(toLocalDateStr(re.date || re.created_at));
      if (rec) {
        rec.total_expense += amt;
        rec.entry_count += 1;
      }
    }
    for (const rve of recentVehicleExpenses) {
      const amt = Number(rve.amount || 0);
      if (amt <= 0) continue;
      const rec = touchHistory(toLocalDateStr(rve.date));
      if (rec) {
        rec.total_expense += amt;
        rec.entry_count += 1;
      }
    }

    const historyDates = Array.from(historyMap.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 60)
      .map((h) => ({
        ...h,
        total_collection: Number(h.total_collection.toFixed(2)),
        total_expense: Number(h.total_expense.toFixed(2)),
        net_cash: Number((h.total_collection - h.total_expense).toFixed(2)),
      }));

    return NextResponse.json({
      status: "success",
      data: {
        date: dateStr,
        weekday_bn: weekdayBn,
        entries,
        history_dates: historyDates,
        summary: {
          total_egg_sale_amount: Number(totalEggSaleAmount.toFixed(2)),
          total_egg_cash: Number(totalEggCash.toFixed(2)),
          total_collections: Number(totalCollections.toFixed(2)),
          total_cash_in: Number(totalCollections.toFixed(2)),
          total_expenses: Number(totalExpenses.toFixed(2)),
          net_cash_in_hand: Number(netCashInHand.toFixed(2)),
        },
        customers: customers.map((c) => ({
          id: Number(c.id),
          name: c.customer_name,
          mobile: c.mobile,
          due: parseFloat(c.previous_due_amount || "0") || 0,
          customer_status: c.customer_status || "ACTIVE",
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

// PUT: Edit an existing Collection (DUE_COLLECTION) or General Expense (GENERAL_EXPENSE)
export async function PUT(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;
    const userId = Number(authResult.user.id);

    const body = await req.json();
    const { entry_type, raw_id } = body;
    if (!entry_type || !raw_id) {
      return NextResponse.json({ status: "fail", message: "এন্ট্রি আইডি ও ধরন আবশ্যক" }, { status: 400 });
    }

    if (entry_type === "DUE_COLLECTION") {
      const paymentId = BigInt(raw_id);
      const newPaid = Math.max(0, Number(body.amount || 0));
      const newCategory = String(body.category || "খাদ্য").trim();
      const newMethod = String(body.payment_method || "Cash").trim();
      const newNote = String(body.note || "").trim();

      if (newPaid <= 0) {
        return NextResponse.json({ status: "fail", message: "সঠিক জমার পরিমাণ দিন" }, { status: 400 });
      }

      await prisma.$transaction(async (tx) => {
        const existing = await tx.customer_payment_details.findUnique({ where: { id: paymentId } });
        if (!existing) throw new Error("কালেকশন রেকর্ড পাওয়া যায়নি");

        const oldPaid = parseFloat(existing.paid_amount || "0") || 0;
        const prevDueAtPayment = parseFloat(existing.previous_due_amount || "0") || 0;
        const delta = Number((newPaid - oldPaid).toFixed(2));

        const cust = await tx.customers.findUnique({ where: { id: existing.customer_id } });
        if (cust) {
          const curCustDue = parseFloat(cust.previous_due_amount || "0") || 0;
          const updatedCustDue = Number(Math.max(0, curCustDue - delta).toFixed(2));
          await tx.customers.update({
            where: { id: cust.id },
            data: { previous_due_amount: String(updatedCustDue) },
          });
        }

        const updatedDueAfter = Number(Math.max(0, prevDueAtPayment - newPaid).toFixed(2));
        const storedTrx = `[CAT:${newCategory}]${newNote ? ` ${newNote}` : ""}`.slice(0, 250);

        await tx.customer_payment_details.update({
          where: { id: paymentId },
          data: {
            paid_amount: String(newPaid),
            due_amount: String(updatedDueAfter),
            payment_method: newMethod,
            transaction_id: storedTrx,
            payment_status: updatedDueAfter <= 0 ? "Paid" : "Partial",
          },
        });

        // Sync party_ledger_entries
        await tx.party_ledger_entries.updateMany({
          where: { reference_type: "DUE_COLLECTION", reference_id: paymentId },
          data: {
            credit: new Prisma.Decimal(newPaid.toFixed(2)),
            balance: new Prisma.Decimal(updatedDueAfter.toFixed(2)),
            note: `[CAT:${newCategory}] | বকেয়া আদায় (${newMethod})${newNote ? ` | ${newNote}` : ""}`,
          },
        });

        // Sync financial_transactions & account balance
        if (Math.abs(delta) > 0.001) {
          const finTx = await tx.financial_transactions.findFirst({
            where: { reference_type: "DUE_COLLECTION", reference_id: paymentId },
          });
          if (finTx) {
            const acc = await tx.financial_accounts.findUnique({ where: { id: finTx.account_id } });
            if (acc) {
              const nextBal = Number((Number(acc.balance || 0) + delta).toFixed(2));
              await tx.financial_accounts.update({
                where: { id: acc.id },
                data: { balance: new Prisma.Decimal(nextBal.toFixed(2)) },
              });
              await tx.financial_transactions.update({
                where: { id: finTx.id },
                data: {
                  amount: new Prisma.Decimal(newPaid.toFixed(2)),
                  balance_after: new Prisma.Decimal(nextBal.toFixed(2)),
                },
              });
            }
          }
        }
      });

      await recordActivity({
        req,
        userId,
        action: "UPDATE",
        module: "Daily Collection",
        entityId: String(raw_id),
        description: `Updated daily collection #${raw_id} to ৳${newPaid} (${newCategory})`,
      });

      return NextResponse.json({ status: "success", message: "কালেকশন তথ্য সফলভাবে আপডেট হয়েছে!" });
    }

    if (entry_type === "GENERAL_EXPENSE") {
      const expId = BigInt(raw_id);
      const newAmount = Math.max(0, Number(body.expense_amount || 0));
      const newDetails = String(body.expense_details || "").trim();
      const newTypeId = body.expense_type_id ? BigInt(body.expense_type_id) : undefined;

      if (newAmount <= 0 || !newDetails) {
        return NextResponse.json({ status: "fail", message: "খরচের বিবরণ ও সঠিক টাকা দিন" }, { status: 400 });
      }

      await prisma.$transaction(async (tx) => {
        const existing = await tx.expenses.findUnique({ where: { id: expId } });
        if (!existing) throw new Error("খরচের রেকর্ড পাওয়া যায়নি");

        const oldAmount = Number(existing.expense_amount || 0);
        const delta = Number((newAmount - oldAmount).toFixed(2));

        await tx.expenses.update({
          where: { id: expId },
          data: {
            expense_amount: new Prisma.Decimal(newAmount.toFixed(2)),
            expense_details: newDetails,
            ...(newTypeId ? { expense_type_id: newTypeId } : {}),
          },
        });

        if (Math.abs(delta) > 0.001) {
          const finTx = await tx.financial_transactions.findFirst({
            where: { reference_type: "EXPENSE", reference_id: expId },
          });
          if (finTx) {
            const acc = await tx.financial_accounts.findUnique({ where: { id: finTx.account_id } });
            if (acc) {
              const nextBal = Number((Number(acc.balance || 0) - delta).toFixed(2));
              await tx.financial_accounts.update({
                where: { id: acc.id },
                data: { balance: new Prisma.Decimal(nextBal.toFixed(2)) },
              });
              await tx.financial_transactions.update({
                where: { id: finTx.id },
                data: {
                  amount: new Prisma.Decimal(newAmount.toFixed(2)),
                  balance_after: new Prisma.Decimal(nextBal.toFixed(2)),
                },
              });
            }
          }
        }
      });

      await recordActivity({
        req,
        userId,
        action: "UPDATE",
        module: "Daily Collection",
        entityId: String(raw_id),
        description: `Updated daily expense #${raw_id} to ৳${newAmount}`,
      });

      return NextResponse.json({ status: "success", message: "খরচের তথ্য সফলভাবে আপডেট হয়েছে!" });
    }

    return NextResponse.json({ status: "fail", message: "এই এন্ট্রিটি সম্পাদনাযোগ্য নয়" }, { status: 400 });
  } catch (error: any) {
    console.error("Daily Collection PUT Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "আপডেট ব্যর্থ হয়েছে" },
      { status: 500 }
    );
  }
}

// DELETE: Delete a Collection, General Expense, or Vehicle Expense with full accounting reversal
export async function DELETE(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;
    const userId = Number(authResult.user.id);

    const { searchParams } = new URL(req.url);
    const entryType = searchParams.get("entry_type");
    const rawId = searchParams.get("raw_id");

    if (!entryType || !rawId) {
      return NextResponse.json({ status: "fail", message: "আইডি ও ধরন আবশ্যক" }, { status: 400 });
    }

    if (entryType === "DUE_COLLECTION") {
      const paymentId = BigInt(rawId);
      await prisma.$transaction(async (tx) => {
        const existing = await tx.customer_payment_details.findUnique({ where: { id: paymentId } });
        if (!existing) throw new Error("কালেকশন রেকর্ড পাওয়া যায়নি");

        const oldPaid = parseFloat(existing.paid_amount || "0") || 0;
        const oldDisc = parseFloat(existing.discount_amount || "0") || 0;
        const restoreAmt = Number((oldPaid + oldDisc).toFixed(2));

        // 1. Restore customer's due balance
        const cust = await tx.customers.findUnique({ where: { id: existing.customer_id } });
        if (cust) {
          const curDue = parseFloat(cust.previous_due_amount || "0") || 0;
          await tx.customers.update({
            where: { id: cust.id },
            data: { previous_due_amount: String(Number((curDue + restoreAmt).toFixed(2))) },
          });
        }

        // 2. Delete party ledger entry
        await tx.party_ledger_entries.deleteMany({
          where: { reference_type: "DUE_COLLECTION", reference_id: paymentId },
        });

        // 3. Reverse financial transaction & account balance
        const finTxs = await tx.financial_transactions.findMany({
          where: { reference_type: "DUE_COLLECTION", reference_id: paymentId },
        });
        for (const ft of finTxs) {
          const acc = await tx.financial_accounts.findUnique({ where: { id: ft.account_id } });
          if (acc) {
            const nextBal = Number((Number(acc.balance || 0) - Number(ft.amount || 0)).toFixed(2));
            await tx.financial_accounts.update({
              where: { id: acc.id },
              data: { balance: new Prisma.Decimal(nextBal.toFixed(2)) },
            });
          }
          await tx.financial_transactions.delete({ where: { id: ft.id } });
        }

        // 4. Delete payment record
        await tx.customer_payment_details.delete({ where: { id: paymentId } });
      });

      await recordActivity({
        req,
        userId,
        action: "DELETE",
        module: "Daily Collection",
        entityId: String(rawId),
        description: `Deleted daily collection #${rawId} and restored customer due`,
      });

      return NextResponse.json({ status: "success", message: "কালেকশন মুছে ফেলা হয়েছে এবং কাস্টমার বকেয়া সমন্বয় করা হয়েছে!" });
    }

    if (entryType === "GENERAL_EXPENSE") {
      const expId = BigInt(rawId);
      await prisma.$transaction(async (tx) => {
        const existing = await tx.expenses.findUnique({ where: { id: expId } });
        if (!existing) throw new Error("খরচের রেকর্ড পাওয়া যায়নি");

        const finTxs = await tx.financial_transactions.findMany({
          where: { reference_type: "EXPENSE", reference_id: expId },
        });
        for (const ft of finTxs) {
          const acc = await tx.financial_accounts.findUnique({ where: { id: ft.account_id } });
          if (acc) {
            const nextBal = Number((Number(acc.balance || 0) + Number(ft.amount || 0)).toFixed(2));
            await tx.financial_accounts.update({
              where: { id: acc.id },
              data: { balance: new Prisma.Decimal(nextBal.toFixed(2)) },
            });
          }
          await tx.financial_transactions.delete({ where: { id: ft.id } });
        }

        await tx.expenses.delete({ where: { id: expId } });
      });

      await recordActivity({
        req,
        userId,
        action: "DELETE",
        module: "Daily Collection",
        entityId: String(rawId),
        description: `Deleted daily expense #${rawId}`,
      });

      return NextResponse.json({ status: "success", message: "খরচটি সফলভাবে মুছে ফেলা হয়েছে!" });
    }

    if (entryType === "VEHICLE_EXPENSE") {
      const vexpId = BigInt(rawId);
      await prisma.$transaction(async (tx) => {
        const existing = await tx.vehicle_expenses.findUnique({ where: { id: vexpId } });
        if (!existing) throw new Error("গাড়ির খরচ পাওয়া যায়নি");

        const finTxs = await tx.financial_transactions.findMany({
          where: { reference_type: "VEHICLE_EXPENSE", reference_id: vexpId },
        });
        for (const ft of finTxs) {
          const acc = await tx.financial_accounts.findUnique({ where: { id: ft.account_id } });
          if (acc) {
            const nextBal = Number((Number(acc.balance || 0) + Number(ft.amount || 0)).toFixed(2));
            await tx.financial_accounts.update({
              where: { id: acc.id },
              data: { balance: new Prisma.Decimal(nextBal.toFixed(2)) },
            });
          }
          await tx.financial_transactions.delete({ where: { id: ft.id } });
        }

        await tx.vehicle_expenses.delete({ where: { id: vexpId } });
      });

      return NextResponse.json({ status: "success", message: "গাড়ির খরচটি সফলভাবে মুছে ফেলা হয়েছে!" });
    }

    return NextResponse.json({ status: "fail", message: "এই এন্ট্রিটি মুছে ফেলা যাবে না" }, { status: 400 });
  } catch (error: any) {
    console.error("Daily Collection DELETE Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "মুছে ফেলা ব্যর্থ হয়েছে" },
      { status: 500 }
    );
  }
}
