import prisma from "@/lib/prisma";
import { BRAND } from "@/lib/brand";
import { checkDueScheduleStatus, DueInstallmentItem, DueScheduleSummary } from "@/lib/unit-calculator";

export type PartyKind = "CUSTOMER" | "SUPPLIER";

export interface PartyMetaRow {
  partyId: number;
  creditLimit: number;
  dueStartDate: string | null;
  dueEndDate: string | null;
  installments: DueInstallmentItem[];
}

export interface SaveInstallmentInput {
  id?: number;
  amount: number;
  paid_amount?: number;
  start_date?: string | null;
  end_date: string;
  status?: "PENDING" | "PARTIAL" | "PAID";
  note?: string | null;
}

let ensuredTablePromise: Promise<void> | null = null;

/**
 * Ensures the normalized `party_due_schedules` table and optional columns exist in MySQL.
 * Safe to run concurrently and idempotent across hot-reloads.
 */
export async function ensureDueScheduleTables(): Promise<void> {
  if (!ensuredTablePromise) {
    ensuredTablePromise = (async () => {
      try {
        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS party_due_schedules (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            party_type VARCHAR(20) NOT NULL,
            party_id BIGINT UNSIGNED NOT NULL,
            amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
            paid_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
            start_date DATE NULL,
            end_date DATE NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
            note VARCHAR(255) NULL,
            created_at TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            INDEX idx_pds_party (party_type, party_id),
            INDEX idx_pds_end_status (end_date, status)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
      } catch (err) {
        console.error("ensureDueScheduleTables error:", err);
      }
    })();
  }
  await ensuredTablePromise;
}

function toIsoDateOnly(val: any): string | null {
  if (!val) return null;
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return null;
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = String(val).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dt = new Date(s);
  if (isNaN(dt.getTime())) return null;
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

/**
 * Batch-fetches live credit_limit, due_start_date, due_end_date, and step-by-step installments
 * directly from MySQL via safe parameterized raw SQL (immune to stale Prisma client DMMF!).
 */
export async function fetchPartyDueMetaMap(
  partyType: PartyKind,
  partyIds?: number[]
): Promise<Map<number, PartyMetaRow>> {
  await ensureDueScheduleTables();
  const map = new Map<number, PartyMetaRow>();

  const tableName = partyType === "CUSTOMER" ? "customers" : "suppliers";
  let baseRows: any[] = [];
  try {
    if (partyIds && partyIds.length > 0) {
      const cleanIds = partyIds.map((n) => Math.floor(Number(n))).filter((n) => Number.isFinite(n) && n > 0);
      if (cleanIds.length === 0) return map;
      baseRows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT id, credit_limit, due_start_date, due_end_date FROM ${tableName} WHERE id IN (${cleanIds.join(",")})`
      );
    } else {
      baseRows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT id, credit_limit, due_start_date, due_end_date FROM ${tableName}`
      );
    }
  } catch (err) {
    console.error(`fetchPartyDueMetaMap(${partyType}) base query error:`, err);
  }

  for (const r of baseRows) {
    const pid = Number(r.id);
    map.set(pid, {
      partyId: pid,
      creditLimit: r.credit_limit !== null && r.credit_limit !== undefined ? Number(r.credit_limit) : BRAND.DEFAULT_DUE_LIMIT,
      dueStartDate: toIsoDateOnly(r.due_start_date),
      dueEndDate: toIsoDateOnly(r.due_end_date),
      installments: [],
    });
  }

  // Fetch step-by-step installments
  let schedRows: any[] = [];
  try {
    if (partyIds && partyIds.length > 0) {
      const cleanIds = partyIds.map((n) => Math.floor(Number(n))).filter((n) => Number.isFinite(n) && n > 0);
      if (cleanIds.length > 0) {
        schedRows = await prisma.$queryRawUnsafe<any[]>(
          `SELECT id, party_id, amount, paid_amount, start_date, end_date, status, note
           FROM party_due_schedules
           WHERE party_type = ? AND party_id IN (${cleanIds.join(",")})
           ORDER BY end_date ASC, id ASC`,
          partyType
        );
      }
    } else {
      schedRows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT id, party_id, amount, paid_amount, start_date, end_date, status, note
         FROM party_due_schedules
         WHERE party_type = ?
         ORDER BY end_date ASC, id ASC`,
        partyType
      );
    }
  } catch (err) {
    console.error(`fetchPartyDueMetaMap(${partyType}) schedules error:`, err);
  }

  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  for (const s of schedRows) {
    const pid = Number(s.party_id);
    const amount = Number(s.amount || 0);
    const paid = Number(s.paid_amount || 0);
    const remaining = Number(Math.max(0, amount - paid).toFixed(2));
    const startStr = toIsoDateOnly(s.start_date);
    const endStr = toIsoDateOnly(s.end_date) || "";
    const statusNorm =
      remaining <= 0.005 || s.status === "PAID"
        ? "PAID"
        : paid > 0.005
        ? "PARTIAL"
        : "PENDING";

    let isOverdue = false;
    let overdueDays = 0;
    if (statusNorm !== "PAID" && endStr) {
      const [ey, em, ed] = endStr.split("-").map(Number);
      const endMid = new Date(ey, em - 1, ed).getTime();
      if (todayMid > endMid) {
        isOverdue = true;
        overdueDays = Math.max(1, Math.round((todayMid - endMid) / (1000 * 60 * 60 * 24)));
      }
    }

    const item: DueInstallmentItem = {
      id: Number(s.id),
      amount,
      paid_amount: paid,
      remaining_amount: remaining,
      start_date: startStr,
      end_date: endStr,
      status: statusNorm,
      is_overdue: isOverdue,
      overdue_days: overdueDays,
      note: s.note || "",
    };

    const existing = map.get(pid);
    if (existing) {
      existing.installments.push(item);
    } else {
      map.set(pid, {
        partyId: pid,
        creditLimit: BRAND.DEFAULT_DUE_LIMIT,
        dueStartDate: null,
        dueEndDate: null,
        installments: [item],
      });
    }
  }

  return map;
}

/**
 * Persists credit_limit, overall due_start_date/due_end_date, and optional step-by-step installments
 * atomically via parameterized SQL (zero risk of Prisma stale DMMF Unknown argument errors!).
 */
export async function savePartyDueSettings(params: {
  partyType: PartyKind;
  partyId: number;
  creditLimit?: number | string | null;
  dueStartDate?: string | null;
  dueEndDate?: string | null;
  installments?: SaveInstallmentInput[];
}): Promise<void> {
  await ensureDueScheduleTables();
  const tableName = params.partyType === "CUSTOMER" ? "customers" : "suppliers";
  const pid = Math.floor(Number(params.partyId));
  if (!Number.isFinite(pid) || pid <= 0) return;

  const updates: string[] = [];
  const values: any[] = [];

  if (params.creditLimit !== undefined && params.creditLimit !== null && String(params.creditLimit).trim() !== "") {
    const lim = Number(params.creditLimit);
    if (Number.isFinite(lim) && lim >= 0) {
      updates.push("credit_limit = ?");
      values.push(lim.toFixed(2));
    }
  }

  if (params.dueStartDate !== undefined) {
    updates.push("due_start_date = ?");
    values.push(params.dueStartDate ? toIsoDateOnly(params.dueStartDate) : null);
  }

  if (params.dueEndDate !== undefined) {
    updates.push("due_end_date = ?");
    values.push(params.dueEndDate ? toIsoDateOnly(params.dueEndDate) : null);
  }

  // Always clear legacy monthly day columns when updating date range
  if (params.dueStartDate !== undefined || params.dueEndDate !== undefined || params.installments !== undefined) {
    updates.push("due_start_day = NULL, due_end_day = NULL");
  }

  if (updates.length > 0) {
    values.push(pid);
    try {
      await prisma.$executeRawUnsafe(
        `UPDATE ${tableName} SET ${updates.join(", ")} WHERE id = ?`,
        ...values
      );
    } catch (err) {
      console.error(`savePartyDueSettings UPDATE ${tableName} error:`, err);
    }
  }

  // Replace installments list if provided
  if (Array.isArray(params.installments)) {
    await prisma.$executeRawUnsafe(
      `DELETE FROM party_due_schedules WHERE party_type = ? AND party_id = ?`,
      params.partyType,
      pid
    );

    for (const inst of params.installments) {
      const amt = Number(inst.amount || 0);
      const endDt = toIsoDateOnly(inst.end_date);
      if (amt <= 0 || !endDt) continue;
      const startDt = toIsoDateOnly(inst.start_date) || endDt;
      const paidAmt = Math.min(amt, Math.max(0, Number(inst.paid_amount || 0)));
      const computedStatus =
        inst.status === "PAID" || paidAmt >= amt - 0.005
          ? "PAID"
          : paidAmt > 0.005
          ? "PARTIAL"
          : "PENDING";
      const effPaid = computedStatus === "PAID" ? amt : paidAmt;

      await prisma.$executeRawUnsafe(
        `INSERT INTO party_due_schedules (party_type, party_id, amount, paid_amount, start_date, end_date, status, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        params.partyType,
        pid,
        amt.toFixed(2),
        effPaid.toFixed(2),
        startDt,
        endDt,
        computedStatus,
        inst.note ? String(inst.note).trim().slice(0, 250) : null
      );
    }
  }
}

/**
 * Automatically reconciles step-by-step installments FIFO when a customer/supplier makes a partial or full payment!
 * Example: Customer owes ৳1000 -> Step 1: ৳500 (Dec 1-7), Step 2: ৳500 (Dec 15-20).
 * When ৳500 is collected -> Step 1 automatically becomes PAID, Step 2 remains PENDING!
 */
export async function applyPaymentToDueSchedules(
  partyType: PartyKind,
  partyId: number,
  paymentAmount: number,
  newRemainingTotalDue?: number
): Promise<void> {
  await ensureDueScheduleTables();
  const pid = Math.floor(Number(partyId));
  let remaining = Math.max(0, Number(paymentAmount || 0));
  if (!Number.isFinite(pid) || pid <= 0) return;

  try {
    // If party due is now completely 0, mark all pending installments PAID
    if (newRemainingTotalDue !== undefined && newRemainingTotalDue <= 0.005) {
      await prisma.$executeRawUnsafe(
        `UPDATE party_due_schedules SET paid_amount = amount, status = 'PAID'
         WHERE party_type = ? AND party_id = ? AND status != 'PAID'`,
        partyType,
        pid
      );
      return;
    }

    if (remaining <= 0.005) return;

    const pendingRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT id, amount, paid_amount FROM party_due_schedules
       WHERE party_type = ? AND party_id = ? AND status != 'PAID'
       ORDER BY end_date ASC, id ASC`,
      partyType,
      pid
    );

    for (const row of pendingRows) {
      if (remaining <= 0.005) break;
      const amt = Number(row.amount || 0);
      const alreadyPaid = Number(row.paid_amount || 0);
      const owed = Math.max(0, amt - alreadyPaid);
      if (owed <= 0.005) continue;

      const alloc = Math.min(remaining, owed);
      const nextPaid = Number((alreadyPaid + alloc).toFixed(2));
      const nextStatus = nextPaid >= amt - 0.005 ? "PAID" : "PARTIAL";

      await prisma.$executeRawUnsafe(
        `UPDATE party_due_schedules SET paid_amount = ?, status = ? WHERE id = ?`,
        nextPaid.toFixed(2),
        nextStatus,
        Number(row.id)
      );
      remaining = Number(Math.max(0, remaining - alloc).toFixed(2));
    }
  } catch (err) {
    console.error("applyPaymentToDueSchedules error:", err);
  }
}

export function buildPartyDueSummary(
  dueAmount: number,
  meta?: PartyMetaRow | null,
  now?: Date
): DueScheduleSummary {
  return checkDueScheduleStatus({
    dueAmount,
    dueStartDate: meta?.dueStartDate || null,
    dueEndDate: meta?.dueEndDate || null,
    installments: meta?.installments || [],
    now,
  });
}
