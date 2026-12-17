"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
  Edit2,
  Trash2,
  History,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Eye,
} from "lucide-react";
import { formatBdCurrency } from "@/lib/utils";
import {
  CustomDatePicker,
  CustomSelect,
  useToast,
  PageSkeleton,
  DeleteConfirmModal,
} from "@/components/ui";
import { BRAND } from "@/lib/brand";
import { BrandPrintLogo, BrandWatermark } from "@/components/brand-print-logo";
import { SharePrintButton } from "@/components/share-print-button";

const COLLECTION_CATEGORIES = [
  { value: "ডিম", label: "ডিম (Egg)" },
  { value: "খাদ্য", label: "খাদ্য (Feed)" },
  { value: "বাচ্চা", label: "বাচ্চা (Chicks)" },
  { value: "ঔষধ", label: "ঔষধ (Medicine)" },
  { value: "মুরগি", label: "মুরগি (Chicken)" },
  { value: "ট্রে", label: "ট্রে (Tray)" },
];

const PAYMENT_METHODS = [
  { value: "Cash", label: "নগদ (Cash)" },
  { value: "Bank", label: "ব্যাংক জমা" },
  { value: "bKash", label: "বিকাশ" },
  { value: "Nagad", label: "নগদ MFS" },
];

interface DailyEntry {
  id: string;
  raw_id: number;
  entry_type:
    | "DUE_COLLECTION"
    | "CASH_SALE"
    | "VEHICLE_FARE"
    | "GENERAL_EXPENSE"
    | "VEHICLE_EXPENSE"
    | "TRIP_EXPENSE";
  editable: boolean;
  deletable: boolean;
  category: string;
  name: string;
  note: string;
  payment_method: string;
  amount: number;
  bill_amount?: number | null;
  discount_amount?: number;
  expense_amount: number;
  previous_due: number | null;
  remaining_due: number | null;
  current_profile_due?: number | null;
  is_public_customer?: boolean;
  customer_id: number | null;
  expense_type_id: number | null;
  ref_no: string;
  created_at?: string | null;
}

interface HistoryDay {
  date: string;
  weekday_bn: string;
  total_collection: number;
  total_expense: number;
  net_cash: number;
  entry_count: number;
}

function getLocalToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function shiftDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export default function DailyCollectionPage() {
  const { toast } = useToast();
  const [date, setDate] = useState(getLocalToday);
  const [activeView, setActiveView] = useState<"sheet" | "history">("sheet");
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [data, setData] = useState<any>(null);

  // Quick Collection Modal (Add or Edit)
  const [isCollectionOpen, setIsCollectionOpen] = useState(false);
  const [editingCollection, setEditingCollection] = useState<DailyEntry | null>(null);
  const [colCategory, setColCategory] = useState("খাদ্য");
  const [colCustomerId, setColCustomerId] = useState("");
  const [colAmount, setColAmount] = useState("");
  const [colMethod, setColMethod] = useState("Cash");
  const [colNote, setColNote] = useState("");

  // Quick Expense Modal (Add or Edit)
  const [isExpenseOpen, setIsExpenseOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<DailyEntry | null>(null);
  const [expTypeId, setExpTypeId] = useState("");
  const [expDetails, setExpDetails] = useState("");
  const [expAmount, setExpAmount] = useState("");

  // Delete Confirm Modal
  const [deletingEntry, setDeletingEntry] = useState<DailyEntry | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async (targetDate = date, silent = false) => {
    try {
      if (!silent) setLoading(true);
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
      setHasLoaded(true);
    }
  };

  useEffect(() => {
    loadData(date, hasLoaded);
  }, [date]);

  // Keep daily collection live-synced when returning from Customer Profile or Sales Portal
  useEffect(() => {
    const onFocusRefresh = () => {
      if (document.visibilityState === "visible") {
        loadData(date, true);
      }
    };
    window.addEventListener("focus", onFocusRefresh);
    document.addEventListener("visibilitychange", onFocusRefresh);
    return () => {
      window.removeEventListener("focus", onFocusRefresh);
      document.removeEventListener("visibilitychange", onFocusRefresh);
    };
  }, [date]);

  const customersList: Array<{ id: number; name: string; mobile: string; due: number; customer_status?: string }> =
    data?.customers || [];

  const selectedCustomerObj = useMemo(
    () => customersList.find((c) => String(c.id) === String(colCustomerId)) || null,
    [customersList, colCustomerId]
  );

  const openAddCollection = () => {
    setEditingCollection(null);
    setColCategory("খাদ্য");
    setColCustomerId("");
    setColAmount("");
    setColMethod("Cash");
    setColNote("");
    setIsCollectionOpen(true);
  };

  const openEditEntry = (entry: DailyEntry) => {
    if (entry.entry_type === "DUE_COLLECTION") {
      setEditingCollection(entry);
      setColCategory(entry.category || "খাদ্য");
      setColCustomerId(entry.customer_id ? String(entry.customer_id) : "");
      setColAmount(String(entry.amount));
      setColMethod(entry.payment_method || "Cash");
      setColNote(entry.note || "");
      setIsCollectionOpen(true);
    } else if (entry.entry_type === "GENERAL_EXPENSE") {
      setEditingExpense(entry);
      setExpTypeId(entry.expense_type_id ? String(entry.expense_type_id) : expTypeId);
      setExpDetails(entry.name || "");
      setExpAmount(String(entry.expense_amount));
      setIsExpenseOpen(true);
    }
  };

  const openAddExpense = () => {
    setEditingExpense(null);
    setExpDetails("");
    setExpAmount("");
    if (data?.expense_types?.length > 0 && !expTypeId) {
      setExpTypeId(String(data.expense_types[0].id));
    }
    setIsExpenseOpen(true);
  };

  const handleSaveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!editingCollection && !colCustomerId) || Number(colAmount || 0) <= 0) {
      toast.error("কাস্টমার এবং সঠিক টাকা দিন", "সতর্কতা");
      return;
    }
    try {
      setSubmitting(true);
      if (editingCollection) {
        const res = await fetch("/api/daily-collection", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entry_type: "DUE_COLLECTION",
            raw_id: editingCollection.raw_id,
            category: colCategory,
            amount: Number(colAmount),
            payment_method: colMethod,
            note: colNote,
          }),
        });
        const json = await res.json();
        if (res.ok && json.status === "success") {
          toast.success("কালেকশন সফলভাবে আপডেট হয়েছে!", "সফল");
          setIsCollectionOpen(false);
          setEditingCollection(null);
          await loadData(date, true);
        } else {
          toast.error(json.message || "আপডেট ব্যর্থ", "ত্রুটি");
        }
      } else {
        const res = await fetch("/api/customers/due-collection", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customer_id: Number(colCustomerId),
            paid_amount: Number(colAmount),
            discount_amount: 0,
            payment_method: colMethod,
            due_collection_date: date,
            category: colCategory,
            note: colNote || "ডেইলি কালেকশন",
          }),
        });
        const json = await res.json();
        if (res.ok && json.status === "success") {
          toast.success("কাস্টমার কালেকশন সফলভাবে যুক্ত হয়েছে!", "সফল");
          setIsCollectionOpen(false);
          setColAmount("");
          setColNote("");
          await loadData(date, true);
        } else {
          toast.error(json.message || "সংরক্ষণ ব্যর্থ", "ত্রুটি");
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTypeId || Number(expAmount || 0) <= 0 || !expDetails.trim()) {
      toast.error("খরচের খাত, বিবরণ এবং সঠিক টাকা দিন", "সতর্কতা");
      return;
    }
    try {
      setSubmitting(true);
      if (editingExpense) {
        const res = await fetch("/api/daily-collection", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entry_type: "GENERAL_EXPENSE",
            raw_id: editingExpense.raw_id,
            expense_type_id: Number(expTypeId),
            expense_amount: Number(expAmount),
            expense_details: expDetails.trim(),
          }),
        });
        const json = await res.json();
        if (res.ok && json.status === "success") {
          toast.success("খরচ সফলভাবে আপডেট হয়েছে!", "সফল");
          setIsExpenseOpen(false);
          setEditingExpense(null);
          await loadData(date, true);
        } else {
          toast.error(json.message || "আপডেট ব্যর্থ", "ত্রুটি");
        }
      } else {
        const res = await fetch("/api/expenses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expense_type_id: Number(expTypeId),
            expense_amount: Number(expAmount),
            expense_details: expDetails.trim(),
            date,
          }),
        });
        const json = await res.json();
        if (res.ok && json.status === "success") {
          toast.success("দৈনিক খরচ সফলভাবে যুক্ত হয়েছে!", "সফল");
          setIsExpenseOpen(false);
          setExpDetails("");
          setExpAmount("");
          await loadData(date, true);
        } else {
          toast.error(json.message || "সংরক্ষণ ব্যর্থ", "ত্রুটি");
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingEntry) return;
    try {
      setIsDeleting(true);
      const res = await fetch(
        `/api/daily-collection?entry_type=${deletingEntry.entry_type}&raw_id=${deletingEntry.raw_id}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "সফলভাবে মুছে ফেলা হয়েছে!", "সফল");
        setDeletingEntry(null);
        await loadData(date, true);
      } else {
        toast.error(json.message || "মুছে ফেলা ব্যর্থ", "ত্রুটি");
      }
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading && !hasLoaded) return <PageSkeleton />;

  const entries: DailyEntry[] = data?.entries || [];
  const historyDates: HistoryDay[] = data?.history_dates || [];
  const summary = data?.summary || {};
  const formattedDateDisplay = date.split("-").reverse().join("/");
  const enteredNum = parseFloat(colAmount || "0") || 0;
  const modalPrevDue = selectedCustomerObj?.due || 0;
  const modalRemDue = Math.max(0, modalPrevDue - enteredNum);

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="no-print flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white dark:bg-[#111827] p-4 rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1e3a5f] text-white border border-[#132642] flex items-center justify-center shrink-0 shadow-xs">
            <BookOpenCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-black text-slate-800 dark:text-white m-0 leading-tight">
              ডেইলি কালেকশন খাতা ({data?.weekday_bn || ""} — {formattedDateDisplay})
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              প্রতিদিনের কালেকশন, পূর্বের বকেয়া সমন্বয়, নগদ খরচ ও পূর্ববর্তী দিনের স্থায়ী খাতা
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Previous / Next Day Quick Navigation + Calendar Picker */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setDate(shiftDate(date, -1));
                setActiveView("sheet");
              }}
              title="আগের দিন"
              className="h-[38px] px-2 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 flex items-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="w-36">
              <CustomDatePicker
                value={date}
                onChange={(d) => {
                  setDate(d);
                  setActiveView("sheet");
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setDate(shiftDate(date, 1));
                setActiveView("sheet");
              }}
              title="পরের দিন"
              className="h-[38px] px-2 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 flex items-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {date !== getLocalToday() && (
              <button
                type="button"
                onClick={() => {
                  setDate(getLocalToday());
                  setActiveView("sheet");
                }}
                className="h-[38px] px-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#1e3a5f] border border-sky-200 text-xs font-bold cursor-pointer"
              >
                আজ
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setActiveView((v) => (v === "history" ? "sheet" : "history"))}
            className={`h-[38px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
              activeView === "history"
                ? "bg-[#1e3a5f] text-white border-[#132642]"
                : "bg-sky-50 hover:bg-sky-100 text-[#1e3a5f] border-sky-200 dark:bg-slate-800 dark:text-sky-300 dark:border-slate-700"
            }`}
          >
            <History className="w-4 h-4" />
            <span>{activeView === "history" ? "খাতা দেখুন" : `পূর্ববর্তী দিন (${historyDates.length})`}</span>
          </button>

          <button
            type="button"
            onClick={openAddCollection}
            className="h-[38px] px-3.5 rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-amber-300" />
            <span>দ্রুত কালেকশন</span>
          </button>

          <button
            type="button"
            onClick={openAddExpense}
            className="h-[38px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>দ্রুত খরচ</span>
          </button>

          <SharePrintButton
            title={`ডেইলি কালেকশন খাতা — ${date}`}
            text={`${BRAND.COMPANY_NAME_BN} (${BRAND.COMPANY_NAME_EN})\nডেইলি কালেকশন খাতা (${date})\nডিম বিক্রয়: ${formatBdCurrency(summary.total_egg_sale_amount || 0)}\nমোট কালেকশন: ${formatBdCurrency(summary.total_collections || 0)}\nমোট খরচ: ${formatBdCurrency(summary.total_expenses || 0)}\nনিট ক্যাশ: ${formatBdCurrency(summary.net_cash_hand || 0)}`}
            label="শেয়ার"
            variant="outline"
            size="md"
            targetSelector="#dailyCollectionPrintSheet"
            pdfFilename={`daily-collection-${date}`}
          />

          <button
            type="button"
            onClick={() => {
              if (activeView !== "sheet") setActiveView("sheet");
              setTimeout(() => window.print(), 120);
            }}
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
            <ArrowDownLeft className="w-4 h-4 text-[#1e3a5f] dark:text-sky-400" />
          </div>
          <div className="text-lg font-black text-[#1e3a5f] dark:text-sky-400 mt-1">
            {formatBdCurrency(summary.total_collections || 0)}
          </div>
          <div className="text-[10.5px] text-slate-400">বকেয়া আদায় + নগদ বিক্রয় + গাড়ি ভাড়া</div>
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
          <div className="text-lg font-black text-white mt-1">
            {formatBdCurrency(summary.net_cash_in_hand || 0)}
          </div>
          <div className="text-[10.5px] text-slate-200/90">মোট জমা − মোট খরচ</div>
        </div>
      </div>

      {/* VIEW A: PREVIOUS DAYS HISTORY TAB */}
      {activeView === "history" && (
        <div className="no-print bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs overflow-hidden">
          <div className="px-4 py-3 bg-[#1e3a5f] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-amber-300" />
              <span className="text-sm font-black text-white">
                পূর্ববর্তী দিনের সংরক্ষিত ডেইলি কালেকশন খাতা (সর্বশেষ ৯০ দিন)
              </span>
            </div>
            <span className="text-[11px] text-amber-200 font-semibold">
              প্রতিদিনের সকল তথ্য ডাটাবেসে তারিখ অনুযায়ী স্থায়ীভাবে সংরক্ষিত থাকে
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="table-header-brand">
                  <th className="p-2.5 text-left">তারিখ ও বার</th>
                  <th className="p-2.5 text-center">মোট এন্ট্রি</th>
                  <th className="p-2.5 text-right">মোট কালেকশন (৳)</th>
                  <th className="p-2.5 text-right">মোট খরচ (৳)</th>
                  <th className="p-2.5 text-right">হাতে নগদ (৳)</th>
                  <th className="p-2.5 text-center">খাতা দেখুন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {historyDates.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400 font-bold">
                      কোনো পূর্ববর্তী দিনের রেকর্ড পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  historyDates.map((h) => {
                    const dispDate = h.date.split("-").reverse().join("/");
                    const isSelected = h.date === date;
                    return (
                      <tr
                        key={h.date}
                        className={`hover:bg-sky-50/50 dark:hover:bg-slate-800/50 ${
                          isSelected ? "bg-sky-50/70 dark:bg-slate-800/70" : ""
                        }`}
                      >
                        <td className="p-2.5 font-bold text-slate-900 dark:text-white">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-[#1e3a5f] dark:text-amber-300" />
                            <span>{dispDate}</span>
                            <span className="text-[11px] text-slate-500">({h.weekday_bn})</span>
                            {h.date === getLocalToday() && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9.5px] font-black">
                                আজ
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-2.5 text-center font-bold text-slate-700 dark:text-slate-300">
                          {h.entry_count} টি
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold text-[#1e3a5f] dark:text-sky-400">
                          {formatBdCurrency(h.total_collection)}
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold text-rose-600 dark:text-rose-400">
                          {formatBdCurrency(h.total_expense)}
                        </td>
                        <td className="p-2.5 text-right font-mono font-black text-slate-900 dark:text-white">
                          {formatBdCurrency(h.net_cash)}
                        </td>
                        <td className="p-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setDate(h.date);
                              setActiveView("sheet");
                            }}
                            className="h-7 px-3 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3 text-amber-300" />
                            <span>খাতা দেখুন</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW B: OFFICIAL DAILY COLLECTION KHATA SHEET (Sidebar Logo + Centered Watermark + 4 Printable Columns!) */}
      {activeView === "sheet" && (
        <div
          id="dailyCollectionPrintSheet"
          className="relative bg-white dark:bg-[#111827] rounded-2xl border-2 border-[#1e3a5f]/30 dark:border-[#263449] shadow-sm overflow-hidden print:overflow-visible p-4 sm:p-6 print:border-none print:rounded-none print:shadow-none print:p-0"
        >
          {/* Sidebar Logo Centered Background Watermark */}
          <BrandWatermark />

          <div className="relative z-10">
            {/* Sheet Heading with Exact Sidebar Logo */}
            <div className="text-center pb-3 mb-4 border-b-2 border-[#1e3a5f] dark:border-amber-400/50">
              <div className="flex justify-center mb-2">
                <BrandPrintLogo size="lg" adaptiveDark />
              </div>
              <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                {BRAND.PROPRIETOR_BN} • {BRAND.DEALER_BN}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {BRAND.ADDRESS_BN} • {BRAND.PHONES_COMBINED}
              </div>
              <div className="text-sm font-black text-slate-700 dark:text-slate-200 mt-1.5">
                {formattedDateDisplay} ইং
              </div>
              <h2 className="text-lg sm:text-xl font-black text-[#1e3a5f] dark:text-amber-300 mt-0.5">
                &ldquo;{data?.weekday_bn || ""} ডেইলি কালেকশন খাতা&rdquo;
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-[#1e3a5f] bg-white/85 dark:bg-[#111827]/85">
                <thead>
                  <tr className="table-header-brand text-white">
                    <th className="border border-[#1e3a5f] p-2.5 text-center w-[15%]">ক্যাটাগরি</th>
                    <th className="border border-[#1e3a5f] p-2.5 text-left w-[41%]">নাম ও বিবরণ (বকেয়া তথ্যসহ)</th>
                    <th className="border border-[#1e3a5f] p-2.5 text-right w-[18%]">টাকা / কালেকশন (৳)</th>
                    <th className="border border-[#1e3a5f] p-2.5 text-right w-[16%]">খরচ (৳)</th>
                    <th className="border border-[#1e3a5f] p-2.5 text-center w-[10%] print:hidden">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-400 font-bold border border-[#1e3a5f]/30">
                        এই তারিখে ({formattedDateDisplay}) কোনো কালেকশন বা খরচ এন্ট্রি করা হয়নি।
                      </td>
                    </tr>
                  ) : (
                    entries.map((entry) => (
                      <tr
                        key={entry.id}
                        className="border-b border-slate-200 dark:border-slate-700 hover:bg-sky-50/40 dark:hover:bg-slate-800/40"
                      >
                        {/* 1. Category Column */}
                        <td className="border-r border-[#1e3a5f]/30 p-2.5 text-center align-top">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-black whitespace-nowrap ${
                              entry.expense_amount > 0
                                ? "bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300"
                                : "bg-sky-50 text-[#1e3a5f] border border-sky-200 dark:bg-slate-800 dark:text-sky-300"
                            }`}
                          >
                            {entry.category}
                          </span>
                        </td>

                        {/* 2. Name & Dynamic Live Profile Due Info Column (Click ANY customer name -> opens Profile!) */}
                        <td className="border-r border-[#1e3a5f]/30 p-2.5 align-top">
                          <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                            {entry.customer_id ? (
                              <Link
                                href={`/customers/${entry.customer_id}`}
                                className="hover:underline text-[#1e3a5f] dark:text-sky-300 font-extrabold"
                                title="কাস্টমার প্রোফাইল দেখুন"
                              >
                                {entry.name}
                              </Link>
                            ) : (
                              <span>{entry.name}</span>
                            )}
                            {entry.amount > 0 && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {entry.payment_method}
                              </span>
                            )}
                            {entry.created_at && (
                              <span className="text-[9.5px] font-mono text-slate-400">
                                {new Date(entry.created_at).toLocaleTimeString("en-US", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            )}
                          </div>
                          {entry.note && (
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {entry.entry_type === "CASH_SALE" ? (
                                <Link
                                  href={`/invoices/${entry.raw_id}`}
                                  className="hover:underline text-[#1e3a5f] dark:text-sky-400 font-semibold"
                                >
                                  {entry.note}
                                </Link>
                              ) : (
                                entry.note
                              )}
                            </div>
                          )}

                          {/* Dynamic Live Ledger Breakdown (100% synced with Customer Profile!) */}
                          {entry.entry_type === "DUE_COLLECTION" && entry.previous_due !== null && (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <div className="inline-flex flex-wrap items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-300">
                                <span>আগের বাকি: {formatBdCurrency(entry.previous_due)}</span>
                                <span>→</span>
                                <span>
                                  জমা: {formatBdCurrency(entry.amount)}
                                  {entry.discount_amount && entry.discount_amount > 0
                                    ? ` (+ছাড় ${formatBdCurrency(entry.discount_amount)})`
                                    : ""}
                                </span>
                                <span>→</span>
                                <span
                                  className={
                                    (entry.remaining_due || 0) > 0
                                      ? "text-rose-700 dark:text-rose-400"
                                      : "text-[#1e3a5f] dark:text-sky-300"
                                  }
                                >
                                  তখনকার বাকি: {formatBdCurrency(entry.remaining_due || 0)}
                                </span>
                              </div>
                              {entry.current_profile_due !== null &&
                                entry.current_profile_due !== undefined && (
                                  <Link
                                    href={entry.customer_id ? `/customers/${entry.customer_id}` : "#"}
                                    className={`inline-flex items-center text-[10px] font-extrabold px-2 py-0.5 rounded-md border hover:underline ${
                                      entry.current_profile_due > 0
                                        ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                                        : "bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-[#1e3a5f] dark:text-sky-300"
                                    }`}
                                  >
                                    প্রোফাইল বর্তমান বাকি: {formatBdCurrency(entry.current_profile_due)}
                                  </Link>
                                )}
                            </div>
                          )}

                          {entry.entry_type === "CASH_SALE" && (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              {entry.is_public_customer ? (
                                <div className="inline-flex flex-wrap items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-50/80 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 text-[#1e3a5f] dark:text-sky-300">
                                  <span>বিল: {formatBdCurrency(entry.bill_amount ?? entry.amount)}</span>
                                  <span>→</span>
                                  <span>জমা: {formatBdCurrency(entry.amount)}</span>
                                  <span>→</span>
                                  <span
                                    className={
                                      (entry.remaining_due || 0) > 0
                                        ? "text-rose-700 dark:text-rose-400"
                                        : "text-[#1e3a5f] dark:text-sky-300"
                                    }
                                  >
                                    মেমো বাকি: {formatBdCurrency(entry.remaining_due || 0)}
                                  </span>
                                </div>
                              ) : (
                                <>
                                  <div className="inline-flex flex-wrap items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-300">
                                    <span>আগের বাকি: {formatBdCurrency(entry.previous_due || 0)}</span>
                                    <span>+</span>
                                    <span>বিল: {formatBdCurrency(entry.bill_amount ?? entry.amount)}</span>
                                    <span>→</span>
                                    <span>জমা: {formatBdCurrency(entry.amount)}</span>
                                    <span>→</span>
                                    <span
                                      className={
                                        (entry.remaining_due || 0) > 0
                                          ? "text-rose-700 dark:text-rose-400"
                                          : "text-[#1e3a5f] dark:text-sky-300"
                                      }
                                    >
                                      তখনকার বাকি: {formatBdCurrency(entry.remaining_due || 0)}
                                    </span>
                                  </div>
                                  {entry.current_profile_due !== null &&
                                    entry.current_profile_due !== undefined && (
                                      <Link
                                        href={entry.customer_id ? `/customers/${entry.customer_id}` : "#"}
                                        className={`inline-flex items-center text-[10px] font-extrabold px-2 py-0.5 rounded-md border hover:underline ${
                                          entry.current_profile_due > 0
                                            ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                                            : "bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-[#1e3a5f] dark:text-sky-300"
                                        }`}
                                      >
                                        প্রোফাইল বর্তমান বাকি: {formatBdCurrency(entry.current_profile_due)}
                                      </Link>
                                    )}
                                </>
                              )}
                            </div>
                          )}
                        </td>

                        {/* 3. Amount / Collection Column */}
                        <td className="border-r border-[#1e3a5f]/30 p-2.5 text-right font-mono font-black text-[#1e3a5f] dark:text-sky-400 align-top whitespace-nowrap">
                          {entry.amount > 0 ? `${formatBdCurrency(entry.amount)}` : "—"}
                        </td>

                        {/* 4. Expense Column */}
                        <td className="border-r border-[#1e3a5f]/30 p-2.5 text-right font-mono font-black text-rose-600 dark:text-rose-400 align-top whitespace-nowrap">
                          {entry.expense_amount > 0 ? `${formatBdCurrency(entry.expense_amount)}` : "—"}
                        </td>

                        {/* 5. Edit & Delete Actions (Hidden on Print) */}
                        <td className="p-2 text-center align-top print:hidden">
                          <div className="flex items-center justify-center gap-1">
                            {entry.editable && (
                              <button
                                type="button"
                                onClick={() => openEditEntry(entry)}
                                title="সম্পাদনা করুন"
                                className="w-7 h-7 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#1e3a5f] border border-sky-200 flex items-center justify-center cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {entry.deletable && (
                              <button
                                type="button"
                                onClick={() => setDeletingEntry(entry)}
                                title="মুছে ফেলুন"
                                className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!entry.editable && !entry.deletable && (
                              entry.entry_type === "CASH_SALE" ? (
                                <Link
                                  href={`/invoices/${entry.raw_id}`}
                                  className="px-2 py-0.5 rounded-md bg-sky-50 hover:bg-sky-100 text-[#1e3a5f] border border-sky-200 text-[10px] font-bold"
                                >
                                  মেমো
                                </Link>
                              ) : (
                                <span className="text-[10px] text-slate-400 font-semibold">ট্রিপ</span>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-[#faf7f2] dark:bg-slate-800 font-black border-t-2 border-[#1e3a5f]">
                    <td colSpan={2} className="border border-[#1e3a5f] p-2.5 text-right text-slate-800 dark:text-white">
                      মোট হিসাব ({entries.length} টি এন্ট্রি):
                    </td>
                    <td className="border border-[#1e3a5f] p-2.5 text-right font-mono text-[#1e3a5f] dark:text-sky-400 whitespace-nowrap">
                      {formatBdCurrency(summary.total_collections || 0)}
                    </td>
                    <td className="border border-[#1e3a5f] p-2.5 text-right font-mono text-rose-700 dark:text-rose-400 whitespace-nowrap">
                      {formatBdCurrency(summary.total_expenses || 0)}
                    </td>
                    <td className="border border-[#1e3a5f] p-2.5 print:hidden"></td>
                  </tr>
                  {/* Bottom Blue Summary Row — Crisp Pure White Text + Bright Gold Net Cash! */}
                  <tr
                    className="bg-[#1e3a5f] text-white font-black"
                    style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
                  >
                    <td colSpan={5} className="border border-[#132642] p-3 text-right text-sm text-white">
                      <span className="text-white">
                        সর্বমোট নগদ জমা ({formatBdCurrency(summary.total_cash_in || 0)}) − মোট খরচ (
                        {formatBdCurrency(summary.total_expenses || 0)}) = হাতে নগদ:{" "}
                      </span>
                      <span className="font-mono underline text-amber-300 text-base">
                        {formatBdCurrency(summary.net_cash_in_hand || 0)}
                      </span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Quick Collection (Add / Edit) with Category Dropdown & Live Previous Due Manager! */}
      {isCollectionOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-md shadow-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between text-white">
              <h3 className="text-sm font-black m-0 text-white">
                {editingCollection ? "কালেকশন এন্ট্রি সম্পাদনা" : "দ্রুত কাস্টমার কালেকশন এন্ট্রি"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsCollectionOpen(false);
                  setEditingCollection(null);
                }}
                className="w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>
            <form onSubmit={handleSaveCollection} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">ক্যাটাগরি নির্বাচন করুন *</label>
                <CustomSelect
                  value={colCategory}
                  onChange={(v) => setColCategory(String(v))}
                  options={COLLECTION_CATEGORIES}
                  placeholder="ক্যাটাগরি বেছে নিন"
                />
              </div>

              {!editingCollection ? (
                <div>
                  <label className="block font-bold mb-1">কাস্টমার নির্বাচন করুন *</label>
                  <CustomSelect
                    value={colCustomerId}
                    onChange={(v) => setColCustomerId(String(v))}
                    options={customersList.map((c) => ({
                      value: String(c.id),
                      label: `${c.name}${c.customer_status === "CLOSED" ? " [ক্লোজড]" : ""}`,
                      subLabel: c.mobile,
                      badge: c.due > 0 ? `বাকি: ${formatBdCurrency(c.due)}` : "বাকি: ৳০",
                    }))}
                    placeholder="কাস্টমার বেছে নিন"
                    searchThreshold={5}
                  />
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-slate-800 border border-sky-200 dark:border-slate-700 font-bold text-[#1e3a5f] dark:text-sky-300">
                  কাস্টমার: {editingCollection.name}
                </div>
              )}

              {/* Live Previous Due Preview & Auto-Fill when Customer is Selected */}
              {!editingCollection && selectedCustomerObj && (
                <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/60 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-900 dark:text-amber-200">
                      আগের বকেয়া (Previous Due):
                    </span>
                    <span className="font-mono font-black text-sm text-rose-700 dark:text-rose-400">
                      {formatBdCurrency(modalPrevDue)}
                    </span>
                  </div>
                  {modalPrevDue > 0 ? (
                    <>
                      <div className="flex items-center justify-between text-[11px] text-slate-700 dark:text-slate-300">
                        <span>আজকের জমার পর অবশিষ্ট বাকি:</span>
                        <span className="font-mono font-black text-[#1e3a5f] dark:text-sky-300">
                          {formatBdCurrency(modalRemDue)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setColAmount(String(modalPrevDue))}
                        className="mt-1 px-2.5 py-1 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white text-[10.5px] font-bold cursor-pointer"
                      >
                        সম্পূর্ণ বাকি ({formatBdCurrency(modalPrevDue)}) বসান
                      </button>
                    </>
                  ) : (
                    <div className="text-[10.5px] text-slate-600 dark:text-slate-400 font-semibold">
                      এই কাস্টমারের বর্তমানে কোনো আগের বকেয়া নেই (নগদ / অগ্রিম কালেকশন হিসেবে সংরক্ষিত হবে)।
                    </div>
                  )}
                </div>
              )}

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
                    placeholder="0"
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">মাধ্যম</label>
                  <CustomSelect
                    value={colMethod}
                    onChange={(v) => setColMethod(String(v))}
                    options={PAYMENT_METHODS}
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
                  className="w-full h-[38px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsCollectionOpen(false);
                    setEditingCollection(null);
                  }}
                  className="h-[38px] px-4 rounded-xl bg-red-600 text-white font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-[38px] px-5 rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-amber-300" />
                  )}
                  <span>{editingCollection ? "আপডেট করুন" : "কালেকশন সংরক্ষণ"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Quick Daily Expense (Add / Edit) */}
      {isExpenseOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-md shadow-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between text-white">
              <h3 className="text-sm font-black m-0 text-white">
                {editingExpense ? "দৈনিক খরচ সম্পাদনা" : "দ্রুত দৈনিক খরচ এন্ট্রি"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsExpenseOpen(false);
                  setEditingExpense(null);
                }}
                className="w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>
            <form onSubmit={handleSaveExpense} className="p-5 space-y-3 text-xs">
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
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900"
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
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono font-bold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsExpenseOpen(false);
                    setEditingExpense(null);
                  }}
                  className="h-[38px] px-4 rounded-xl bg-red-600 text-white font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-[38px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingExpense ? "আপডেট করুন" : "খরচ সংরক্ষণ"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={Boolean(deletingEntry)}
        onClose={() => setDeletingEntry(null)}
        onConfirm={handleConfirmDelete}
        title="ডেইলি কালেকশন এন্ট্রি মুছে ফেলুন"
        warningMessage={
          deletingEntry
            ? `আপনি কি নিশ্চিতভাবে "${deletingEntry.name}" (${
                deletingEntry.amount > 0
                  ? `কালেকশন ${formatBdCurrency(deletingEntry.amount)}`
                  : `খরচ ${formatBdCurrency(deletingEntry.expense_amount)}`
              }) এন্ট্রিটি মুছে ফেলতে চান? কাস্টমার বকেয়া ও ক্যাশ ব্যালেন্স স্বয়ংক্রিয়ভাবে সমন্বয় হবে।`
            : ""
        }
        isLoading={isDeleting}
      />
    </div>
  );
}
