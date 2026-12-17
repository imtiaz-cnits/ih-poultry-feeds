/**
 * Unified Unit Calculator & Compound Quantity Engine
 * Supports:
 *  - Eggs: খাঁচা (30 pcs), ডজন (12 pcs), হালি (4 pcs), পিস (1 pc) + compound খাঁচা+পিস / হালি+পিস / ডজন+পিস
 *  - Weight/Feed/Corn: বস্তা (bagWeightKg, default 50 or 25), মণ (40 kg), কেজি (1 kg), গ্রাম (0.001 kg) + compound মণ+কেজি / বস্তা+কেজি
 */

export const EGGS_PER_TRAY = 30;
export const EGGS_PER_DOZEN = 12;
export const EGGS_PER_HALI = 4;
export const KG_PER_MAUND = 40;

export function isEggUnit(unit?: string | null): boolean {
  const u = String(unit || "").trim().toLowerCase();
  return (
    u === "khacha" ||
    u === "tray" ||
    u === "খাঁচা" ||
    u === "ট্রে" ||
    u === "hali" ||
    u === "হালি" ||
    u === "dozen" ||
    u === "dorjon" ||
    u === "ডজন" ||
    u === "piece" ||
    u === "pcs" ||
    u === "pc" ||
    u === "পিস" ||
    u === "টি"
  );
}

export function isWeightUnit(unit?: string | null): boolean {
  const u = String(unit || "").trim().toLowerCase();
  return (
    u === "bag" ||
    u === "বস্তা" ||
    u === "mon" ||
    u === "maund" ||
    u === "মণ" ||
    u === "kg" ||
    u === "কেজি" ||
    u === "gram" ||
    u === "gm" ||
    u === "গ্রাম"
  );
}

export function getEggUnitMultiplier(unit?: string | null): number {
  const u = String(unit || "").trim().toLowerCase();
  if (u === "khacha" || u === "tray" || u === "খাঁচা" || u === "ট্রে") return EGGS_PER_TRAY;
  if (u === "dozen" || u === "dorjon" || u === "ডজন") return EGGS_PER_DOZEN;
  if (u === "hali" || u === "হালি") return EGGS_PER_HALI;
  return 1;
}

export function getUnitBanglaName(unit?: string | null): string {
  const u = String(unit || "").trim().toLowerCase();
  if (u === "khacha" || u === "tray" || u === "খাঁচা" || u === "ট্রে") return "খাঁচা";
  if (u === "dozen" || u === "dorjon" || u === "ডজন") return "ডজন";
  if (u === "hali" || u === "হালি") return "হালি";
  if (u === "piece" || u === "pcs" || u === "pc" || u === "পিস") return "পিস";
  if (u === "bag" || u === "বস্তা") return "বস্তা";
  if (u === "mon" || u === "maund" || u === "মণ") return "মণ";
  if (u === "kg" || u === "কেজি") return "কেজি";
  if (u === "gram" || u === "gm" || u === "গ্রাম") return "গ্রাম";
  if (u === "bottle" || u === "বোতল") return "বোতল";
  if (u === "pack" || u === "প্যাক") return "প্যাক";
  return unit ? String(unit) : "পিস";
}

/**
 * Formats total egg pieces as e.g. "12 খাঁচা 7 পিস" (or "200 খাঁচা" / "7 পিস" / "0 পিস").
 */
export function formatEggsTrayPcs(totalPieces: number): string {
  const pcs = Math.max(0, Math.round(Number(totalPieces || 0)));
  if (pcs === 0) return "0 পিস";
  const trays = Math.floor(pcs / EGGS_PER_TRAY);
  const rem = pcs % EGGS_PER_TRAY;
  if (trays > 0 && rem > 0) {
    return `${trays.toLocaleString("en-US")} খাঁচা ${rem} পিস`;
  }
  if (trays > 0) {
    return `${trays.toLocaleString("en-US")} খাঁচা`;
  }
  return `${rem} পিস`;
}

/**
 * Computes exact total pieces from compound egg entry (e.g. 1 খাঁচা + 5 পিস = 35 পিস).
 */
export function calcCompoundEggPieces(
  primaryQty: number,
  primaryUnit: string,
  extraPieces = 0
): number {
  const q = Math.max(0, Number(primaryQty || 0));
  const extra = Math.max(0, Math.round(Number(extraPieces || 0)));
  const mult = getEggUnitMultiplier(primaryUnit);
  return Math.round(q * mult) + extra;
}

/**
 * Formats compound egg label e.g. "1 খাঁচা 5 পিস (35 পিস)" or "12 খাঁচা (360 পিস)".
 */
