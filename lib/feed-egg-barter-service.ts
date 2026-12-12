import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { recordPartyTransaction } from "@/lib/party-ledger-service";
import { recordFinancialTransaction, getAccountByPaymentMethod } from "@/lib/financial-service";
import { deductUnifiedEggStock, ensureUnifiedEggProduct } from "@/lib/egg-service";
import { recordStockMovement } from "@/lib/stock-service";
import { logAudit } from "@/lib/audit-service";

export type EggBarterUnit = "piece" | "hali" | "khacha";

export interface CustomerEggExchangeMeta {
  month: string; // YYYY-MM
  unit: EggBarterUnit;
  qty: number;
  pieces: number;
  rate: number;
  rate_per_piece: number;
  total_value: number;
  added_to_stock: boolean;
  egg_grade?: string;
  user_note?: string;
}

export interface CustomerEggSettlementMeta {
  month: string;
  payment_method: string;
  user_note?: string;
}

export function eggUnitToPieces(qty: number, unit: EggBarterUnit): number {
  const q = Math.max(0, Number(qty || 0));
  if (unit === "hali") return Math.round(q * 4);
  if (unit === "khacha") return Math.round(q * 30);
  return Math.round(q);
}

export function eggUnitBangla(unit: string): string {
  const u = (unit || "").toLowerCase();
  if (u === "hali" || u === "হালি") return "হালি";
  if (u === "khacha" || u === "tray" || u === "খাঁচা" || u === "ট্রে") return "খাঁচা";
  return "পিস";
}

export function parseTaggedMeta<T>(note: string | null | undefined, tag: string): T | null {
  if (!note) return null;
  const marker = `[${tag}:`;
  const idx = note.indexOf(marker);
  if (idx === -1) return null;
  const start = idx + marker.length;
  const end = note.lastIndexOf("]");
  if (end <= start) return null;
  try {
    return JSON.parse(note.slice(start, end)) as T;
  } catch {
    return null;
  }
}

export function getTodayDhakaDateStr(): string {
  const now = new Date();
  const dhaka = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  return dhaka.toISOString().slice(0, 10);
}

