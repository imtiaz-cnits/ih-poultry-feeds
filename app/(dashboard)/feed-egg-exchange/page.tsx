"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  ArrowRightLeft,
  Plus,
  Search,
  Egg,
  Wallet,
  CheckCircle2,
  X,
  Loader2,
  Trash2,
  Banknote,
  ShoppingCart,
  Users,
} from "lucide-react";
import { formatBdCurrency, formatBdDate } from "@/lib/utils";
import {
  CustomDatePicker,
  CustomSelect,
  useToast,
  Pagination,
  PageSkeleton,
  DeleteConfirmModal,
} from "@/components/ui";

interface CustomerBarterRow {
  customer_id: number;
  customer_name: string;
  customer_mobile: string;
  customer_address: string;
  total_sales_bill: number;
  total_cash_paid: number;
  total_egg_pieces: number;
  total_egg_trays: number;
  total_egg_value: number;
  current_receivable_due: number;
  customer_excess_credit: number;
  avg_egg_rate: number;
}

interface DailyReceiptRow {
  id: number;
  reference_no: string;
  customer_id: number;
  customer_name: string;
  customer_mobile: string;
  date: string;
  month: string;
  egg_grade: string;
  unit: "piece" | "hali" | "khacha";
  qty: number;
  pieces: number;
  trays: number;
  rate: number;
  rate_per_piece: number;
  total_value: number;
  added_to_stock: boolean;
  balance_after: number;
  note: string;
}

interface SettlementRow {
  id: number;
  reference_no: string;
  customer_id: number;
  customer_name: string;
  date: string;
  month: string;
  amount: number;
  payment_method: string;
  note: string;
}

function getUnitMult(u: string) {
  if (u === "hali") return 4;
  if (u === "khacha") return 30;
  return 1;
}

function getUnitBn(u: string) {
  if (u === "hali") return "হালি";
  if (u === "khacha") return "খাঁচা";
  return "পিস";
}

