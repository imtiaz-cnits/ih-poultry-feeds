import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import {
  getCustomerFeedEggBarterSummary,
  recordCustomerEggExchange,
  deleteCustomerEggExchange,
  recordExcessEggPayoutToCustomer,
  recordGeneralExchange,
  deleteGeneralExchange,
  isCashOnlyExchangeBlocked,
  parseTaggedMeta,
  getMonthKey,
  EggBarterUnit,
  CustomerEggExchangeMeta,
  CustomerEggSettlementMeta,
  GeneralExchangeMeta,
} from "@/lib/feed-egg-barter-service";
import { getEggPerformanceAndProfitability } from "@/lib/egg-service";
import { formatUnitBangla } from "@/lib/tiles-calculator";
import { recordActivity } from "@/lib/audit-service";
import { isPublicCustomerRecord } from "@/lib/public-customer-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const { searchParams } = new URL(req.url);
    const customerIdParam = searchParams.get("customer_id");
    const monthParam = searchParams.get("month") || getMonthKey(new Date());

    const [rawCustomers, rawSuppliers, rawProducts, eggData] = await Promise.all([
      prisma.customers.findMany({
        orderBy: { id: "desc" },
      }),
      prisma.suppliers.findMany({
        orderBy: { id: "desc" },
      }),
      prisma.products.findMany({
        where: { status: "active" },
        orderBy: { id: "desc" },
        include: {
          categories: { select: { category_name: true } },
          units: { select: { unit_name: true } },
        },
      }),
      getEggPerformanceAndProfitability(),
    ]);

    const customers = rawCustomers.filter((c) => !isPublicCustomerRecord(c));

    const activeSuppliers = rawSuppliers
      .filter((s: any) => String(s.supplier_status || "ACTIVE").toUpperCase() !== "CLOSED" && !String(s.note || "").includes("[CLOSED]"))
      .map((s) => ({
        id: Number(s.id),
        supplier_id: s.supplier_id,
        name: s.name,
        company: s.company,
        mobile: s.mobile,
        purchase_payable_amount: parseFloat(s.purchase_payable_amount || "0") || 0,
      }));

    const eligibleProducts = rawProducts
      .filter((p) => !isCashOnlyExchangeBlocked(`${p.product_name} ${p.categories?.category_name || ""}`))
      .map((p) => ({
        id: Number(p.id),
        product_name: p.product_name,
        quantity: parseFloat(p.quantity || "0") || 0,
        unit: formatUnitBangla(p.units?.unit_name || "পিস"),
        cost_price: parseFloat(p.cost_price || "0") || 0,
        sell_price: parseFloat(p.sell_price || "0") || 0,
        category: p.categories?.category_name || "সাধারণ",
      }));

    const customerIdNum =
      customerIdParam && customerIdParam !== "all" && !isNaN(Number(customerIdParam))
        ? Number(customerIdParam)
        : null;

    const overviews = (
      await Promise.all(customers.map((c) => getCustomerFeedEggBarterSummary(c.id, monthParam)))
    ).filter((x): x is NonNullable<typeof x> => x !== null);

    let overview = null;
    if (customerIdNum) {
      overview = overviews.find((o) => o.customer_id === customerIdNum) || null;
    } else {
      const totalEggPcs = overviews.reduce((s, o) => s + o.total_egg_pieces, 0);
      const monthEggPcs = overviews.reduce((s, o) => s + o.month_egg_pieces, 0);
      overview = {
        customer_id: 0,
        customer_name: "সকল কাস্টমার",
        customer_mobile: "",
        customer_address: "",
        month: monthParam,
        month_sales_bill: Number(overviews.reduce((s, o) => s + o.month_sales_bill, 0).toFixed(2)),
        month_cash_paid: Number(overviews.reduce((s, o) => s + o.month_cash_paid, 0).toFixed(2)),
        month_egg_pieces: monthEggPcs,
        month_egg_trays: Number((monthEggPcs / 30).toFixed(2)),
        month_egg_value: Number(overviews.reduce((s, o) => s + o.month_egg_value, 0).toFixed(2)),
        total_sales_bill: Number(overviews.reduce((s, o) => s + o.total_sales_bill, 0).toFixed(2)),
        total_cash_paid: Number(overviews.reduce((s, o) => s + o.total_cash_paid, 0).toFixed(2)),
        total_egg_pieces: totalEggPcs,
        total_egg_trays: Number((totalEggPcs / 30).toFixed(2)),
        total_egg_value: Number(overviews.reduce((s, o) => s + o.total_egg_value, 0).toFixed(2)),
        total_excess_paid_back: Number(overviews.reduce((s, o) => s + o.total_excess_paid_back, 0).toFixed(2)),
        current_receivable_due: Number(overviews.reduce((s, o) => s + o.current_receivable_due, 0).toFixed(2)),
        customer_excess_credit: Number(overviews.reduce((s, o) => s + o.customer_excess_credit, 0).toFixed(2)),
        avg_egg_rate: totalEggPcs > 0 ? Number((overviews.reduce((s, o) => s + o.total_egg_value, 0) / totalEggPcs).toFixed(2)) : 9.5,
      };
    }

    const ledgerRows = await prisma.party_ledger_entries.findMany({
      where: {
        reference_type: {
          in: ["CUSTOMER_EGG_EXCHANGE", "CUSTOMER_EGG_SETTLEMENT", "PRODUCT_EXCHANGE", "EXCHANGE"],
        },
        ...(customerIdNum ? { customer_id: BigInt(customerIdNum) } : {}),
      },
      include: {
        customers: { select: { id: true, customer_name: true, mobile: true, address_details: true } },
        suppliers: { select: { id: true, name: true, company: true, mobile: true } },
      },
      orderBy: { id: "desc" },
      take: 300,
    });

    const dailyReceipts = ledgerRows
      .filter((r) => r.reference_type === "CUSTOMER_EGG_EXCHANGE")
      .map((r) => {
        const meta = parseTaggedMeta<CustomerEggExchangeMeta>(r.note, "CEEX_META");
        const dateStr = r.date
          ? new Date(r.date).toISOString().split("T")[0]
          : r.created_at.toISOString().split("T")[0];
        return {
          id: Number(r.id),
          reference_no: r.reference_no || `CEEX-${r.id}`,
          customer_id: r.customer_id ? Number(r.customer_id) : 0,
          customer_name: r.customers?.customer_name || "N/A",
          customer_mobile: r.customers?.mobile || "",
          date: dateStr,
          month: meta?.month || getMonthKey(dateStr),
          egg_grade: meta?.egg_grade || "মিশ্র ডিম",
          unit: (meta?.unit || "khacha") as EggBarterUnit,
          qty: meta?.qty ?? 0,
          pieces: meta?.pieces ?? 0,
          trays: Number(((meta?.pieces ?? 0) / 30).toFixed(2)),
          rate: meta?.rate ?? 0,
          rate_per_piece: meta?.rate_per_piece ?? 0,
          total_value: Number(r.credit || 0),
          added_to_stock: meta?.added_to_stock ?? true,
          balance_after: Number(r.balance || 0),
          note: meta?.user_note || "",
        };
      });

    const settlements = ledgerRows
      .filter((r) => r.reference_type === "CUSTOMER_EGG_SETTLEMENT")
      .map((r) => {
        const meta = parseTaggedMeta<CustomerEggSettlementMeta>(r.note, "CEES_META");
        const dateStr = r.date
          ? new Date(r.date).toISOString().split("T")[0]
          : r.created_at.toISOString().split("T")[0];
        return {
          id: Number(r.id),
          reference_no: r.reference_no || `CEES-${r.id}`,
          customer_id: r.customer_id ? Number(r.customer_id) : 0,
          customer_name: r.customers?.customer_name || "N/A",
          date: dateStr,
          month: meta?.month || getMonthKey(dateStr),
          amount: Number(r.debit || 0),
          payment_method: meta?.payment_method || "Cash",
          note: meta?.user_note || "",
        };
      });

    const generalExchanges = ledgerRows
      .filter((r) => r.reference_type === "PRODUCT_EXCHANGE" || r.reference_type === "EXCHANGE")
      .map((r) => {
        const meta = parseTaggedMeta<GeneralExchangeMeta>(r.note, "PEX_META");
        const dateStr = r.date
          ? new Date(r.date).toISOString().split("T")[0]
          : r.created_at.toISOString().split("T")[0];
        const partyType: "CUSTOMER" | "SUPPLIER" =
          meta?.party_type || (r.party_type === "SUPPLIER" || r.supplier_id ? "SUPPLIER" : "CUSTOMER");
        const partyId = partyType === "CUSTOMER" ? Number(r.customer_id || 0) : Number(r.supplier_id || 0);
        const partyName =
          partyType === "CUSTOMER"
            ? r.customers?.customer_name || "N/A"
            : r.suppliers?.name || "N/A";
        const partyMobile =
          partyType === "CUSTOMER" ? r.customers?.mobile || "" : r.suppliers?.mobile || "";
        const rawNote = String(r.note || "");
        const cleanNote = rawNote.replace(/\s*\|\s*\[PEX_META:[\s\S]*$/i, "").trim();

        const givenItemsArr = Array.isArray(meta?.given_items) && meta.given_items.length > 0
          ? meta.given_items
          : meta?.given
          ? [meta.given]
          : [];
        const receivedItemsArr = Array.isArray(meta?.received_items) && meta.received_items.length > 0
          ? meta.received_items
          : meta?.received
          ? [meta.received]
          : [];

        const givenText =
          givenItemsArr.length > 0
            ? givenItemsArr
                .map((g) => `${g.item_name} (${g.display_label || `${g.qty} ${g.unit}`}) — ৳${g.total.toLocaleString()}`)
                .join(" + ")
            : "—";
        const receivedText =
          receivedItemsArr.length > 0
            ? receivedItemsArr
                .map((rc) => `${rc.item_name} (${rc.display_label || `${rc.qty} ${rc.unit}`}) — ৳${rc.total.toLocaleString()}`)
                .join(" + ")
            : "—";
        const givenSumTotal = givenItemsArr.reduce((s, x) => s + Number(x.total || 0), 0);
        const receivedSumTotal = receivedItemsArr.reduce((s, x) => s + Number(x.total || 0), 0);

        return {
          id: Number(r.id),
          reference_no: r.reference_no || `PEX-${r.id}`,
          party_type: partyType,
          party_id: partyId,
          party_name: partyName,
          party_mobile: partyMobile,
          party_company: partyType === "SUPPLIER" ? r.suppliers?.company || "" : "",
          date: dateStr,
          given_summary: givenText,
          received_summary: receivedText,
          given_total: givenSumTotal || meta?.given?.total || 0,
          received_total: receivedSumTotal || meta?.received?.total || 0,
          cash_amount: meta?.cash_amount ?? 0,
          cash_direction: meta?.cash_direction ?? "NONE",
          payment_method: meta?.payment_method ?? "Cash",
          debit: Number(r.debit || 0),
          credit: Number(r.credit || 0),
          balance_after: Number(r.balance || 0),
          note: meta?.user_note || cleanNote,
          clean_note: cleanNote,
          meta,
        };
      });

    return NextResponse.json({
      status: "success",
      data: {
        overview,
        customers: overviews,
        suppliers: activeSuppliers,
        eligible_products: eligibleProducts,
        general_exchanges: generalExchanges,
        daily_receipts: dailyReceipts,
        settlements,
        unified_egg_stock: eggData.unified_stock,
      },
    });
  } catch (error: any) {
    console.error("Customer Egg Exchange GET Error:", error);
    return NextResponse.json(
      { status: "fail", message: error?.message || "ডিম বিনিময় ডাটা লোড ব্যর্থ হয়েছে" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const body = await req.json();
    const { action } = body;

    if (action === "GENERAL_EXCHANGE") {
      const {
        party_type,
        party_id,
        given,
        received,
        given_items,
        received_items,
        cash_amount,
        cash_direction,
        payment_method,
        date,
        note,
      } = body;

      if (!party_id) {
        return NextResponse.json(
          { status: "fail", message: "অনুগ্রহ করে কাস্টমার বা সরবরাহকারী নির্বাচন করুন" },
          { status: 400 }
        );
      }

      const res = await recordGeneralExchange({
        partyType: party_type === "SUPPLIER" ? "SUPPLIER" : "CUSTOMER",
        partyId: Number(party_id),
        given: given || null,
        received: received || null,
        givenItems: Array.isArray(given_items) ? given_items : undefined,
        receivedItems: Array.isArray(received_items) ? received_items : undefined,
        cashAmount: Number(cash_amount || 0),
        cashDirection: cash_direction || "NONE",
        paymentMethod: payment_method || "Cash",
        date: date ? new Date(date) : new Date(),
        note: note || undefined,
        userId: authResult.user.id,
      });

      try {
        await recordActivity({
          req,
          userId: authResult.user.id,
          action: "CREATE",
          module: "Exchange",
          entityId: res.referenceNo,
          description: `Recorded general exchange ${res.referenceNo} for ${party_type} #${party_id}`,
        });
      } catch {}

      return NextResponse.json({
        status: "success",
        message: `বিনিময় (${res.referenceNo}) সফলভাবে সংরক্ষিত ও হিসাব সমন্বয় হয়েছে!`,
        data: res,
      });
    }

    if (action === "PAYOUT_EXCESS") {
      const { customer_id, amount, payment_method, date, month, note } = body;
      if (!customer_id || !amount || Number(amount) <= 0) {
        return NextResponse.json(
          { status: "fail", message: "কাস্টমার এবং সঠিক টাকার পরিমাণ দিন" },
          { status: 400 }
        );
      }

      const res = await recordExcessEggPayoutToCustomer({
        customerId: Number(customer_id),
        amount: Number(amount),
        paymentMethod: payment_method || "Cash",
        date: date ? new Date(date) : new Date(),
        month: month || undefined,
        note: note || undefined,
        userId: authResult.user.id,
      });

      try {
        await recordActivity({
          req,
          userId: authResult.user.id,
          action: "CREATE",
          module: "Customer Egg Barter",
          entityId: res.referenceNo,
          description: `Paid excess egg barter payout ৳${amount} to Customer #${customer_id}`,
        });
      } catch {}

      return NextResponse.json({
        status: "success",
        message: "কাস্টমারের অতিরিক্ত ডিমের টাকা সফলভাবে পরিশোধ হয়েছে!",
        data: res,
      });
    }

    const { customer_id, unit, qty, extra_pieces, rate, rate_mode, egg_grade, date, month, add_to_stock, note } = body;
    if (!customer_id || (Number(qty || 0) <= 0 && Number(extra_pieces || 0) <= 0) || !rate || Number(rate) <= 0) {
      return NextResponse.json(
        { status: "fail", message: "কাস্টমার, ডিমের পরিমাণ এবং দর আবশ্যক" },
        { status: 400 }
      );
    }

    const willAddToStock = add_to_stock === true;
    const res = await recordCustomerEggExchange({
      customerId: Number(customer_id),
      unit: (unit || "khacha") as EggBarterUnit,
      qty: Number(qty || 0),
      extraPieces: Number(extra_pieces || 0),
      rate: Number(rate),
      rateMode: rate_mode === "per_piece" ? "per_piece" : "per_unit",
      eggGrade: egg_grade || "মিশ্র ডিম",
      date: date ? new Date(date) : new Date(),
      month: month || undefined,
      addToStock: willAddToStock,
      note: note || undefined,
      userId: authResult.user.id,
    });

    try {
      await recordActivity({
        req,
        userId: authResult.user.id,
        action: "CREATE",
        module: "Customer Egg Barter",
        entityId: res.referenceNo,
        description: `Received ${res.pieces} eggs (৳${res.totalValue}) from Customer #${customer_id} in exchange for feed`,
      });
    } catch {}

    return NextResponse.json({
      status: "success",
      message: willAddToStock
        ? `কাস্টমার থেকে ${res.pieces.toLocaleString()} পিস ডিম গ্রহণ করা হয়েছে! ডিম স্টকে যুক্ত ও হিসাব থেকে ৳${res.totalValue.toLocaleString()} সমন্বয় হয়েছে।`
        : `কাস্টমার থেকে ${res.pieces.toLocaleString()} পিস ডিম হিসাব সমন্বয় (৳${res.totalValue.toLocaleString()}) সফল হয়েছে! (সরাসরি বিক্রয় — স্টকে যোগ করা হয়নি)`,
      data: res,
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: "fail", message: error?.message || "ডিম বিনিময় সংরক্ষণ ব্যর্থ হয়েছে" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authResult = await requireAuth(req);
    if (authResult.errorResponse) return authResult.errorResponse;

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const type = searchParams.get("type");
    if (!id) return NextResponse.json({ status: "fail", message: "আইডি আবশ্যক" }, { status: 400 });

    const entry = await prisma.party_ledger_entries.findUnique({
      where: { id: BigInt(id) },
      select: { reference_type: true },
    });

    if (type === "GENERAL" || (entry && entry.reference_type !== "CUSTOMER_EGG_EXCHANGE")) {
      await deleteGeneralExchange(Number(id), authResult.user.id);
      return NextResponse.json({
        status: "success",
        message: "বিনিময় রেকর্ড বাতিল ও স্টক/হিসাব পূর্বাবস্থায় ফেরত দেওয়া হয়েছে!",
      });
    }

    await deleteCustomerEggExchange(Number(id), authResult.user.id);
    return NextResponse.json({
      status: "success",
      message: "ডিম বিনিময় রেকর্ড বাতিল এবং ডিম স্টক ও কাস্টমারের হিসাব পূর্বাবস্থায় ফেরত দেওয়া হয়েছে!",
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: "fail", message: error?.message || "বাতিল করা যায়নি" },
      { status: 400 }
    );
  }
}