export function formatCompoundEggLabel(
  primaryQty: number,
  primaryUnit: string,
  extraPieces = 0
): string {
  const q = Math.max(0, Number(primaryQty || 0));
  const extra = Math.max(0, Math.round(Number(extraPieces || 0)));
  const unitBn = getUnitBanglaName(primaryUnit);
  const totalPcs = calcCompoundEggPieces(q, primaryUnit, extra);
  if (unitBn === "পিস") return `${totalPcs.toLocaleString("en-US")} পিস`;
  if (extra > 0) {
    return `${q} ${unitBn} ${extra} পিস (${totalPcs.toLocaleString("en-US")} পিস)`;
  }
  return `${q} ${unitBn} (${totalPcs.toLocaleString("en-US")} পিস)`;
}

/**
 * Computes exact total kilograms & bags from compound weight entry (e.g. 1 মণ + 5 কেজি = 45 কেজি).
 */
export function calcCompoundWeight(
  primaryQty: number,
  primaryUnit: string,
  extraKg = 0,
  bagWeightKg = 50
): { totalKg: number; totalBags: number; totalMon: number } {
  const q = Math.max(0, Number(primaryQty || 0));
  const extra = Math.max(0, Number(extraKg || 0));
  const bagKg = bagWeightKg > 0 ? bagWeightKg : 50;
  const u = String(primaryUnit || "").trim().toLowerCase();

  let primaryKg = q;
  if (u === "bag" || u === "বস্তা") primaryKg = q * bagKg;
  else if (u === "mon" || u === "maund" || u === "মণ") primaryKg = q * KG_PER_MAUND;
  else if (u === "gram" || u === "gm" || u === "গ্রাম") primaryKg = q / 1000;
  else primaryKg = q;

  const totalKg = Number((primaryKg + extra).toFixed(3));
  const totalBags = Number((totalKg / bagKg).toFixed(4));
  const totalMon = Number((totalKg / KG_PER_MAUND).toFixed(3));
  return { totalKg, totalBags, totalMon };
}

/**
 * Formats compound weight label e.g. "1 মণ 5 কেজি (45 কেজি)" or "2 বস্তা 10 কেজি (110 কেজি)".
 */
export function formatCompoundWeightLabel(
  primaryQty: number,
  primaryUnit: string,
  extraKg = 0,
  bagWeightKg = 50
): string {
  const q = Math.max(0, Number(primaryQty || 0));
  const extra = Math.max(0, Number(extraKg || 0));
  const unitBn = getUnitBanglaName(primaryUnit);
  const { totalKg } = calcCompoundWeight(q, primaryUnit, extra, bagWeightKg);
  if (unitBn === "কেজি" || unitBn === "গ্রাম") {
    return `${q} ${unitBn}`;
  }
  if (extra > 0) {
    return `${q} ${unitBn} ${extra} কেজি (${totalKg} কেজি)`;
  }
  return `${q} ${unitBn} (${totalKg} কেজি)`;
}

/**
 * Calculates accurate line total for Exchange / Multi-Unit rows:
 * - For egg units (খাঁচা / হালি / ডজন / পিস): rate is per-piece (or if user explicitly enters > 50 for khacha/tray, wait: ALWAYS consistent — rate is প্রতি পিস দর for egg units when unit multiplier > 1, OR we clearly label the input "প্রতি পিস দর (৳)" so 1 খাঁচা × 9.55 = 30 × 9.55 = 286.50, 1 হালি × 8.80 = 4 × 8.80 = 35.20, 1 খাঁচা 5 পিস × 9.55 = 35 × 9.55 = 334.25!)
 * - For weight units:
 *   - মণ (+ extra কেজি): rate is প্রতি মণ দর (or if extraKg > 0, total = (mon + extraKg/40) * ratePerMon)
 *   - বস্তা (+ extra কেজি): rate is প্রতি বস্তা দর (if extraKg > 0, total = (bag + extraKg/bagKg) * ratePerBag)
 *   - কেজি: total = kg * ratePerKg
 *   - গ্রাম: total = (gram / 1000) * ratePerKg
 */