export default function CustomerEggExchangePage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<"receipts" | "customers" | "settlements">("receipts");
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [overview, setOverview] = useState<any>(null);
  const [customers, setCustomers] = useState<CustomerBarterRow[]>([]);
  const [dailyReceipts, setDailyReceipts] = useState<DailyReceiptRow[]>([]);
  const [settlements, setSettlements] = useState<SettlementRow[]>([]);
  const [eggStockPieces, setEggStockPieces] = useState(0);

  // Receive Egg Modal
  const [isReceiveOpen, setIsReceiveOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    customer_id: "",
    egg_grade: "বড় ডিম",
    unit: "khacha" as "khacha" | "piece" | "hali",
    qty: "10",
    rate: "285",
    date: new Date().toISOString().split("T")[0],
    add_to_stock: true,
    note: "",
  });

  // Excess Payout Modal
  const [payoutCustomer, setPayoutCustomer] = useState<CustomerBarterRow | null>(null);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutMethod, setPayoutMethod] = useState("Cash");
  const [payoutNote, setPayoutNote] = useState("");

  // Delete Modal
  const [deleteTarget, setDeleteTarget] = useState<DailyReceiptRow | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const qs = new URLSearchParams();
      if (selectedCustomerId && selectedCustomerId !== "all") {
        qs.set("customer_id", selectedCustomerId);
      }
      const res = await fetch(`/api/feed-egg-exchange?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (json.status === "success" && json.data) {
        setOverview(json.data.overview);
        setCustomers(json.data.customers || []);
        setDailyReceipts(json.data.daily_receipts || []);
        setSettlements(json.data.settlements || []);
        setEggStockPieces(Number(json.data.unified_egg_stock?.total_pieces || 0));
      }
    } catch (err: any) {
      toast.error(err?.message || "ডিম বিনিময় ডাটা লোড ব্যর্থ", "ত্রুটি");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedCustomerId]);

  const previewPieces = Math.round((parseFloat(form.qty || "0") || 0) * getUnitMult(form.unit));
  const previewValue = Number(((parseFloat(form.qty || "0") || 0) * (parseFloat(form.rate || "0") || 0)).toFixed(2));

  const filteredReceipts = useMemo(() => {
    if (!searchTerm.trim()) return dailyReceipts;
    const q = searchTerm.toLowerCase();
    return dailyReceipts.filter(
      (r) =>
        r.customer_name.toLowerCase().includes(q) ||
        r.reference_no.toLowerCase().includes(q) ||
        r.egg_grade.toLowerCase().includes(q) ||
        r.note.toLowerCase().includes(q)
    );
  }, [dailyReceipts, searchTerm]);

  const handleOpenReceive = (custId?: number) => {
    setForm({
      customer_id: custId ? String(custId) : selectedCustomerId !== "all" ? selectedCustomerId : customers[0] ? String(customers[0].customer_id) : "",
      egg_grade: "বড় ডিম",
      unit: "khacha",
      qty: "10",
      rate: "285",
      date: new Date().toISOString().split("T")[0],
      add_to_stock: true,
      note: "",
    });
    setIsReceiveOpen(true);
  };

  const handleReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customer_id || previewPieces <= 0 || previewValue <= 0) {
      toast.error("কাস্টমার, ডিমের পরিমাণ এবং দর সঠিকভাবে দিন", "সতর্কতা");
      return;
    }
    try {
      setSubmitting(true);
      const res = await fetch("/api/feed-egg-exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: Number(form.customer_id),
          egg_grade: form.egg_grade,
          unit: form.unit,
          qty: Number(form.qty),
          rate: Number(form.rate),
          date: form.date,
          add_to_stock: form.add_to_stock,
          note: form.note,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message, "সফল");
        setIsReceiveOpen(false);
        await loadData();
      } else {
        toast.error(json.message || "সংরক্ষণ ব্যর্থ হয়েছে", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutCustomer || Number(payoutAmount || 0) <= 0) return;
    try {
      setSubmitting(true);
      const res = await fetch("/api/feed-egg-exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "PAYOUT_EXCESS",
          customer_id: payoutCustomer.customer_id,
          amount: Number(payoutAmount),
          payment_method: payoutMethod,
          note: payoutNote,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message, "সফল");
        setPayoutCustomer(null);
        await loadData();
      } else {
        toast.error(json.message || "পরিশোধ ব্যর্থ", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setSubmitting(true);
      const res = await fetch(`/api/feed-egg-exchange?id=${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message, "সফল");
        setDeleteTarget(null);
        await loadData();
      } else {
        toast.error(json.message || "বাতিল করা যায়নি", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !overview) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-4">
      {/* 1. Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-[#111827] p-4 rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center shrink-0">
            <ArrowRightLeft className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-black text-slate-800 dark:text-white m-0 leading-tight">
              ফিডের বিনিময়ে কাস্টমার থেকে ডিম গ্রহণ (Customer Egg Barter)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              খামারি কাস্টমারদের ফিডের বকেয়ার বিপরীতে ডিম গ্রহণ — সরাসরি ডিম স্টকে যুক্ত হবে ও কাস্টমারের বকেয়া কমবে
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => handleOpenReceive()}
            className="h-[38px] px-4 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4 text-amber-300" />
            <span>কাস্টমার থেকে ডিম গ্রহণ করুন</span>
          </button>
          <Link
            href="/sales-portal?tab=EGGS"
            className="h-[38px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>সংগৃহীত ডিম বিক্রি করুন</span>
          </Link>
        </div>
      </div>

      {/* Exchange Policy Notice (Chicks & Corn are strictly Cash-Only!) */}
      <div className="px-4 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/60 text-xs font-bold text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
        <span>
          বিঃদ্রঃ ডিম বিনিময় (Exchange) শুধুমাত্র <strong className="text-[#1e3a5f] dark:text-amber-300">ফিড (মুরগি/মাছ) ও সাধারণ বকেয়া</strong> সমন্বয়ের জন্য প্রযোজ্য। <strong className="text-rose-700 dark:text-rose-300">১ দিনের বাচ্চা (Chicks) এবং ভুট্টা (Corn) ক্যাশ/নগদ বিক্রয় হয় — এক্সচেঞ্জ হয় না।</strong>
        </span>
      </div>

      {/* 2. KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3">
        <div className="bg-white dark:bg-[#111827] p-3.5 rounded-2xl border border-[#d6d0c4] dark:border-[#263449]">
          <div className="flex justify-between text-[11px] font-bold text-slate-500">
            <span>বিনিময়ে মোট ডিম গ্রহণ</span>
            <Egg className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-lg font-black text-[#1e3a5f] dark:text-amber-300 mt-1">
            {(overview?.total_egg_pieces || 0).toLocaleString()} পিস
          </div>
          <div className="text-[10.5px] text-slate-400">
            {(overview?.total_egg_trays || 0).toLocaleString()} খাঁচা (৩০ পিস/খাঁচা)
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-3.5 rounded-2xl border border-[#d6d0c4] dark:border-[#263449]">
          <div className="flex justify-between text-[11px] font-bold text-slate-500">
            <span>বিনিময়ে মোট ডিমের মূল্য</span>
            <Wallet className="w-4 h-4 text-[#1e3a5f]" />
          </div>
          <div className="text-lg font-black text-[#1e3a5f] dark:text-sky-400 mt-1">
            {formatBdCurrency(overview?.total_egg_value || 0)}
          </div>
          <div className="text-[10.5px] text-slate-400">কাস্টমারের বকেয়া থেকে কর্তনকৃত</div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-3.5 rounded-2xl border border-[#d6d0c4] dark:border-[#263449]">
          <div className="flex justify-between text-[11px] font-bold text-slate-500">
            <span>কাস্টমারদের বর্তমান বকেয়া</span>
            <Users className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-lg font-black text-rose-600 dark:text-rose-400 mt-1">
            {formatBdCurrency(overview?.current_receivable_due || 0)}
          </div>
          <div className="text-[10.5px] text-slate-400">মোট পাওনা বাকি</div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-3.5 rounded-2xl border border-[#d6d0c4] dark:border-[#263449]">
          <div className="flex justify-between text-[11px] font-bold text-slate-500">
            <span>কাস্টমারের অতিরিক্ত জমা</span>
            <Banknote className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-lg font-black text-teal-700 dark:text-teal-400 mt-1">
            {formatBdCurrency(overview?.customer_excess_credit || 0)}
          </div>
          <div className="text-[10.5px] text-slate-400">ফিড বিলের চেয়ে বেশি ডিম দিলে</div>
        </div>

        <div className="bg-gradient-to-br from-[#132642] to-[#1e3a5f] p-3.5 rounded-2xl border border-amber-400/40 text-white">
          <div className="flex justify-between text-[11px] font-bold text-amber-300">
            <span>বর্তমান মোট বিক্রয়যোগ্য ডিম</span>
            <Egg className="w-4 h-4 text-amber-300" />
          </div>
          <div className="text-lg font-black text-white mt-1">
            {eggStockPieces.toLocaleString()} পিস
          </div>
          <div className="text-[10.5px] text-amber-200/90">
            {Math.floor(eggStockPieces / 30).toLocaleString()} খাঁচা (নিজস্ব খামার + বিনিময়)
          </div>
        </div>
      </div>

      {/* 3. Filter Bar & Tabs */}
      <div className="bg-white dark:bg-[#111827] p-3 rounded-2xl border border-[#d6d0c4] dark:border-[#263449] flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: "receipts", label: `দৈনিক ডিম গ্রহণ (${dailyReceipts.length})` },
            { id: "customers", label: `কাস্টমারভিত্তিক হিসাব (${customers.length})` },
            { id: "settlements", label: `অতিরিক্ত ডিম পরিশোধ (${settlements.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                activeTab === t.id
                  ? "bg-[#1e3a5f] text-white"
                  : "bg-[#faf7f2] dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-56">
            <CustomSelect
              value={selectedCustomerId}
              onChange={(v) => setSelectedCustomerId(String(v))}
              options={[
                { value: "all", label: "সকল কাস্টমার" },
                ...customers.map((c) => ({
                  value: String(c.customer_id),
                  label: c.customer_name,
                  subLabel: c.customer_mobile,
                })),
              ]}
              triggerClassName="h-[36px] text-xs"
            />
          </div>
          <div className="relative w-48">
            <input
              type="text"
              placeholder="খুঁজুন..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-[36px] pl-8 pr-3 rounded-xl bg-[#faf7f2] dark:bg-slate-800 border border-[#d6d0c4] dark:border-[#263449] text-xs"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          </div>
        </div>
      </div>

      {/* 4. TAB 1: DAILY RECEIPTS */}
      {activeTab === "receipts" && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="table-header-brand">
                  <th className="p-2.5">রেফারেন্স ও তারিখ</th>
                  <th className="p-2.5">কাস্টমার / খামার</th>
                  <th className="p-2.5">ডিমের ধরন</th>
                  <th className="p-2.5 text-center">পরিমাণ</th>
                  <th className="p-2.5 text-right">দর (৳)</th>
                  <th className="p-2.5 text-right">মোট মূল্য (ক্রেডিট)</th>
                  <th className="p-2.5 text-center">ডিম স্টক</th>
                  <th className="p-2.5 text-center">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredReceipts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400 font-bold">
                      এখনো কোনো কাস্টমার থেকে বিনিময়ে ডিম গ্রহণ করা হয়নি।
                    </td>
                  </tr>
                ) : (
                  filteredReceipts
                    .slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize)
                    .map((r) => (
                      <tr key={r.id} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/50">
                        <td className="p-2.5 whitespace-nowrap">
                          <div className="font-mono font-bold text-[#1e3a5f] dark:text-sky-300">{r.reference_no}</div>
                          <div className="text-[11px] text-slate-500">{formatBdDate(r.date)}</div>
                        </td>
                        <td className="p-2.5">
                          <div className="font-bold text-slate-800 dark:text-white">{r.customer_name}</div>
                          <div className="text-[10.5px] font-mono text-slate-400">{r.customer_mobile}</div>
                        </td>
                        <td className="p-2.5">
                          <span className="px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 text-amber-800 dark:text-amber-300 font-bold text-[11px]">
                            {r.egg_grade}
                          </span>
                          {r.note && <div className="text-[10px] text-slate-400 mt-0.5">{r.note}</div>}
                        </td>
                        <td className="p-2.5 text-center whitespace-nowrap">
                          <div className="font-black text-slate-900 dark:text-white">
                            {r.qty} {getUnitBn(r.unit)}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {r.pieces.toLocaleString()} পিস ({r.trays} খাঁচা)
                          </div>
                        </td>
                        <td className="p-2.5 text-right font-mono">
                          <div>{formatBdCurrency(r.rate)}/{getUnitBn(r.unit)}</div>
                          <div className="text-[10px] text-slate-400">৳{r.rate_per_piece.toFixed(2)}/পিস</div>
                        </td>
                        <td className="p-2.5 text-right font-mono font-black text-[#1e3a5f] dark:text-sky-400">
                          {formatBdCurrency(r.total_value)}
                        </td>
                        <td className="p-2.5 text-center">
                          {r.added_to_stock ? (
                            <span className="px-2 py-0.5 rounded-full bg-sky-100 text-[#1e3a5f] text-[10px] font-bold">
                              +স্টকে যুক্ত
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                              শুধু হিসাব
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(r)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="বাতিল করুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
          {filteredReceipts.length > pageSize && (
            <div className="p-3 border-t border-slate-100 dark:border-slate-800">
              <Pagination
                currentPage={page}
                totalItems={filteredReceipts.length}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          )}
        </div>
      )}

      {/* 5. TAB 2: PER-CUSTOMER SUMMARY */}
      {activeTab === "customers" && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="table-header-brand">
                  <th className="p-2.5">কাস্টমার / খামার</th>
                  <th className="p-2.5 text-right">মোট বিক্রয় বিল</th>
                  <th className="p-2.5 text-right">নগদ / ব্যাংক জমা</th>
                  <th className="p-2.5 text-center">বিনিময়ে প্রাপ্ত ডিম</th>
                  <th className="p-2.5 text-right">ডিমের মোট মূল্য</th>
                  <th className="p-2.5 text-right">বর্তমান পাওনা (বাকি)</th>
                  <th className="p-2.5 text-right">অতিরিক্ত ডিম জমা</th>
                  <th className="p-2.5 text-center">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {customers.map((c) => (
                  <tr key={c.customer_id} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/50">
                    <td className="p-2.5">
                      <Link href={`/customers/${c.customer_id}`} className="font-bold text-[#1e3a5f] dark:text-sky-300 hover:underline">
                        {c.customer_name}
                      </Link>
                      <div className="text-[10.5px] text-slate-400">{c.customer_mobile} • {c.customer_address}</div>
                    </td>
                    <td className="p-2.5 text-right font-mono font-bold">{formatBdCurrency(c.total_sales_bill)}</td>
                    <td className="p-2.5 text-right font-mono">{formatBdCurrency(c.total_cash_paid)}</td>
                    <td className="p-2.5 text-center font-bold">
                      {c.total_egg_pieces.toLocaleString()} পিস
                      <div className="text-[10px] text-slate-400">{c.total_egg_trays} খাঁচা</div>
                    </td>
                    <td className="p-2.5 text-right font-mono font-bold text-[#1e3a5f]">{formatBdCurrency(c.total_egg_value)}</td>
                    <td className="p-2.5 text-right font-mono font-black text-rose-600">{formatBdCurrency(c.current_receivable_due)}</td>
                    <td className="p-2.5 text-right font-mono font-black text-teal-700">{formatBdCurrency(c.customer_excess_credit)}</td>
                    <td className="p-2.5 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenReceive(c.customer_id)}
                          className="px-2.5 py-1 rounded-lg bg-[#1e3a5f] text-white text-[10.5px] font-bold cursor-pointer"
                        >
                          + ডিম নিন
                        </button>
                        {c.customer_excess_credit > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayoutCustomer(c);
                              setPayoutAmount(String(c.customer_excess_credit));
                              setPayoutMethod("Cash");
                              setPayoutNote("");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[10.5px] font-bold cursor-pointer"
                          >
                            টাকা শোধ
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. TAB 3: EXCESS PAYOUT SETTLEMENTS */}
      {activeTab === "settlements" && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="table-header-brand">
                  <th className="p-2.5">রেফারেন্স ও তারিখ</th>
                  <th className="p-2.5">কাস্টমার</th>
                  <th className="p-2.5 text-center">মাধ্যম</th>
                  <th className="p-2.5">নোট</th>
                  <th className="p-2.5 text-right">পরিশোধিত টাকা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {settlements.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400 font-bold">
                      অতিরিক্ত ডিমের নগদ/ব্যাংক পরিশোধের কোনো রেকর্ড নেই।
                    </td>
                  </tr>
                ) : (
                  settlements.map((s) => (
                    <tr key={s.id}>
                      <td className="p-2.5">
                        <div className="font-mono font-bold">{s.reference_no}</div>
                        <div className="text-[11px] text-slate-500">{formatBdDate(s.date)}</div>
                      </td>
                      <td className="p-2.5 font-bold">{s.customer_name}</td>
                      <td className="p-2.5 text-center font-bold">{s.payment_method}</td>
                      <td className="p-2.5">{s.note || "—"}</td>
                      <td className="p-2.5 text-right font-mono font-black text-teal-700">{formatBdCurrency(s.amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: RECEIVE EGGS FROM CUSTOMER */}
      {isReceiveOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-lg shadow-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-black m-0">কাস্টমার থেকে ফিডের বিনিময়ে ডিম গ্রহণ</h3>
              <button type="button" onClick={() => setIsReceiveOpen(false)} className="w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleReceiveSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">কাস্টমার / খামার নির্বাচন করুন *</label>
                <CustomSelect
                  value={form.customer_id}
                  onChange={(v) => setForm((p) => ({ ...p, customer_id: String(v) }))}
                  options={customers.map((c) => ({
                    value: String(c.customer_id),
                    label: c.customer_name,
                    subLabel: c.customer_mobile,
                    badge: c.current_receivable_due > 0 ? `বাকি: ${formatBdCurrency(c.current_receivable_due)}` : undefined,
                  }))}
                  placeholder="কাস্টমার নির্বাচন করুন"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">ডিমের ধরন / গ্রেড</label>
                  <CustomSelect
                    value={form.egg_grade}
                    onChange={(v) => setForm((p) => ({ ...p, egg_grade: String(v) }))}
                    options={[
                      { value: "বড় ডিম", label: "বড় ডিম (Large)" },
                      { value: "হাই মিডিয়াম ডিম", label: "হাই মিডিয়াম" },
                      { value: "মাঝারি ডিম", label: "মাঝারি ডিম" },
                      { value: "ছোট ডিম", label: "ছোট ডিম" },
                      { value: "মিশ্র ডিম", label: "মিশ্র ডিম" },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">তারিখ</label>
                  <CustomDatePicker value={form.date} onChange={(v) => setForm((p) => ({ ...p, date: v }))} />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">একক</label>
                  <CustomSelect
                    value={form.unit}
                    onChange={(v) => {
                      const nextU = v as "khacha" | "piece" | "hali";
                      const defaultRate = nextU === "khacha" ? "285" : nextU === "hali" ? "38" : "9.5";
                      setForm((p) => ({ ...p, unit: nextU, rate: defaultRate }));
                    }}
                    options={[
                      { value: "khacha", label: "খাঁচা (৩০ পিস)" },
                      { value: "piece", label: "পিস" },
                      { value: "hali", label: "হালি (৪ পিস)" },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">পরিমাণ *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={form.qty}
                    onChange={(e) => setForm((p) => ({ ...p, qty: e.target.value }))}
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">দর (৳/{getUnitBn(form.unit)}) *</label>
                  <input
                    type="number"
                    required
                    min="0.1"
                    step="any"
                    value={form.rate}
                    onChange={(e) => setForm((p) => ({ ...p, rate: e.target.value }))}
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] font-mono font-bold"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between font-bold">
                <span>মোট ডিম: {previewPieces.toLocaleString()} পিস ({(previewPieces / 30).toFixed(1)} খাঁচা)</span>
                <span className="text-[#1e3a5f] dark:text-sky-400 font-mono text-sm">
                  মূল্য: {formatBdCurrency(previewValue)}
                </span>
              </div>

              <label className="flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.add_to_stock}
                  onChange={(e) => setForm((p) => ({ ...p, add_to_stock: e.target.checked }))}
                  className="w-4 h-4 accent-[#1e3a5f]"
                />
                <span>এই ডিমগুলো সরাসরি আমাদের বিক্রয়যোগ্য ডিম স্টকে যোগ করুন</span>
              </label>

              <div>
                <label className="block font-bold mb-1">নোট (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={form.note}
                  onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
                  placeholder="যেমন: গাড়ি থেকে প্রাপ্ত ডিম"
                  className="w-full h-[38px] px-3 rounded-xl border border-[#d6d0c4]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsReceiveOpen(false)} className="h-[38px] px-4 rounded-xl bg-red-600 text-white font-bold cursor-pointer">
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-[38px] px-5 rounded-xl bg-[#1e3a5f] text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-amber-300" />}
                  <span>ডিম গ্রহণ সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EXCESS PAYOUT TO CUSTOMER */}
      {payoutCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-sm shadow-2xl border border-[#d6d0c4] overflow-hidden">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-black m-0">অতিরিক্ত ডিমের টাকা পরিশোধ</h3>
              <button type="button" onClick={() => setPayoutCustomer(null)} className="w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePayoutSubmit} className="p-5 space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-teal-50 border border-teal-200">
                <div className="font-bold">{payoutCustomer.customer_name}</div>
                <div className="font-black text-teal-800 mt-1">
                  অতিরিক্ত ডিম পাওনা: {formatBdCurrency(payoutCustomer.customer_excess_credit)}
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">পরিশোধের পরিমাণ (৳)</label>
                <input
                  type="number"
                  required
                  min="1"
                  max={payoutCustomer.customer_excess_credit}
                  step="any"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">মাধ্যম</label>
                <CustomSelect
                  value={payoutMethod}
                  onChange={(v) => setPayoutMethod(String(v))}
                  options={[
                    { value: "Cash", label: "নগদ (Cash)" },
                    { value: "Bank", label: "ব্যাংক" },
                    { value: "bKash", label: "বিকাশ" },
                    { value: "Nagad", label: "নগদ MFS" },
                  ]}
                />
              </div>
              <div>
                <label className="block font-bold mb-1">নোট</label>
                <input
                  type="text"
                  value={payoutNote}
                  onChange={(e) => setPayoutNote(e.target.value)}
                  className="w-full h-[38px] px-3 rounded-xl border border-[#d6d0c4]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayoutCustomer(null)} className="h-[38px] px-4 rounded-xl bg-red-600 text-white font-bold cursor-pointer">
                  বাতিল
                </button>
                <button type="submit" disabled={submitting} className="h-[38px] px-5 rounded-xl bg-[#1e3a5f] text-white font-bold cursor-pointer">
                  পরিশোধ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="ডিম বিনিময় বাতিল করুন"
        itemName={deleteTarget ? `${deleteTarget.reference_no} (${deleteTarget.customer_name})` : ""}
        isLoading={submitting}
      />
    </div>
  );
}