export function getMonthKey(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export interface CustomerBarterOverview {
  customer_id: number;
  customer_name: string;
  customer_mobile: string;
  customer_address: string;
  month: string;
  month_sales_bill: number;
  month_cash_paid: number;
  month_egg_pieces: number;
  month_egg_trays: number;
  month_egg_value: number;
  total_sales_bill: number;
  total_cash_paid: number;
  total_egg_pieces: number;
  total_egg_trays: number;
  total_egg_value: number;
  total_excess_paid_back: number;
  current_receivable_due: number; // What customer still owes us
  customer_excess_credit: number; // What we owe customer if they sent excess eggs
  avg_egg_rate: number;
}

/**
 * Authoritative Customer Egg-for-Feed Barter Summary (IH Poultry Feeds = Feed Seller receiving Eggs from Farm Customers!)
 */
export async function getCustomerFeedEggBarterSummary(
  customerId: bigint | number,
  month?: string,
  txOrPrisma: any = prisma
): Promise<CustomerBarterOverview | null> {
  const custId = BigInt(customerId);
  const customer = await txOrPrisma.customers.findUnique({
    where: { id: custId },
    select: {
      id: true,
      customer_name: true,
      mobile: true,
      address_details: true,
      previous_due_amount: true,
    },
  });
  if (!customer) return null;

  const targetMonth = month || getMonthKey(new Date());

  const [orders, ledgerEntries] = await Promise.all([
    txOrPrisma.orders.findMany({
      where: { customer_id: custId },
      select: {
        id: true,
        order_no: true,
        sub_total: true,
        delivery_charge: true,
        discount_amount: true,
        return_adjustment_amount: true,
        paid_amount: true,
        invoice_date: true,
        created_at: true,
      },
      orderBy: { id: "desc" },
    }),
    txOrPrisma.party_ledger_entries.findMany({
      where: {
        party_type: "CUSTOMER",
        customer_id: custId,
        reference_type: { in: ["CUSTOMER_EGG_EXCHANGE", "CUSTOMER_EGG_SETTLEMENT", "DUE_COLLECTION"] },
      },
      orderBy: { id: "desc" },
    }),
  ]);

  let totalSalesBill = 0;
  let totalCashPaid = 0;
  let monthSalesBill = 0;
  let monthCashPaid = 0;

  for (const o of orders) {
    const netBill = Math.max(
      0,
      Number(o.sub_total || 0) +
        Number(o.delivery_charge || 0) -
        Number(o.discount_amount || 0) -
        Number(o.return_adjustment_amount || 0)
    );
    const paid = Number(o.paid_amount || 0);
    totalSalesBill += netBill;
    totalCashPaid += paid;

    const oMonth = getMonthKey(o.invoice_date || o.created_at);
    if (oMonth === targetMonth) {
      monthSalesBill += netBill;
      monthCashPaid += paid;
    }
  }

  let totalEggPieces = 0;
  let totalEggValue = 0;
  let totalExcessPaidBack = 0;
  let monthEggPieces = 0;
  let monthEggValue = 0;

  for (const e of ledgerEntries) {
    if (e.reference_type === "CUSTOMER_EGG_EXCHANGE") {
      const meta = parseTaggedMeta<CustomerEggExchangeMeta>(e.note, "CEEX_META");
      const val = Number(e.credit || 0);
      const pcs = meta?.pieces ?? 0;
      const eMonth = meta?.month || getMonthKey(e.date || e.created_at);
      totalEggPieces += pcs;
      totalEggValue += val;
      if (eMonth === targetMonth) {
        monthEggPieces += pcs;
        monthEggValue += val;
      }
    } else if (e.reference_type === "CUSTOMER_EGG_SETTLEMENT") {
      totalExcessPaidBack += Number(e.debit || 0);
    } else if (e.reference_type === "DUE_COLLECTION") {
      const amt = Number(e.credit || 0);
      totalCashPaid += amt;
      if (getMonthKey(e.date || e.created_at) === targetMonth) {
        monthCashPaid += amt;
      }
    }
  }

  const liveBalance = parseFloat(customer.previous_due_amount || "0") || 0;
  const currentReceivableDue = Number(Math.max(0, liveBalance).toFixed(2));
  const customerExcessCredit = Number(Math.max(0, -liveBalance).toFixed(2));
  const avgEggRate = totalEggPieces > 0 ? totalEggValue / totalEggPieces : 9.5;

  return {
    customer_id: Number(customer.id),
    customer_name: customer.customer_name,
    customer_mobile: customer.mobile,
    customer_address: customer.address_details || "",
    month: targetMonth,
    month_sales_bill: Number(monthSalesBill.toFixed(2)),
    month_cash_paid: Number(monthCashPaid.toFixed(2)),
    month_egg_pieces: monthEggPieces,
    month_egg_trays: Number((monthEggPieces / 30).toFixed(2)),
    month_egg_value: Number(monthEggValue.toFixed(2)),
    total_sales_bill: Number(totalSalesBill.toFixed(2)),
    total_cash_paid: Number(totalCashPaid.toFixed(2)),
    total_egg_pieces: totalEggPieces,
    total_egg_trays: Number((totalEggPieces / 30).toFixed(2)),
    total_egg_value: Number(totalEggValue.toFixed(2)),
    total_excess_paid_back: Number(totalExcessPaidBack.toFixed(2)),
    current_receivable_due: currentReceivableDue,
    customer_excess_credit: customerExcessCredit,
    avg_egg_rate: Number(avgEggRate.toFixed(2)),
  };
}

/**
 * Record Customer Egg Delivery in Exchange for Feed!
 * 1) INCREASES IH Poultry Feeds' sellable Egg Stock (+pieces)
 * 2) REDUCES Customer's Due Balance (credits customer ledger)
 */
export async function recordCustomerEggExchange(params: {
  customerId: bigint | number;
  unit: EggBarterUnit;
  qty: number;
  rate: number;
  eggGrade?: string;
  date?: Date;
  month?: string;
  addToStock?: boolean;
  note?: string;
  userId: bigint | number;
}) {
  const custId = BigInt(params.customerId);
  const qty = Number(params.qty || 0);
  const rate = Number(params.rate || 0);
  const unit: EggBarterUnit = params.unit || "khacha";
  const pieces = eggUnitToPieces(qty, unit);
  const totalValue = Number((qty * rate).toFixed(2));

  if (qty <= 0 || pieces <= 0 || rate <= 0 || totalValue <= 0) {
    throw new Error("ডিমের সঠিক পরিমাণ এবং দর প্রদান করুন");
  }

  const deliveryDate = params.date || new Date();
  const monthKey = params.month || getMonthKey(deliveryDate);
  const ratePerPiece = Number((totalValue / pieces).toFixed(4));
  const refNo = `CEEX-${deliveryDate.toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;
  const addToStock = params.addToStock !== false;
  const eggGrade = params.eggGrade?.trim() || "মিশ্র ডিম";

  return prisma.$transaction(async (tx) => {
    const customer = await tx.customers.findUnique({ where: { id: custId } });
    if (!customer) throw new Error("কাস্টমার পাওয়া যায়নি");

    const eggBu = await tx.business_units.findUnique({ where: { code: "EGG" } });
    const feedBu = await tx.business_units.findUnique({ where: { code: "FEED" } });

    // 1. ADD received eggs to IH Poultry Feeds' Unified Egg Stock (ready to sell!)
    if (addToStock) {
      const master = await ensureUnifiedEggProduct(tx, BigInt(params.userId));
      await recordStockMovement(
        {
          productId: master.id,
          businessUnitId: eggBu?.id || null,
          movementType: "PURCHASE_INWARD",
          quantity: pieces,
          unitPrice: ratePerPiece,
          referenceType: "CUSTOMER_EGG_EXCHANGE",
          referenceNo: refNo,
          date: deliveryDate,
          note: `ফিডের বিনিময়ে কাস্টমার থেকে ডিম গ্রহণ (${customer.customer_name} • ${eggGrade}): ${qty} ${eggUnitBangla(unit)} (${pieces} পিস) @ ৳${rate}`,
          userId: params.userId,
        },
        tx
      );
    }

    // 2. CREDIT Customer Account (reduces customer receivable / due!)
    const meta: CustomerEggExchangeMeta = {
      month: monthKey,
      unit,
      qty,
      pieces,
      rate,
      rate_per_piece: ratePerPiece,
      total_value: totalValue,
      added_to_stock: addToStock,
      egg_grade: eggGrade,
      user_note: params.note?.trim() || "",
    };

    const noteText = `কাস্টমার ডিম বিনিময় (${eggGrade} • ${monthKey}): ${qty} ${eggUnitBangla(unit)} (${pieces} পিস) @ ৳${rate}/${eggUnitBangla(unit)} = ৳${totalValue.toFixed(2)}${params.note?.trim() ? ` | ${params.note.trim()}` : ""} | [CEEX_META:${JSON.stringify(meta)}]`;

    const ledgerRes = await recordPartyTransaction(
      {
        partyType: "CUSTOMER",
        customerId: custId,
        businessUnitId: feedBu?.id || null,
        transactionType: "PAYMENT",
        referenceType: "CUSTOMER_EGG_EXCHANGE",
        referenceNo: refNo,
        debit: 0,
        credit: totalValue,
        date: deliveryDate,
        note: noteText,
        userId: params.userId,
      },
      tx
    );

    await logAudit(
      {
        userId: params.userId,
        action: "CREATE",
        entityType: "CUSTOMER_EGG_EXCHANGE",
        entityId: String(ledgerRes.ledgerEntry.id),
        newValues: { refNo, customerId: Number(custId), pieces, totalValue, eggGrade, month: monthKey },
      },
      tx
    );

    return {
      id: Number(ledgerRes.ledgerEntry.id),
      referenceNo: refNo,
      pieces,
      totalValue,
      newCustomerBalance: ledgerRes.newBalance,
    };
  });
}

/**
 * Delete / Reverse a Customer Egg Exchange Entry (reduces egg stock back and restores customer balance)
 */
export async function deleteCustomerEggExchange(
  entryId: bigint | number,
  userId: bigint | number
) {
  const id = BigInt(entryId);
  return prisma.$transaction(async (tx) => {
    const entry = await tx.party_ledger_entries.findUnique({ where: { id } });
    if (!entry || entry.reference_type !== "CUSTOMER_EGG_EXCHANGE") {
      throw new Error("ডিম বিনিময় রেকর্ড পাওয়া যায়নি");
    }

    const meta = parseTaggedMeta<CustomerEggExchangeMeta>(entry.note, "CEEX_META");

    // 1. Reverse added egg stock
    if (meta?.added_to_stock && meta.pieces > 0) {
      await deductUnifiedEggStock(tx, {
        pieces: meta.pieces,
        unitPrice: meta.rate_per_piece || 9.5,
        referenceType: "ADJUSTMENT",
        referenceNo: `REV-${entry.reference_no || id}`,
        date: new Date(),
        note: `ডিম বিনিময় বাতিল (${entry.reference_no}): -${meta.pieces} পিস স্টক সমন্বয়`,
        userId,
        allowNegativeStock: true,
      });
    }

    // 2. Restore customer balance (+credit back)
    if (entry.customer_id) {
      const cust = await tx.customers.findUnique({ where: { id: entry.customer_id } });
      if (cust) {
        const curDue = parseFloat(cust.previous_due_amount || "0") || 0;
        const restored = Number((curDue + Number(entry.credit || 0)).toFixed(2));
        await tx.customers.update({
          where: { id: entry.customer_id },
          data: { previous_due_amount: restored.toFixed(2) },
        });
      }
    }

    await tx.party_ledger_entries.delete({ where: { id } });
    return { success: true };
  });
}

/**
 * Cash/Bank Payout to Customer for Excess Eggs Received (when customer's eggs exceed their feed bill)
 */
export async function recordExcessEggPayoutToCustomer(params: {
  customerId: bigint | number;
  amount: number;
  paymentMethod?: string;
  date?: Date;
  month?: string;
  note?: string;
  userId: bigint | number;
}) {
  const custId = BigInt(params.customerId);
  const amount = Number(params.amount || 0);
  if (amount <= 0) throw new Error("সঠিক টাকার পরিমাণ প্রদান করুন");

  const settleDate = params.date || new Date();
  const monthKey = params.month || getMonthKey(settleDate);
  const payMethod = params.paymentMethod || "Cash";
  const refNo = `CEES-${settleDate.toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;

  return prisma.$transaction(async (tx) => {
    const customer = await tx.customers.findUnique({ where: { id: custId } });
    if (!customer) throw new Error("কাস্টমার পাওয়া যায়নি");

    const curBal = parseFloat(customer.previous_due_amount || "0") || 0;
    const excessCredit = Math.max(0, -curBal);
    if (amount > excessCredit + 0.01) {
      throw new Error(`কাস্টমারের অতিরিক্ত ডিম পাওনার চেয়ে বেশি পরিশোধ করা যাবে না! পাওনা: ৳${excessCredit.toFixed(2)}`);
    }

    const feedBu = await tx.business_units.findUnique({ where: { code: "FEED" } });
    const meta: CustomerEggSettlementMeta = {
      month: monthKey,
      payment_method: payMethod,
      user_note: params.note?.trim() || "",
    };

    const ledgerRes = await recordPartyTransaction(
      {
        partyType: "CUSTOMER",
        customerId: custId,
        businessUnitId: feedBu?.id || null,
        transactionType: "ADJUSTMENT",
        referenceType: "CUSTOMER_EGG_SETTLEMENT",
        referenceNo: refNo,
        debit: amount,
        credit: 0,
        date: settleDate,
        note: `কাস্টমারের অতিরিক্ত ডিমের টাকা পরিশোধ (${payMethod}): ৳${amount.toFixed(2)}${params.note ? ` | ${params.note}` : ""} | [CEES_META:${JSON.stringify(meta)}]`,
        userId: params.userId,
      },
      tx
    );

    const finAcc = await getAccountByPaymentMethod(payMethod, tx);
    if (finAcc) {
      await recordFinancialTransaction(
        {
          accountId: finAcc.id,
          businessUnitId: feedBu?.id || null,
          transactionType: "OUTFLOW",
          amount,
          referenceType: "CUSTOMER_EGG_PAYOUT",
          referenceId: ledgerRes.ledgerEntry.id,
          referenceNo: refNo,
          date: settleDate,
          note: `অতিরিক্ত ডিম বিনিময়ের টাকা পরিশোধ (${customer.customer_name} - ${payMethod})`,
          userId: params.userId,
        },
        tx
      );
    }

    return {
      id: Number(ledgerRes.ledgerEntry.id),
      referenceNo: refNo,
      amount,
      newCustomerBalance: ledgerRes.newBalance,
    };
  });
}