export function calcExchangeLineMetrics(params: {
  qty: number;
  unit: string;
  extraQty?: number;
  rate: number;
  bagWeightKg?: number;
  itemName?: string;
}): {
  effectiveBaseQty: number;
  baseUnitLabel: string;
  totalAmount: number;
  displayQtyLabel: string;
  rateLabel: string;
} {
  const qty = Math.max(0, Number(params.qty || 0));
  const extra = Math.max(0, Number(params.extraQty || 0));
  const rate = Math.max(0, Number(params.rate || 0));
  const bagKg = params.bagWeightKg && params.bagWeightKg > 0 ? params.bagWeightKg : 50;
  const u = String(params.unit || "পিস").trim().toLowerCase();

  // Egg units: খাঁচা (30 pcs), ডজন (12 pcs), হালি (4 pcs), পিস (1 pc) -> rate is per-piece!
  if (
    u === "khacha" ||
    u === "tray" ||
    u === "খাঁচা" ||
    u === "ট্রে" ||
    u === "hali" ||
    u === "হালি" ||
    u === "dozen" ||
    u === "dorjon" ||
    u === "ডজন"
  ) {
    const totalPcs = calcCompoundEggPieces(qty, u, extra);
    const totalAmount = Number((totalPcs * rate).toFixed(2));
    return {
      effectiveBaseQty: totalPcs,
      baseUnitLabel: "পিস",
      totalAmount,
      displayQtyLabel: formatCompoundEggLabel(qty, u, extra),
      rateLabel: "প্রতি পিস দর (৳)",
    };
  }

  // Maund (মণ = 40 kg) + optional extra kg -> rate is per মণ (40 kg)!
  if (u === "mon" || u === "maund" || u === "মণ") {
    const { totalKg, totalMon } = calcCompoundWeight(qty, "মণ", extra, bagKg);
    const totalAmount = Number((totalMon * rate).toFixed(2));
    return {
      effectiveBaseQty: totalKg,
      baseUnitLabel: "কেজি",
      totalAmount,
      displayQtyLabel: formatCompoundWeightLabel(qty, "মণ", extra, bagKg),
      rateLabel: "প্রতি মণ দর (৳)",
    };
  }

  // Bag (বস্তা) + optional extra kg -> rate is per বস্তা!
  if (u === "bag" || u === "বস্তা") {
    const { totalKg, totalBags } = calcCompoundWeight(qty, "বস্তা", extra, bagKg);
    const totalAmount = Number((totalBags * rate).toFixed(2));
    return {
      effectiveBaseQty: totalBags,
      baseUnitLabel: "বস্তা",
      totalAmount,
      displayQtyLabel: extra > 0 ? formatCompoundWeightLabel(qty, "বস্তা", extra, bagKg) : `${qty} বস্তা (${totalKg} কেজি)`,
      rateLabel: "প্রতি বস্তা দর (৳)",
    };
  }

  // Kg
  if (u === "kg" || u === "কেজি") {
    const totalAmount = Number((qty * rate).toFixed(2));
    return {
      effectiveBaseQty: qty,
      baseUnitLabel: "কেজি",
      totalAmount,
      displayQtyLabel: `${qty} কেজি`,
      rateLabel: "প্রতি কেজি দর (৳)",
    };
  }

  // Gram
  if (u === "gram" || u === "gm" || u === "গ্রাম") {
    const kg = qty / 1000;
    const totalAmount = Number((kg * rate).toFixed(2));
    return {
      effectiveBaseQty: kg,
      baseUnitLabel: "কেজি",
      totalAmount,
      displayQtyLabel: `${qty} গ্রাম`,
      rateLabel: "প্রতি কেজি দর (৳)",
    };
  }

  // Default: Piece / Bottle / Pack / Custom
  const totalAmount = Number((qty * rate).toFixed(2));
  const bn = getUnitBanglaName(params.unit);
  return {
    effectiveBaseQty: qty,
    baseUnitLabel: bn,
    totalAmount,
    displayQtyLabel: `${qty} ${bn}`,
    rateLabel: `প্রতি ${bn} দর (৳)`,
  };
}

export interface DueInstallmentItem {
  id?: number;
  amount: number;
  paid_amount: number;
  remaining_amount: number;
  start_date: string | null;
  end_date: string;
  status: "PENDING" | "PARTIAL" | "PAID";
  is_overdue: boolean;
  overdue_days: number;
  note?: string;
}

export interface DueScheduleSummary {
  hasSchedule: boolean;
  isOverdue: boolean;
  label: string;
  windowLabel: string;
  overdueDays: number;
  overdueAmount: number;
  nextDueLabel: string;
  pendingInstallmentsCount: number;
  overdueInstallmentsCount: number;
  installments: DueInstallmentItem[];
}

function formatShortDateGb(iso?: string | Date | null): string {
  if (!iso) return "";
  if (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}/.test(iso)) {
    const [y, m, d] = iso.slice(0, 10).split("-");
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString("en-GB");
}

function toLocalMidnightMs(iso?: string | Date | null): number | null {
  if (!iso) return null;
  if (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}/.test(iso)) {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return new Date(y, m - 1, d).getTime();
  }
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return null;
  return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
}

/**
 * Checks whether a customer/supplier due schedule (overall date range and/or step-by-step installments)
 * is currently overdue.
 * - Supports step-by-step installments: e.g., ৳500 due Dec 1-7, next ৳500 due Dec 15-20.
 * - Supports single date range: dueStartDate .. dueEndDate.
 * - Whenever dueAmount > 0 and an unpaid installment end_date < today (or overall end_date < today), marks overdue!
 */
