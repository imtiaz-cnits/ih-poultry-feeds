"use client";

import React from "react";
import { CalendarRange, Plus, Trash2, CheckCircle2, Clock, AlertTriangle } from "lucide-react";
import { CustomDateRangePicker } from "@/components/ui/date-range-picker";
import { formatBdCurrency } from "@/lib/utils";

export interface EditableDueInstallment {
  id?: number;
  amount: string;
  paid_amount?: number;
  start_date: string;
  end_date: string;
  status: "PENDING" | "PARTIAL" | "PAID";
  note?: string;
}

interface DueScheduleEditorProps {
  totalDue: number;
  startDate: string;
  endDate: string;
  onDateRangeChange: (startDate: string, endDate: string) => void;
  installments: EditableDueInstallment[];
  onInstallmentsChange: (next: EditableDueInstallment[]) => void;
  partyLabel?: string;
}

function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export function DueScheduleEditor({
  totalDue,
  startDate,
  endDate,
  onDateRangeChange,
  installments,
  onInstallmentsChange,
  partyLabel = "বকেয়া",
}: DueScheduleEditorProps) {
  const scheduledTotal = installments.reduce(
    (s, inst) => s + (parseFloat(inst.amount || "0") || 0),
    0
  );
  const unscheduledRem = Number(Math.max(0, totalDue - scheduledTotal).toFixed(2));

  const handleAddStep = () => {
    const today = getLocalTodayIso();
    const lastEnd = installments.length > 0 ? installments[installments.length - 1].end_date : "";
    const suggestedStart = lastEnd ? addDaysIso(lastEnd, 1) : today;
    const suggestedEnd = addDaysIso(suggestedStart, 6);
    const suggestedAmt =
      unscheduledRem > 0 ? String(unscheduledRem) : totalDue > 0 && installments.length === 0 ? String(totalDue) : "";
    onInstallmentsChange([
      ...installments,
      {
        amount: suggestedAmt,
        paid_amount: 0,
        start_date: suggestedStart,
        end_date: suggestedEnd,
        status: "PENDING",
        note: `ধাপ ${installments.length + 1}`,
      },
    ]);
  };

  const handleUpdateStep = (idx: number, patch: Partial<EditableDueInstallment>) => {
    onInstallmentsChange(
      installments.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveStep = (idx: number) => {
    onInstallmentsChange(installments.filter((_, i) => i !== idx));
  };

  const handleResetAll = () => {
    onDateRangeChange("", "");
    onInstallmentsChange([]);
  };

  return (
    <div className="rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/40 dark:bg-amber-950/15 p-3 space-y-3 min-w-0 overflow-x-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[11px] font-black text-[#1e3a5f] dark:text-sky-300 flex items-center gap-1.5 min-w-0">
          <CalendarRange className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span className="truncate">বিল পরিশোধের তারিখ রেঞ্জ ও ধাপে ধাপে শিডিউল</span>
        </span>
        {(startDate || endDate || installments.length > 0) && (
          <button
            type="button"
            onClick={handleResetAll}
            className="text-[10.5px] font-bold text-rose-600 hover:underline cursor-pointer shrink-0"
          >
            সব রিসেট
          </button>
        )}
      </div>

      {/* Main Single Date Range (when full due is scheduled together) */}
      <div className="space-y-1">
        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
          মোট {partyLabel} পরিশোধের তারিখ রেঞ্জ (Start Date – End Date)
        </label>
        <CustomDateRangePicker
          startDate={startDate}
          endDate={endDate}
          onChange={onDateRangeChange}
          placeholder="শুরুর তারিখ – শেষ তারিখ নির্বাচন করুন"
        />
      </div>

      {/* Step-by-step Installment Schedules (ধাপে ধাপে পরিশোধ — e.g. 500 + 500) */}
      <div className="pt-2 border-t border-amber-200/80 dark:border-amber-900/40 space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <span className="text-[11px] font-black text-slate-800 dark:text-slate-200 block">
              ধাপে ধাপে পরিশোধের শিডিউল (কিস্তি / আংশিক)
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">
              মোট {partyLabel}: <strong className="font-mono text-slate-700 dark:text-slate-200">{formatBdCurrency(totalDue)}</strong>
              {installments.length > 0 && (
                <>
                  {" "}• শিডিউলকৃত: <strong className="font-mono text-[#1e3a5f] dark:text-sky-300">{formatBdCurrency(scheduledTotal)}</strong>
                  {unscheduledRem > 0 && (
                    <> • অবশিষ্ট: <strong className="font-mono text-amber-700 dark:text-amber-400">{formatBdCurrency(unscheduledRem)}</strong></>
                  )}
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={handleAddStep}
            className="h-7 px-2.5 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 shadow-2xs"
          >
            <Plus className="w-3 h-3 text-amber-300" />
            <span>+ ধাপ যোগ করুন</span>
          </button>
        </div>

        {installments.length === 0 ? (
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 bg-white/70 dark:bg-slate-900/40 rounded-lg px-2.5 py-2 border border-dashed border-amber-300/70 dark:border-amber-800/50 m-0">
            ধাপে ধাপে টাকা দেওয়ার তারিখ সেট করতে চাইলে &ldquo;+ ধাপ যোগ করুন&rdquo; বাটনে ক্লিক করুন (যেমন: ৫০০ টাকা ১–৭ তারিখ, বাকি ৫০০ টাকা ১৫–২০ তারিখ)।
          </p>
        ) : (
          <div className="space-y-2">
            {installments.map((inst, idx) => {
              const todayIso = getLocalTodayIso();
              const isPaid = inst.status === "PAID";
              const isOverdue = !isPaid && Boolean(inst.end_date) && todayIso > inst.end_date;

              return (
                <div
                  key={idx}
                  className={`p-2.5 rounded-xl border space-y-2 min-w-0 ${
                    isPaid
                      ? "bg-sky-50/70 dark:bg-sky-950/20 border-sky-200 dark:border-sky-800"
                      : isOverdue
                      ? "bg-rose-50/70 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800"
                      : "bg-white dark:bg-[#0f172a] border-[#cbd5e1] dark:border-[#334155]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-[#1e3a5f] text-white text-[10px] font-black">
                        ধাপ #{idx + 1}
                      </span>
                      {isPaid ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-100 text-[#1e3a5f] text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" /> পরিশোধিত
                        </span>
                      ) : isOverdue ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                          <AlertTriangle className="w-3 h-3" /> মেয়াদ উত্তীর্ণ!
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                          <Clock className="w-3 h-3" /> বকেয়া
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateStep(idx, {
                            status: isPaid ? "PENDING" : "PAID",
                            paid_amount: isPaid ? 0 : parseFloat(inst.amount || "0") || 0,
                          })
                        }
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer border ${
                          isPaid
                            ? "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                            : "border-sky-300 bg-sky-50 text-[#1e3a5f] hover:bg-sky-100"
                        }`}
                      >
                        {isPaid ? "বাকি করুন" : "পেইড মার্ক"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveStep(idx)}
                        className="w-6 h-6 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer"
                        title="ধাপ মুছুন"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <div className="sm:col-span-4 space-y-0.5">
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block">
                        টাকার পরিমাণ (৳) *
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="যেমন: 500"
                        value={inst.amount}
                        onChange={(e) => handleUpdateStep(idx, { amount: e.target.value })}
                        className="w-full h-[38px] px-2.5 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl font-mono font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-8 space-y-0.5 min-w-0">
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block">
                        পরিশোধের তারিখ রেঞ্জ *
                      </label>
                      <CustomDateRangePicker
                        startDate={inst.start_date}
                        endDate={inst.end_date}
                        onChange={(s, e) =>
                          handleUpdateStep(idx, { start_date: s, end_date: e })
                        }
                        placeholder="তারিখ রেঞ্জ বাছুন"
                        triggerClassName="min-h-[38px] h-[38px]"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
