"use client";

import { useEffect, useState } from "react";
import {
  BookOpenCheck,
  Printer,
  Plus,
  Wallet,
  Egg,
  ArrowDownLeft,
  ArrowUpRight,
  X,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { formatBdCurrency } from "@/lib/utils";
import { CustomDatePicker, CustomSelect, useToast, PageSkeleton } from "@/components/ui";
import { BRAND } from "@/lib/brand";

export default function DailyCollectionPage() {
  const { toast } = useToast();
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  // Quick Collection Modal
  const [isCollectionOpen, setIsCollectionOpen] = useState(false);
  const [colCustomerId, setColCustomerId] = useState("");
  const [colAmount, setColAmount] = useState("");
  const [colMethod, setColMethod] = useState("Cash");
  const [colNote, setColNote] = useState("");

  // Quick Expense Modal
  const [isExpenseOpen, setIsExpenseOpen] = useState(false);
  const [expTypeId, setExpTypeId] = useState("");
  const [expDetails, setExpDetails] = useState("");
  const [expAmount, setExpAmount] = useState("");

  const [submitting, setSubmitting] = useState(false);

  const loadData = async (targetDate = date) => {
    try {
      setLoading(true);
      const res = await fetch(`/api/daily-collection?date=${targetDate}`, { cache: "no-store" });
      const json = await res.json();
      if (json.status === "success") {
        setData(json.data);
        if (!expTypeId && json.data?.expense_types?.length > 0) {
          setExpTypeId(String(json.data.expense_types[0].id));
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "ডাটা লোড ব্যর্থ হয়েছে", "ত্রুটি");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(date);
  }, [date]);

  const handleQuickCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!colCustomerId || Number(colAmount || 0) <= 0) {
      toast.error("কাস্টমার এবং সঠিক টাকা দিন", "সতর্কতা");
      return;
    }
    try {
      setSubmitting(true);
      const res = await fetch("/api/customers/due-collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: Number(colCustomerId),
          paid_amount: Number(colAmount),
          discount_amount: 0,
          payment_method: colMethod,
          due_collection_date: date,
          note: colNote || "ডেইলি কালেকশন",
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success("কাস্টমার কালেকশন সফলভাবে যুক্ত হয়েছে!", "সফল");
        setIsCollectionOpen(false);
        setColAmount("");
        setColNote("");
        await loadData(date);
      } else {
        toast.error(json.message || "সংরক্ষণ ব্যর্থ", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTypeId || Number(expAmount || 0) <= 0) {
      toast.error("খরচের খাত এবং সঠিক টাকা দিন", "সতর্কতা");
      return;
    }
    try {
      setSubmitting(true);
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expense_type_id: Number(expTypeId),
          expense_amount: Number(expAmount),
          expense_details: expDetails || "দৈনিক নগদ খরচ",
          date,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success("দৈনিক খরচ সফলভাবে যুক্ত হয়েছে!", "সফল");
        setIsExpenseOpen(false);
        setExpDetails("");
        setExpAmount("");
        await loadData(date);
      } else {
        toast.error(json.message || "সংরক্ষণ ব্যর্থ", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !data) return <PageSkeleton />;

  const eggRows = data?.egg_sales || [];
  const colRows = data?.collections || [];
  const expRows = data?.expenses || [];
  const maxRows = Math.max(eggRows.length, colRows.length, expRows.length, 6);
  const summary = data?.summary || {};
  const formattedDateDisplay = date.split("-").reverse().join("/");

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-[#111827] p-4 rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400 border border-amber-200 flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-black text-slate-800 dark:text-white m-0 leading-tight">
              ডেইলি কালেকশন খাতা ({data?.weekday_bn || ""} — {formattedDateDisplay})
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              একই শিট-এ প্রতিদিনের ডিম বিক্রয়, কাস্টমার/খাদ্য কালেকশন এবং নগদ খরচের পূর্ণাঙ্গ হিসাব
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-40">
            <CustomDatePicker value={date} onChange={setDate} />
          </div>
          <button
            type="button"
            onClick={() => setIsCollectionOpen(true)}
            className="h-[38px] px-3.5 rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-amber-300" />
            <span>দ্রুত কালেকশন</span>
          </button>
          <button
            type="button"
            onClick={() => setIsExpenseOpen(true)}
            className="h-[38px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>দ্রুত খরচ</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-[38px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>খাতা প্রিন্ট</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#111827] p-3.5 rounded-2xl border border-[#d6d0c4] dark:border-[#263449]">
          <div className="flex justify-between text-xs font-bold text-slate-500">
            <span>ডিম বিক্রয় (মোট)</span>
            <Egg className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-lg font-black text-amber-700 dark:text-amber-400 mt-1">
            {formatBdCurrency(summary.total_egg_sale_amount || 0)}
          </div>
          <div className="text-[10.5px] text-slate-400">নগদ: {formatBdCurrency(summary.total_egg_cash || 0)}</div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-3.5 rounded-2xl border border-[#d6d0c4] dark:border-[#263449]">
          <div className="flex justify-between text-xs font-bold text-slate-500">
            <span>মোট কালেকশন</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-lg font-black text-emerald-700 dark:text-emerald-400 mt-1">
            {formatBdCurrency(summary.total_collections || 0)}
          </div>
          <div className="text-[10.5px] text-slate-400">বকেয়া আদায় + নগদ খাদ্য + গাড়ি ভাড়া</div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-3.5 rounded-2xl border border-[#d6d0c4] dark:border-[#263449]">
          <div className="flex justify-between text-xs font-bold text-slate-500">
            <span>মোট দৈনিক খরচ</span>
            <ArrowUpRight className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-lg font-black text-rose-600 dark:text-rose-400 mt-1">
            {formatBdCurrency(summary.total_expenses || 0)}
          </div>
          <div className="text-[10.5px] text-slate-400">দোকান + গাড়ি + লোডিং খরচ</div>
        </div>

        <div className="bg-gradient-to-br from-[#132642] to-[#1e3a5f] p-3.5 rounded-2xl border border-amber-400/40 text-white">
          <div className="flex justify-between text-xs font-bold text-amber-300">
            <span>হাতে নগদ (Net Cash)</span>
            <Wallet className="w-4 h-4 text-amber-300" />
          </div>
          <div className="text-lg font-black mt-1">{formatBdCurrency(summary.net_cash_in_hand || 0)}</div>
          <div className="text-[10.5px] text-slate-200/80">মোট জমা − মোট খরচ</div>
        </div>
      </div>

      {/* Exact 4-Column Register Sheet (Matching Reference Notebook Format!) */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl border-2 border-[#1e3a5f]/30 dark:border-[#263449] shadow-sm overflow-hidden p-4 sm:p-6 print:border-2 print:border-black print:shadow-none">
        {/* Sheet Heading */}
        <div className="text-center pb-3 mb-4 border-b-2 border-[#1e3a5f] dark:border-amber-400/50">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{BRAND.NAME_BN} ({BRAND.NAME_EN})</div>
          <div className="text-sm font-black text-slate-700 dark:text-slate-200 mt-0.5">{formattedDateDisplay} ইং</div>
          <h2 className="text-lg sm:text-xl font-black text-[#1e3a5f] dark:text-amber-300 mt-0.5">
            &ldquo;{data?.weekday_bn || ""} ডেইলি কালেকশন&rdquo;
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse border border-[#1e3a5f]">
            <thead>
              <tr className="table-header-brand text-center">
                <th className="border border-[#1e3a5f] p-2.5 w-[12%]">ডিম</th>
                <th className="border border-[#1e3a5f] p-2.5 w-[20%]">টাকা / ক্রেতা</th>
                <th className="border border-[#1e3a5f] p-2.5 w-[42%]">কালেকশন (কাস্টমার ও নগদ খাদ্য)</th>
                <th className="border border-[#1e3a5f] p-2.5 w-[26%]">খরচ</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: maxRows }).map((_, idx) => {
                const eg = eggRows[idx];
                const cl = colRows[idx];
                const ex = expRows[idx];
                return (
                  <tr key={idx} className="border-b border-slate-200 dark:border-slate-700">
                    <td className="border-r border-[#1e3a5f]/40 p-2 text-center font-bold">
                      {eg ? eg.qty_label : ""}
                    </td>
                    <td className="border-r border-[#1e3a5f]/40 p-2 font-semibold">
                      {eg ? (
                        <div className="flex justify-between gap-1">
                          <span className="truncate">{eg.party_or_cash}</span>
                          {!eg.is_due && <span className="font-mono font-bold">{eg.amount.toLocaleString()}/=</span>}
                        </div>
                      ) : (
                        ""
                      )}
                    </td>
                    <td className="border-r border-[#1e3a5f]/40 p-2 font-semibold">
                      {cl ? (
                        <div className="flex items-center justify-between gap-2">
                          <span>
                            {cl.label}{" "}
                            <span className="text-[10px] text-slate-400">({cl.payment_method})</span>
                          </span>
                          <span className="font-mono font-black text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            = {cl.amount.toLocaleString()}/-
                          </span>
                        </div>
                      ) : (
                        ""
                      )}
                    </td>
                    <td className="p-2 font-semibold">
                      {ex ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">{ex.label}</span>
                          <span className="font-mono font-black text-rose-600 dark:text-rose-400 whitespace-nowrap">
                            = {ex.amount.toLocaleString()}/=
                          </span>
                        </div>
                      ) : (
                        ""
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-[#faf7f2] dark:bg-slate-800 font-black border-t-2 border-[#1e3a5f]">
                <td className="border border-[#1e3a5f] p-2.5 text-center">মোট ডিম</td>
                <td className="border border-[#1e3a5f] p-2.5 text-right font-mono text-amber-800 dark:text-amber-300">
                  {formatBdCurrency(summary.total_egg_sale_amount || 0)}
                </td>
                <td className="border border-[#1e3a5f] p-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">
                  মোট কালেকশন: {formatBdCurrency(summary.total_collections || 0)}
                </td>
                <td className="border border-[#1e3a5f] p-2.5 text-right font-mono text-rose-700 dark:text-rose-400">
                  মোট খরচ: {formatBdCurrency(summary.total_expenses || 0)}
                </td>
              </tr>
              <tr className="bg-[#1e3a5f]/10 dark:bg-slate-900 font-black">
                <td colSpan={4} className="border border-[#1e3a5f] p-2.5 text-right text-sm text-[#1e3a5f] dark:text-amber-300">
                  সর্বমোট নগদ জমা ({formatBdCurrency(summary.total_cash_in || 0)}) − মোট খরচ ({formatBdCurrency(summary.total_expenses || 0)}) = হাতে নগদ:{" "}
                  <span className="font-mono underline">{formatBdCurrency(summary.net_cash_in_hand || 0)}</span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Modal: Quick Collection */}
      {isCollectionOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-md shadow-2xl border border-[#d6d0c4] overflow-hidden">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-black m-0">দ্রুত কাস্টমার কালেকশন এন্ট্রি</h3>
              <button type="button" onClick={() => setIsCollectionOpen(false)} className="w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleQuickCollection} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">কাস্টমার নির্বাচন করুন *</label>
                <CustomSelect
                  value={colCustomerId}
                  onChange={(v) => setColCustomerId(String(v))}
                  options={(data?.customers || []).map((c: any) => ({
                    value: String(c.id),
                    label: c.name,
                    subLabel: c.mobile,
                    badge: c.due > 0 ? `বাকি: ${formatBdCurrency(c.due)}` : undefined,
                  }))}
                  placeholder="কাস্টমার বেছে নিন"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">জমার টাকা (৳) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={colAmount}
                    onChange={(e) => setColAmount(e.target.value)}
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">মাধ্যম</label>
                  <CustomSelect
                    value={colMethod}
                    onChange={(v) => setColMethod(String(v))}
                    options={[
                      { value: "Cash", label: "নগদ (Cash)" },
                      { value: "Bank", label: "ব্যাংক জমা" },
                      { value: "bKash", label: "বিকাশ" },
                      { value: "Nagad", label: "নগদ MFS" },
                    ]}
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">নোট</label>
                <input
                  type="text"
                  value={colNote}
                  onChange={(e) => setColNote(e.target.value)}
                  placeholder="যেমন: ব্যাংক জমা / নগদ কালেকশন"
                  className="w-full h-[38px] px-3 rounded-xl border border-[#d6d0c4]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsCollectionOpen(false)} className="h-[38px] px-4 rounded-xl bg-red-600 text-white font-bold cursor-pointer">
                  বাতিল
                </button>
                <button type="submit" disabled={submitting} className="h-[38px] px-5 rounded-xl bg-[#1e3a5f] text-white font-bold flex items-center gap-1 cursor-pointer">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-amber-300" />}
                  <span>কালেকশন সংরক্ষণ</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Quick Daily Expense */}
      {isExpenseOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-md shadow-2xl border border-[#d6d0c4] overflow-hidden">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-black m-0">দ্রুত দৈনিক খরচ এন্ট্রি</h3>
              <button type="button" onClick={() => setIsExpenseOpen(false)} className="w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleQuickExpense} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">খরচের খাত *</label>
                <CustomSelect
                  value={expTypeId}
                  onChange={(v) => setExpTypeId(String(v))}
                  options={(data?.expense_types || []).map((t: any) => ({
                    value: String(t.id),
                    label: t.type_name,
                  }))}
                />
              </div>
              <div>
                <label className="block font-bold mb-1">বিবরণ (যেমন: দড়ি / ইমরান / রাশেদ) *</label>
                <input
                  type="text"
                  required
                  value={expDetails}
                  onChange={(e) => setExpDetails(e.target.value)}
                  placeholder="যেমন: দড়ি ৪০/= বা ইমরান লোডার"
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">টাকা (৳) *</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] font-mono font-bold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsExpenseOpen(false)} className="h-[38px] px-4 rounded-xl bg-red-600 text-white font-bold cursor-pointer">
                  বাতিল
                </button>
                <button type="submit" disabled={submitting} className="h-[38px] px-5 rounded-xl bg-rose-600 text-white font-bold cursor-pointer">
                  খরচ সংরক্ষণ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