export function checkDueScheduleStatus(params: {
  dueAmount: number;
  dueStartDay?: number | null;
  dueEndDay?: number | null;
  dueStartDate?: string | Date | null;
  dueEndDate?: string | Date | null;
  installments?: DueInstallmentItem[];
  now?: Date;
}): DueScheduleSummary {
  const now = params.now || new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const due = Number(params.dueAmount || 0);
  const rawInstallments = Array.isArray(params.installments) ? params.installments : [];

  // Normalize installment overdue flags against `now`
  const installments: DueInstallmentItem[] = rawInstallments.map((inst) => {
    const amt = Number(inst.amount || 0);
    const paid = Number(inst.paid_amount || 0);
    const rem = Number(Math.max(0, amt - paid).toFixed(2));
    const statusNorm: "PENDING" | "PARTIAL" | "PAID" =
      inst.status === "PAID" || rem <= 0.005 || due <= 0.005
        ? "PAID"
        : paid > 0.005
        ? "PARTIAL"
        : "PENDING";
    const endMid = toLocalMidnightMs(inst.end_date);
    const isOver = Boolean(due > 0 && statusNorm !== "PAID" && endMid !== null && todayMid > endMid);
    const days = isOver && endMid !== null ? Math.max(1, Math.round((todayMid - endMid) / (1000 * 60 * 60 * 24))) : 0;
    return {
      ...inst,
      amount: amt,
      paid_amount: paid,
      remaining_amount: statusNorm === "PAID" ? 0 : rem,
      status: statusNorm,
      is_overdue: isOver,
      overdue_days: days,
    };
  });

  // 1. If step-by-step installments exist, evaluate them first!
  if (installments.length > 0) {
    const pending = installments.filter((i) => i.status !== "PAID");
    const overdueList = pending.filter((i) => i.is_overdue);
    const overdueAmount = Number(
      overdueList.reduce((s, i) => s + i.remaining_amount, 0).toFixed(2)
    );
    const maxOverdueDays = overdueList.reduce((m, i) => Math.max(m, i.overdue_days), 0);

    const activeFocus = overdueList[0] || pending[0] || installments[installments.length - 1];
    const startStr = formatShortDateGb(activeFocus.start_date);
    const endStr = formatShortDateGb(activeFocus.end_date);
    const rangeStr = startStr && endStr && startStr !== endStr ? `${startStr} – ${endStr}` : endStr || startStr;

    const label =
      pending.length > 0
        ? `ধাপ: ৳${activeFocus.remaining_amount.toLocaleString("en-IN")} (${rangeStr})${pending.length > 1 ? ` +${pending.length - 1} ধাপ` : ""}`
        : `সকল ধাপ পরিশোধিত (${installments.length} ধাপ)`;

    return {
      hasSchedule: true,
      isOverdue: due > 0 && overdueList.length > 0,
      label,
      windowLabel: label,
      overdueDays: maxOverdueDays,
      overdueAmount,
      nextDueLabel: rangeStr,
      pendingInstallmentsCount: pending.length,
      overdueInstallmentsCount: overdueList.length,
      installments,
    };
  }

  // 2. Overall Date Range (Start Date – End Date)
  if (params.dueStartDate || params.dueEndDate) {
    const startStr = formatShortDateGb(params.dueStartDate);
    const endStr = formatShortDateGb(params.dueEndDate);
    const endMid = toLocalMidnightMs(params.dueEndDate || params.dueStartDate);
    const isOverdue = Boolean(due > 0 && endMid !== null && todayMid > endMid);
    const overdueDays =
      isOverdue && endMid !== null
        ? Math.max(1, Math.round((todayMid - endMid) / (1000 * 60 * 60 * 24)))
        : 0;
    const label =
      startStr && endStr && startStr !== endStr
        ? `${startStr} – ${endStr}`
        : endStr || startStr;
    return {
      hasSchedule: Boolean(label),
      isOverdue,
      label,
      windowLabel: label,
      overdueDays,
      overdueAmount: isOverdue ? due : 0,
      nextDueLabel: endStr || startStr,
      pendingInstallmentsCount: due > 0 && label ? 1 : 0,
      overdueInstallmentsCount: isOverdue ? 1 : 0,
      installments: [],
    };
  }

  return {
    hasSchedule: false,
    isOverdue: false,
    label: "",
    windowLabel: "",
    overdueDays: 0,
    overdueAmount: 0,
    nextDueLabel: "",
    pendingInstallmentsCount: 0,
    overdueInstallmentsCount: 0,
    installments: [],
  };
}
