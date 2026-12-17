import prisma from "@/lib/prisma";
import { recordPartyTransaction } from "@/lib/party-ledger-service";
import { recordFinancialTransaction, getAccountByPaymentMethod } from "@/lib/financial-service";
import { deductUnifiedEggStock, ensureUnifiedEggProduct } from "@/lib/egg-service";
import { recordStockMovement } from "@/lib/stock-service";
import { logAudit } from "@/lib/audit-service";
import {
  calcCompoundEggPieces,
  calcExchangeLineMetrics,
  formatCompoundEggLabel,
  formatEggsTrayPcs,
} from "@/lib/unit-calculator";

export type EggBarterUnit = "piece" | "hali" | "dozen" | "khacha";

export interface CustomerEggExchangeMeta {
  month: string; // YYYY-MM
  unit: EggBarterUnit;
  qty: number;
  extra_pieces?: number;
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

export interface GeneralExchangeSideItem {
  product_id?: number | null;
  item_name: string;
  qty: number;
  extra_qty?: number;
  unit: string;
  rate: number;
  total: number;
  display_label?: string;
  add_or_deduct_stock: boolean;
}

export interface GeneralExchangeMeta {
  party_type: "CUSTOMER" | "SUPPLIER";
  given: GeneralExchangeSideItem | null;
  received: GeneralExchangeSideItem | null;
  given_items?: GeneralExchangeSideItem[];
  received_items?: GeneralExchangeSideItem[];
  cash_amount: number;
  cash_direction: "NONE" | "PAID" | "RECEIVED";
  payment_method: string;
  user_note?: string;
}

export function isCashOnlyExchangeBlocked(text?: string | null): boolean {
  const s = String(text || "").trim().toLowerCase();
  if (!s) return false;
  if (s.includes("ফিড") || s.includes("feed")) return false;
  return (
    s.includes("ভুট্টা") ||
    s.includes("corn") ||
    s.includes("maize") ||
    s.includes("বাচ্চা") ||
    s.includes("chick")
  );
}

export function eggUnitToPieces(qty: number, unit: EggBarterUnit): number {
  const q = Math.max(0, Number(qty || 0));
  if (unit === "hali") return Math.round(q * 4);
  if (unit === "dozen") return Math.round(q * 12);
  if (unit === "khacha") return Math.round(q * 30);
  return Math.round(q);
}

export function eggUnitBangla(unit: string): string {
  const u = (unit || "").toLowerCase();
  if (u === "hali" || u === "হালি") return "হালি";
  if (u === "dozen" || u === "ডজন") return "ডজন";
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
  month_installment_count?: number;
  egg_installment_count?: number;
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
  let eggInstallmentCount = 0;
  let monthInstallmentCount = 0;

  for (const e of ledgerEntries) {
    if (e.reference_type === "CUSTOMER_EGG_EXCHANGE") {
      const meta = parseTaggedMeta<CustomerEggExchangeMeta>(e.note, "CEEX_META");
      const val = Number(e.credit || 0);
      const pcs = meta?.pieces ?? 0;
      const eMonth = meta?.month || getMonthKey(e.date || e.created_at);
      totalEggPieces += pcs;
      totalEggValue += val;
      eggInstallmentCount += 1;
      if (eMonth === targetMonth) {
        monthEggPieces += pcs;
        monthEggValue += val;
        monthInstallmentCount += 1;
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
    month_installment_count: monthInstallmentCount,
    egg_installment_count: eggInstallmentCount,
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
 * Resolve target DB Egg product based on grade ("বড় ডিম" -> EGG-UNIFIED, "ছোট ডিম" -> EGG-GRADE-B)
 */
async function ensureTargetEggProductByGrade(
  tx: any,
  eggGrade: string,
  userId: bigint
): Promise<{ id: bigint; sellPrice: number }> {
  const lower = String(eggGrade || "").toLowerCase();
  const isSmallEgg =
    lower.includes("ছোট") || lower.includes("small") || lower.includes("grade b") || lower.includes("সাদা");

  if (!isSmallEgg) {
    return ensureUnifiedEggProduct(tx, userId);
  }

  const allEggProds = await tx.products.findMany({
    where: {
      status: "active",
      OR: [
        { surface_finish: { startsWith: "EGG_GRADE:" } },
        { product_name: { contains: "ছোট" } },
        { product_name: { contains: "ডিম" } },
        { product_name: { contains: "Egg" } },
      ],
    },
    orderBy: { id: "asc" },
  });

  const smallMatch = allEggProds.find((p: any) => {
    const n = String(p.product_name || "").toLowerCase();
    const codes = Array.isArray(p.product_code) ? p.product_code.join(" ") : String(p.product_code || "");
    return (
      codes.includes("EGG-GRADE-B") ||
      p.surface_finish === "EGG_GRADE:MEDIUM" ||
      n.includes("ছোট") ||
      n.includes("grade b") ||
      n.includes("small")
    );
  });

  if (smallMatch) {
    return {
      id: smallMatch.id,
      sellPrice: parseFloat(smallMatch.sell_price || "8.80") || 8.8,
    };
  }

  const brand = (await tx.brands.findFirst()) || (await tx.brands.create({ data: { name: "General", status: "active", user_id: userId } }));
  const cat =
    (await tx.categories.findFirst({ where: { OR: [{ category_name: { contains: "ডিম" } }, { category_name: { contains: "Egg" } }] } })) ||
    (await tx.categories.findFirst());
  const unit =
    (await tx.units.findFirst({ where: { OR: [{ unit_name: { contains: "পিস" } }, { unit_name: { contains: "Pcs" } }] } })) ||
    (await tx.units.findFirst());

  const created = await tx.products.create({
    data: {
      product_name: "ছোট / সাদা ডিম (Grade B - খামার স্টক)",
      product_code: ["EGG-GRADE-B"],
      quantity: "0",
      cost_price: "8.10",
      sell_price: "8.80",
      status: "active",
      brand_id: brand.id,
      category_id: cat.id,
      unit_id: unit?.id || null,
      user_id: userId,
      grade: "MEDIUM",
      surface_finish: "EGG_GRADE:MEDIUM",
      img_url: "/images/products/egg-large.svg",
    },
  });
  return { id: created.id, sellPrice: 8.8 };
}

/**
 * Record Customer Egg Delivery in Exchange for Feed!
 * 1) INCREASES IH Poultry Feeds' sellable Egg Stock (+pieces) for the selected grade (বড় ডিম / ছোট ডিম)
 * 2) REDUCES Customer's Due Balance (credits customer ledger)
 */
export async function recordCustomerEggExchange(params: {
  customerId: bigint | number;
  unit: EggBarterUnit;
  qty: number;
  extraPieces?: number;
  rate: number;
  rateMode?: "per_piece" | "per_unit";
  eggGrade?: string;
  date?: Date;
  month?: string;
  addToStock?: boolean;
  note?: string;
  userId: bigint | number;
}) {
  const custId = BigInt(params.customerId);
  const qty = Math.max(0, Number(params.qty || 0));
  const extraPieces = Math.max(0, Math.round(Number(params.extraPieces || 0)));
  const rate = Number(params.rate || 0);
  const unit: EggBarterUnit = params.unit || "khacha";
  const pieces = calcCompoundEggPieces(qty, unit, extraPieces);
  const unitMult = unit === "khacha" ? 30 : unit === "dozen" ? 12 : unit === "hali" ? 4 : 1;
  const totalValue =
    params.rateMode === "per_piece"
      ? Number((pieces * rate).toFixed(2))
      : Number(((pieces / unitMult) * rate).toFixed(2));

  if (pieces <= 0 || rate <= 0 || totalValue <= 0) {
    throw new Error("ডিমের সঠিক পরিমাণ এবং দর প্রদান করুন");
  }

  const deliveryDate = params.date || new Date();
  const monthKey = params.month || getMonthKey(deliveryDate);
  const ratePerPiece = Number((totalValue / pieces).toFixed(4));
  const refNo = `CEEX-${deliveryDate.toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;
  // Manual stock opt-in (Req 14): only add to warehouse egg stock when explicitly requested
  const addToStock = params.addToStock === true;
  const eggGrade = params.eggGrade?.trim() || "মিশ্র ডিম";
  const qtyDisplay = formatCompoundEggLabel(qty, unit, extraPieces);

  return prisma.$transaction(async (tx) => {
    const customer = await tx.customers.findUnique({ where: { id: custId } });
    if (!customer) throw new Error("কাস্টমার পাওয়া যায়নি");

    const eggBu = await tx.business_units.findUnique({ where: { code: "EGG" } });
    const feedBu = await tx.business_units.findUnique({ where: { code: "FEED" } });

    // 1. ADD received eggs to matched IH Poultry Feeds DB Egg Stock ONLY if manually opted in
    if (addToStock) {
      const targetEgg = await ensureTargetEggProductByGrade(tx, eggGrade, BigInt(params.userId));
      await recordStockMovement(
        {
          productId: targetEgg.id,
          businessUnitId: eggBu?.id || null,
          movementType: "PURCHASE_INWARD",
          quantity: pieces,
          unitPrice: ratePerPiece,
          referenceType: "CUSTOMER_EGG_EXCHANGE",
          referenceNo: refNo,
          date: deliveryDate,
          note: `ফিডের বিনিময়ে কাস্টমার থেকে ডিম গ্রহণ (${customer.customer_name} • ${eggGrade}): ${qtyDisplay} @ ৳${ratePerPiece.toFixed(2)}/পিস`,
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
      extra_pieces: extraPieces,
      pieces,
      rate,
      rate_per_piece: ratePerPiece,
      total_value: totalValue,
      added_to_stock: addToStock,
      egg_grade: eggGrade,
      user_note: params.note?.trim() || "",
    };

    const noteText = `কাস্টমার ডিম বিনিময় (${eggGrade} • ${monthKey}): ${qtyDisplay} @ ৳${ratePerPiece.toFixed(2)}/পিস = ৳${totalValue.toFixed(2)}${addToStock ? "" : " [সরাসরি বিক্রয় — স্টকে যোগ হয়নি]"}${params.note?.trim() ? ` | ${params.note.trim()}` : ""} | [CEEX_META:${JSON.stringify(meta)}]`;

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

    // 1. Reverse added egg stock from exact Egg product credited
    if (meta?.added_to_stock && meta.pieces > 0) {
      const origMv = entry.reference_no
        ? await tx.stock_movements.findFirst({
            where: {
              reference_type: "CUSTOMER_EGG_EXCHANGE",
              reference_no: entry.reference_no,
            },
            select: { product_id: true },
          })
        : null;
      await deductUnifiedEggStock(tx, {
        productId: origMv?.product_id || null,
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

function convertExchangeProductQty(
  qty: number,
  unit: string,
  prodName: string,
  dbUnit: string,
  extraQty = 0
): number {
  const u = String(unit || "").trim().toLowerCase();
  const dbLower = String(dbUnit || "").trim().toLowerCase();
  const bagMatch = prodName.match(/(\d+(?:\.\d+)?)\s*(?:কেজি|kg)/i);
  const bagKg = bagMatch ? Number(bagMatch[1]) : 50;
  const extra = Math.max(0, Number(extraQty || 0));

  // Egg conversions -> Pcs (supports compound e.g. 1 খাঁচা + 5 পিস = 35 পিস)
  if (dbLower.includes("পিস") || dbLower.includes("pcs") || dbLower.includes("piece")) {
    if (u.includes("হালি") || u === "hali") return Math.round(qty * 4) + Math.round(extra);
    if (u.includes("ডজন") || u === "dozen") return Math.round(qty * 12) + Math.round(extra);
    if (u.includes("খাঁচা") || u === "khacha" || u === "tray" || u.includes("ট্রে")) {
      return Math.round(qty * 30) + Math.round(extra);
    }
    return qty + extra;
  }

  // Bagged product conversions -> Bag (supports compound e.g. 1 মণ + 5 কেজি -> 45/bagKg bags)
  if (dbLower.includes("বস্তা") || dbLower.includes("bag")) {
    if (u.includes("মণ") || u === "mon" || u === "maund") return Number(((qty * 40 + extra) / bagKg).toFixed(4));
    if (u.includes("বস্তা") || u === "bag") return Number((qty + extra / bagKg).toFixed(4));
    if (u.includes("কেজি") || u === "kg") return Number((qty / bagKg).toFixed(4));
    if (u.includes("গ্রাম") || u === "gram") return Number((qty / 1000 / bagKg).toFixed(4));
    return qty;
  }

  // Kg conversions
  if (dbLower.includes("কেজি") || dbLower.includes("kg")) {
    if (u.includes("মণ") || u === "mon" || u === "maund") return Number((qty * 40 + extra).toFixed(3));
    if (u.includes("বস্তা") || u === "bag") return Number((qty * bagKg + extra).toFixed(3));
    if (u.includes("গ্রাম") || u === "gram") return Number((qty / 1000).toFixed(3));
    return qty;
  }

  return qty;
}

export interface GeneralExchangeInputLine {
  product_id?: number | null;
  item_name: string;
  qty: number;
  extra_qty?: number;
  unit: string;
  rate: number;
  bag_weight_kg?: number;
  adjust_stock?: boolean;
}

/**
 * General Product / Multi-Item Exchange with Customer or Supplier.
 * Strictly blocks Day-Old Chicks (বাচ্চা) & Corn (ভুট্টা) — Cash-Only sectors!
 * Supports multi-unit lines, compound quantities (e.g. 1 খাঁচা 5 পিস, 1 মণ 5 কেজি),
 * and manual opt-in stock adjustment (default false per Req 14).
 */
export async function recordGeneralExchange(params: {
  partyType: "CUSTOMER" | "SUPPLIER";
  partyId: bigint | number;
  given?: GeneralExchangeInputLine | null;
  received?: GeneralExchangeInputLine | null;
  givenItems?: GeneralExchangeInputLine[];
  receivedItems?: GeneralExchangeInputLine[];
  cashAmount?: number;
  cashDirection?: "NONE" | "PAID" | "RECEIVED";
  paymentMethod?: string;
  date?: Date;
  note?: string;
  userId: bigint | number;
}) {
  const partyType = params.partyType === "SUPPLIER" ? "SUPPLIER" : "CUSTOMER";
  const partyId = BigInt(params.partyId);
  const exDate = params.date || new Date();
  const refNo = `PEX-${exDate.toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;
  const cashAmt = Math.max(0, Number(params.cashAmount || 0));
  const cashDir =
    cashAmt > 0 && (params.cashDirection === "PAID" || params.cashDirection === "RECEIVED")
      ? params.cashDirection
      : "NONE";
  const payMethod = params.paymentMethod || "Cash";

  const rawGivenList: GeneralExchangeInputLine[] =
    Array.isArray(params.givenItems) && params.givenItems.length > 0
      ? params.givenItems
      : params.given
      ? [params.given]
      : [];
  const rawReceivedList: GeneralExchangeInputLine[] =
    Array.isArray(params.receivedItems) && params.receivedItems.length > 0
      ? params.receivedItems
      : params.received
      ? [params.received]
      : [];

  for (const item of [...rawGivenList, ...rawReceivedList]) {
    if (isCashOnlyExchangeBlocked(item.item_name)) {
      throw new Error("১ দিনের বাচ্চা ও ভুট্টা শুধুমাত্র নগদ/ক্যাশ লেনদেন — বিনিময় প্রযোজ্য নয়!");
    }
  }

  const extractBagKg = (name: string, explicit?: number) => {
    if (explicit && explicit > 0) return explicit;
    const m = String(name || "").match(/(\d+(?:\.\d+)?)\s*(?:কেজি|kg)/i);
    return m ? Number(m[1]) : 50;
  };

  const validGivenInputs = rawGivenList.filter(
    (x) => (Number(x.qty || 0) > 0 || Number(x.extra_qty || 0) > 0) && String(x.item_name || "").trim().length > 0
  );
  const validReceivedInputs = rawReceivedList.filter(
    (x) => (Number(x.qty || 0) > 0 || Number(x.extra_qty || 0) > 0) && String(x.item_name || "").trim().length > 0
  );

  const calcLine = (item: GeneralExchangeInputLine) =>
    calcExchangeLineMetrics({
      qty: Number(item.qty || 0),
      extraQty: Number(item.extra_qty || 0),
      unit: item.unit || "পিস",
      rate: Number(item.rate || 0),
      bagWeightKg: extractBagKg(item.item_name, item.bag_weight_kg),
      itemName: item.item_name,
    });

  const givenTotal = Number(
    validGivenInputs.reduce((s, item) => s + calcLine(item).totalAmount, 0).toFixed(2)
  );
  const receivedTotal = Number(
    validReceivedInputs.reduce((s, item) => s + calcLine(item).totalAmount, 0).toFixed(2)
  );

  if (givenTotal <= 0 && receivedTotal <= 0 && cashAmt <= 0) {
    throw new Error("বিনিময়ের জন্য অন্তত একটি পণ্য বা টাকার তথ্য দিন");
  }

  return prisma.$transaction(async (tx) => {
    const genBu =
      (await tx.business_units.findUnique({ where: { code: "FEED" } })) ||
      (await tx.business_units.findUnique({ where: { code: "GENERAL" } }));

    let partyName = "";
    if (partyType === "CUSTOMER") {
      const c = await tx.customers.findUnique({ where: { id: partyId } });
      if (!c) throw new Error("কাস্টমার পাওয়া যায়নি");
      partyName = c.customer_name;
    } else {
      const s = await tx.suppliers.findUnique({ where: { id: partyId } });
      if (!s) throw new Error("সরবরাহকারী পাওয়া যায়নি");
      partyName = s.name;
    }

    const givenMetas: GeneralExchangeSideItem[] = [];
    for (const item of validGivenInputs) {
      const m = calcLine(item);
      let stockAdjusted = false;
      // Manual stock opt-in (Req 14): only touch stock when adjust_stock === true
      if (item.product_id && item.adjust_stock === true) {
        const prod = await tx.products.findUnique({
          where: { id: BigInt(item.product_id) },
          include: { categories: { select: { category_name: true } }, units: { select: { unit_name: true } } },
        });
        if (!prod) throw new Error("নির্বাচিত প্রদত্ত পণ্য পাওয়া যায়নি");
        if (isCashOnlyExchangeBlocked(`${prod.product_name} ${prod.categories?.category_name || ""}`)) {
          throw new Error("১ দিনের বাচ্চা ও ভুট্টা শুধুমাত্র নগদ লেনদেন — বিনিময় প্রযোজ্য নয়!");
        }
        const stockDecQty = convertExchangeProductQty(
          Number(item.qty || 0),
          item.unit,
          prod.product_name,
          prod.units?.unit_name || "পিস",
          Number(item.extra_qty || 0)
        );
        await recordStockMovement(
          {
            productId: prod.id,
            businessUnitId: genBu?.id || null,
            movementType: "SALE_OUTWARD",
            quantity: stockDecQty,
            unitPrice: stockDecQty > 0 ? Number((m.totalAmount / stockDecQty).toFixed(4)) : Number(item.rate || 0),
            referenceType: "PRODUCT_EXCHANGE",
            referenceNo: refNo,
            date: exDate,
            note: `বিনিময় প্রদান (${partyName}): ${m.displayQtyLabel}`,
            userId: params.userId,
          },
          tx
        );
        stockAdjusted = true;
      }
      givenMetas.push({
        product_id: item.product_id || null,
        item_name: item.item_name.trim() || "পণ্য প্রদান",
        qty: Number(item.qty || 0),
        extra_qty: Number(item.extra_qty || 0) || undefined,
        unit: item.unit || "পিস",
        rate: Number(item.rate || 0),
        total: m.totalAmount,
        display_label: m.displayQtyLabel,
        add_or_deduct_stock: stockAdjusted,
      });
    }

    const receivedMetas: GeneralExchangeSideItem[] = [];
    for (const item of validReceivedInputs) {
      const m = calcLine(item);
      let stockAdjusted = false;
      // Manual stock opt-in (Req 14): only touch stock when adjust_stock === true
      if (item.product_id && item.adjust_stock === true) {
        const prod = await tx.products.findUnique({
          where: { id: BigInt(item.product_id) },
          include: { categories: { select: { category_name: true } }, units: { select: { unit_name: true } } },
        });
        if (!prod) throw new Error("নির্বাচিত গৃহীত পণ্য পাওয়া যায়নি");
        if (isCashOnlyExchangeBlocked(`${prod.product_name} ${prod.categories?.category_name || ""}`)) {
          throw new Error("১ দিনের বাচ্চা ও ভুট্টা শুধুমাত্র নগদ লেনদেন — বিনিময় প্রযোজ্য নয়!");
        }
        const stockIncQty = convertExchangeProductQty(
          Number(item.qty || 0),
          item.unit,
          prod.product_name,
          prod.units?.unit_name || "পিস",
          Number(item.extra_qty || 0)
        );
        await recordStockMovement(
          {
            productId: prod.id,
            businessUnitId: genBu?.id || null,
            movementType: "PURCHASE_INWARD",
            quantity: stockIncQty,
            unitPrice: stockIncQty > 0 ? Number((m.totalAmount / stockIncQty).toFixed(4)) : Number(item.rate || 0),
            referenceType: "PRODUCT_EXCHANGE",
            referenceNo: refNo,
            date: exDate,
            note: `বিনিময় গ্রহণ (${partyName}): ${m.displayQtyLabel}`,
            userId: params.userId,
          },
          tx
        );
        stockAdjusted = true;
      }
      receivedMetas.push({
        product_id: item.product_id || null,
        item_name: item.item_name.trim() || "পণ্য গ্রহণ",
        qty: Number(item.qty || 0),
        extra_qty: Number(item.extra_qty || 0) || undefined,
        unit: item.unit || "পিস",
        rate: Number(item.rate || 0),
        total: m.totalAmount,
        display_label: m.displayQtyLabel,
        add_or_deduct_stock: stockAdjusted,
      });
    }

    const givenMeta: GeneralExchangeSideItem | null =
      givenMetas.length === 1
        ? givenMetas[0]
        : givenMetas.length > 1
        ? {
            product_id: null,
            item_name: givenMetas.map((g) => `${g.item_name} (${g.display_label || `${g.qty} ${g.unit}`})`).join(" + "),
            qty: givenMetas.length,
            unit: "আইটেম",
            rate: givenTotal,
            total: givenTotal,
            display_label: `${givenMetas.length} আইটেম`,
            add_or_deduct_stock: givenMetas.some((g) => g.add_or_deduct_stock),
          }
        : null;

    const receivedMeta: GeneralExchangeSideItem | null =
      receivedMetas.length === 1
        ? receivedMetas[0]
        : receivedMetas.length > 1
        ? {
            product_id: null,
            item_name: receivedMetas.map((r) => `${r.item_name} (${r.display_label || `${r.qty} ${r.unit}`})`).join(" + "),
            qty: receivedMetas.length,
            unit: "আইটেম",
            rate: receivedTotal,
            total: receivedTotal,
            display_label: `${receivedMetas.length} আইটেম`,
            add_or_deduct_stock: receivedMetas.some((r) => r.add_or_deduct_stock),
          }
        : null;

    const cashPaid = cashDir === "PAID" ? cashAmt : 0;
    const cashReceived = cashDir === "RECEIVED" ? cashAmt : 0;

    // Customer: giving goods/cash increases customer due (+debit); receiving goods/cash reduces due (+credit)
    // Supplier: receiving goods/cash increases payable (+credit); giving goods/cash reduces payable (+debit)
    const debitVal = Number((givenTotal + cashPaid).toFixed(2));
    const creditVal = Number((receivedTotal + cashReceived).toFixed(2));

    const meta: GeneralExchangeMeta = {
      party_type: partyType,
      given: givenMeta,
      received: receivedMeta,
      given_items: givenMetas,
      received_items: receivedMetas,
      cash_amount: cashAmt,
      cash_direction: cashDir,
      payment_method: payMethod,
      user_note: params.note?.trim() || "",
    };

    const parts: string[] = [];
    if (givenMetas.length > 0) {
      parts.push(
        `প্রদান: ${givenMetas
          .map((g) => `${g.item_name} (${g.display_label || `${g.qty} ${g.unit}`}) = ৳${g.total.toLocaleString()}`)
          .join(" + ")}`
      );
    }
    if (receivedMetas.length > 0) {
      parts.push(
        `গ্রহণ: ${receivedMetas
          .map((r) => `${r.item_name} (${r.display_label || `${r.qty} ${r.unit}`}) = ৳${r.total.toLocaleString()}`)
          .join(" + ")}`
      );
    }
    if (cashAmt > 0) parts.push(`${cashDir === "PAID" ? "পরিশোধ" : "গ্রহণ"} (${payMethod}): ৳${cashAmt.toLocaleString()}`);
    if (params.note?.trim()) parts.push(params.note.trim());

    const noteText = `[সাধারণ বিনিময়] ${parts.join(" | ")} | [PEX_META:${JSON.stringify(meta)}]`;

    const ledgerRes = await recordPartyTransaction(
      {
        partyType,
        customerId: partyType === "CUSTOMER" ? partyId : undefined,
        supplierId: partyType === "SUPPLIER" ? partyId : undefined,
        businessUnitId: genBu?.id || null,
        transactionType: "ADJUSTMENT",
        referenceType: "PRODUCT_EXCHANGE",
        referenceNo: refNo,
        debit: debitVal,
        credit: creditVal,
        date: exDate,
        note: noteText,
        userId: params.userId,
      },
      tx
    );

    if (cashAmt > 0 && cashDir !== "NONE") {
      const finAcc = await getAccountByPaymentMethod(payMethod, tx);
      if (finAcc) {
        await recordFinancialTransaction(
          {
            accountId: finAcc.id,
            businessUnitId: genBu?.id || null,
            transactionType: cashDir === "PAID" ? "OUTFLOW" : "INFLOW",
            amount: cashAmt,
            referenceType: "PRODUCT_EXCHANGE_CASH",
            referenceId: ledgerRes.ledgerEntry.id,
            referenceNo: refNo,
            date: exDate,
            note: `বিনিময় নগদ সমন্বয় (${partyName})`,
            userId: params.userId,
          },
          tx
        );
      }
    }

    await logAudit(
      {
        userId: params.userId,
        action: "CREATE",
        entityType: "PRODUCT_EXCHANGE",
        entityId: String(ledgerRes.ledgerEntry.id),
        newValues: { refNo, partyType, partyId: Number(partyId), debitVal, creditVal },
      },
      tx
    );

    return {
      id: Number(ledgerRes.ledgerEntry.id),
      referenceNo: refNo,
      newBalance: ledgerRes.newBalance,
    };
  });
}

/**
 * Reverse & delete a General Exchange (or legacy EXCHANGE) entry cleanly.
 */
export async function deleteGeneralExchange(
  entryId: bigint | number,
  userId: bigint | number
) {
  const id = BigInt(entryId);
  return prisma.$transaction(async (tx) => {
    const entry = await tx.party_ledger_entries.findUnique({ where: { id } });
    if (!entry) throw new Error("বিনিময় রেকর্ড পাওয়া যায়নি");

    if (entry.reference_type === "CUSTOMER_EGG_EXCHANGE") {
      throw new Error("এটি কাস্টমার ডিম বিনিময় এন্ট্রি — সঠিক অ্যাকশন ব্যবহার করুন");
    }

    const meta = parseTaggedMeta<GeneralExchangeMeta>(entry.note, "PEX_META");

    // 1. Reverse stock movements tagged to this reference_no
    if (entry.reference_no) {
      const mvs = await tx.stock_movements.findMany({
        where: { reference_type: "PRODUCT_EXCHANGE", reference_no: entry.reference_no },
      });
      for (const mv of mvs) {
        const prod = await tx.products.findUnique({ where: { id: mv.product_id }, select: { quantity: true } });
        if (prod) {
          const cur = parseFloat(prod.quantity || "0") || 0;
          const mvQty = Number(mv.quantity || 0);
          const next = mv.movement_type === "SALE_OUTWARD" ? cur + mvQty : Math.max(0, cur - mvQty);
          await tx.products.update({
            where: { id: mv.product_id },
            data: { quantity: String(Number(next.toFixed(3))) },
          });
        }
      }
      await tx.stock_movements.deleteMany({
        where: { reference_type: "PRODUCT_EXCHANGE", reference_no: entry.reference_no },
      });
    }

    // 2. Restore Customer or Supplier balance
    const debitNum = Number(entry.debit || 0);
    const creditNum = Number(entry.credit || 0);
    if (entry.party_type === "CUSTOMER" && entry.customer_id) {
      const c = await tx.customers.findUnique({ where: { id: entry.customer_id } });
      if (c) {
        const curDue = parseFloat(c.previous_due_amount || "0") || 0;
        const restored = Number((curDue - debitNum + creditNum).toFixed(2));
        await tx.customers.update({
          where: { id: entry.customer_id },
          data: { previous_due_amount: restored.toFixed(2) },
        });
      }
    } else if (entry.party_type === "SUPPLIER" && entry.supplier_id) {
      const s = await tx.suppliers.findUnique({ where: { id: entry.supplier_id } });
      if (s) {
        const curPayable = parseFloat(s.purchase_payable_amount || "0") || 0;
        const restored = Number((curPayable - creditNum + debitNum).toFixed(2));
        await tx.suppliers.update({
          where: { id: entry.supplier_id },
          data: { purchase_payable_amount: Math.max(0, restored).toFixed(2) },
        });
      }
    }

    await tx.party_ledger_entries.delete({ where: { id } });
    await logAudit(
      {
        userId,
        action: "DELETE",
        entityType: "PRODUCT_EXCHANGE",
        entityId: String(id),
        oldValues: { reference_no: entry.reference_no, meta },
      },
      tx
    );
    return { success: true };
  });
}
