"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Egg,
  Plus,
  X,
  Loader2,
  Boxes,
  CheckCircle2,
  SlidersHorizontal,
  ShoppingCart,
  Calendar,
  Layers,
} from "lucide-react";
import { formatBdCurrency } from "@/lib/utils";
import { CustomDatePicker, CustomSelect, useToast, PageSkeleton } from "@/components/ui";

interface UnifiedEggStock {
  product_id: number;
  name: string;
  total_pieces: number;
  trays: number;
  remaining_pieces: number;
  halis: number;
  dozens: number;
  sell_price: number;
  last_collection_date: string;
  last_note?: string;
}

export default function StockEggsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [stock, setStock] = useState<UnifiedEggStock | null>(null);

  // Collect Eggs Modal State (Simple single-row addition — no categories/grades)
  const [isCollectOpen, setIsCollectOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [collectUnit, setCollectUnit] = useState<"piece" | "hali" | "tray">("piece");
  const [collectQty, setCollectQty] = useState<string>("");
  const [collectDate, setCollectDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [collectNote, setCollectNote] = useState<string>("");

  // Adjust Stock Modal State
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [adjustPieces, setAdjustPieces] = useState<string>("0");
  const [adjustSellPrice, setAdjustSellPrice] = useState<string>("12");
  const [adjustNote, setAdjustNote] = useState<string>("");

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/egg/collections", { cache: "no-store" });
      const json = await res.json();
      if (json.status === "success" && json.data?.unified_stock) {
        setStock(json.data.unified_stock);
      } else {
        setStock({
          product_id: 0,
          name: "ডিম",
          total_pieces: 0,
          trays: 0,
          remaining_pieces: 0,
          halis: 0,
          dozens: 0,
          sell_price: 12,
          last_collection_date: new Date().toISOString().split("T")[0],
          last_note: "",
        });
      }
    } catch (err) {
      console.error(err);
      toast.error("ডিমের স্টক ডাটা লোড করতে ব্যর্থ হয়েছে", "ত্রুটি");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const currentPieces = stock?.total_pieces || 0;
  const currentTrays = Math.floor(currentPieces / 30);
  const currentRemPieces = currentPieces % 30;
  const currentHalis = Math.floor(currentPieces / 4);
  const currentSellPrice = stock?.sell_price || 12;

  const incomingPiecesPreview = (() => {
    const num = parseFloat(collectQty || "0") || 0;
    if (collectUnit === "hali") return Math.round(num * 4);
    if (collectUnit === "tray") return Math.round(num * 30);
    return Math.round(num);
  })();

  const handleOpenCollect = () => {
    setCollectUnit("piece");
    setCollectQty("");
    setCollectDate(new Date().toISOString().split("T")[0]);
    setCollectNote("");
    setIsCollectOpen(true);
  };

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (incomingPiecesPreview <= 0) {
      toast.error("সংগৃহীত ডিমের সঠিক পরিমাণ লিখুন", "সতর্কতা");
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch("/api/egg/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity_pieces: parseFloat(collectQty),
          unit: collectUnit,
          date: collectDate,
          note: collectNote.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "ডিম সংগ্রহ সফলভাবে মোট স্টকে যোগ হয়েছে!", "সফল");
        setIsCollectOpen(false);
        await loadData();
      } else {
        toast.error(json.message || "সংরক্ষণ করা যায়নি", "ত্রুটি");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার এরর", "ত্রুটি");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenAdjust = () => {
    setAdjustPieces(String(currentPieces));
    setAdjustSellPrice(String(currentSellPrice));
    setAdjustNote("");
    setIsAdjustOpen(true);
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setAdjusting(true);
      const res = await fetch("/api/egg/collections", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          total_pieces: Math.max(0, Math.floor(Number(adjustPieces || 0))),
          sell_price: parseFloat(adjustSellPrice || "12") || 12,
          note: adjustNote.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "ডিমের স্টক সফলভাবে সমন্বয় হয়েছে!", "সফল");
        setIsAdjustOpen(false);
        await loadData();
      } else {
        toast.error(json.message || "সমন্বয় করা যায়নি", "ত্রুটি");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার এরর", "ত্রুটি");
    } finally {
      setAdjusting(false);
    }
  };

  if (loading && !stock) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-4">
      {/* 1. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <Egg className="w-6 h-6 text-[#166534]" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white m-0 leading-tight">
              ডিমের স্টক ও সংগ্রহ (Egg Inventory)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              দৈনিক সংগৃহীত সকল ডিম একক স্টকে স্বয়ংক্রিয়ভাবে যোগ হবে এবং বিক্রয়ে স্বয়ংক্রিয়ভাবে কমবে
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            onClick={handleOpenCollect}
            className="h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন ডিম সংগ্রহ</span>
          </button>
          <button
            type="button"
            onClick={() => router.push("/sales-portal?tab=EGGS")}
            className="h-[38px] px-3.5 rounded-xl bg-[#0284C7] hover:bg-[#0369a1] text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>বিক্রি করুন</span>
          </button>
        </div>
      </div>

      {/* 2. Clean KPI Cards (Unified — No Categories / Grades) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>মোট ডিম স্টক</span>
            <Boxes className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-xl font-black text-[#166534] dark:text-emerald-400 mt-1">
            {currentPieces.toLocaleString("en-US")} পিস
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            বর্তমান মোট বিক্রয়যোগ্য ডিম
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>খাঁচা / ট্রে হিসাব</span>
            <Layers className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-xl font-black text-sky-700 dark:text-sky-400 mt-1">
            {currentTrays.toLocaleString("en-US")} খাঁচা
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            + {currentRemPieces} পিস (৩০ পিস = ১ খাঁচা)
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>হালি হিসাব</span>
            <Egg className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1">
            {currentHalis.toLocaleString("en-US")} হালি
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            ৪ পিস = ১ হালি ({Math.floor(currentPieces / 12).toLocaleString("en-US")} ডজন)
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>সম্ভাব্য স্টক মূল্য</span>
            <Calendar className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-slate-800 dark:text-white mt-1">
            {formatBdCurrency(currentPieces * currentSellPrice)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            দর: ৳{currentSellPrice.toFixed(2)} / পিস
          </div>
        </div>
      </div>

      {/* 3. Unified Single-Row Egg Stock Table */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="table-header-brand bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] text-white font-bold whitespace-nowrap">
                <th className="text-center w-12 p-[10px]">ক্র: নং</th>
                <th className="p-[10px]">পণ্যের নাম</th>
                <th className="text-center p-[10px]">সর্বশেষ সংগ্রহ তারিখ</th>
                <th className="text-center p-[10px]">মোট মজুত (পিস)</th>
                <th className="text-center p-[10px]">খাঁচা / ট্রে</th>
                <th className="text-center p-[10px]">হালি</th>
                <th className="text-right p-[10px]">বিক্রয় দর (পিস)</th>
                <th className="text-center w-56 p-[10px]">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                <td className="text-center font-bold text-slate-400 p-[12px]">1</td>
                <td className="p-[12px]">
                  <div className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                    <Egg className="w-4 h-4 text-emerald-700" />
                    <span>ডিম</span>
                  </div>
                  {stock?.last_note && (
                    <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[260px]">
                      {stock.last_note}
                    </div>
                  )}
                </td>
                <td className="text-center font-semibold text-slate-700 dark:text-slate-300 p-[12px]">
                  {stock?.last_collection_date || "—"}
                </td>
                <td className="text-center font-black text-[#166534] dark:text-emerald-400 text-base p-[12px]">
                  {currentPieces.toLocaleString("en-US")} পিস
                </td>
                <td className="text-center font-bold text-sky-700 dark:text-sky-400 p-[12px]">
                  {currentTrays.toLocaleString("en-US")} খাঁচা
                  {currentRemPieces > 0 && (
                    <span className="text-[10px] text-slate-400 font-normal block">
                      + {currentRemPieces} পিস
                    </span>
                  )}
                </td>
                <td className="text-center font-bold text-amber-600 dark:text-amber-400 p-[12px]">
                  {currentHalis.toLocaleString("en-US")} হালি
                </td>
                <td className="text-right font-bold text-slate-800 dark:text-slate-200 p-[12px]">
                  ৳{currentSellPrice.toFixed(2)}
                </td>
                <td className="text-center p-[12px]">
                  <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={handleOpenAdjust}
                      className="h-[28px] px-2.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-bold text-[11px] flex items-center gap-1 transition-all cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>সমন্বয়</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push("/sales-portal?tab=EGGS")}
                      className="h-[28px] px-2.5 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white font-bold text-[11px] flex items-center gap-1 transition-all cursor-pointer shadow-xs"
                    >
                      <ShoppingCart className="w-3 h-3" />
                      <span>বিক্রি করুন</span>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Mobile View */}
        <div className="md:hidden p-3">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-700/70 pb-2">
              <div className="flex items-center gap-2">
                <Egg className="w-4 h-4 text-emerald-700" />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white text-sm">ডিম</div>
                  <div className="text-[10px] text-slate-400">
                    আপডেট: {stock?.last_collection_date || "—"}
                  </div>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 font-black text-emerald-800 dark:text-emerald-400 text-sm">
                {currentPieces.toLocaleString("en-US")} পিস
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 text-center">
                <span className="text-[10px] text-slate-400 block">খাঁচা</span>
                <span className="font-bold text-sky-700 dark:text-sky-400">{currentTrays} খাঁচা</span>
              </div>
              <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 text-center">
                <span className="text-[10px] text-slate-400 block">হালি</span>
                <span className="font-bold text-amber-600 dark:text-amber-400">{currentHalis} হালি</span>
              </div>
              <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 text-center">
                <span className="text-[10px] text-slate-400 block">দর (পিস)</span>
                <span className="font-bold text-slate-800 dark:text-white">৳{currentSellPrice.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleOpenAdjust}
                className="flex-1 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>সমন্বয়</span>
              </button>
              <button
                type="button"
                onClick={() => router.push("/sales-portal?tab=EGGS")}
                className="flex-1 h-8 rounded-lg bg-[#166534] text-white font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>বিক্রি</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Collect Eggs Modal */}
      {isCollectOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[90vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Egg className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold m-0 text-white">নতুন ডিম সংগ্রহ</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCollectOpen(false)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCollectSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      একক <span className="text-red-500">*</span>
                    </label>
                    <CustomSelect
                      options={[
                        { value: "piece", label: "পিস (Pcs)" },
                        { value: "hali", label: "হালি (৪ পিস)" },
                        { value: "tray", label: "খাঁচা / ট্রে (৩০ পিস)" },
                      ]}
                      value={collectUnit}
                      onChange={(v) => setCollectUnit(v as "piece" | "hali" | "tray")}
                      placeholder="একক নির্বাচন করুন"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      সংগৃহীত পরিমাণ <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      required
                      placeholder="যেমন: 1000"
                      value={collectQty}
                      onChange={(e) => setCollectQty(e.target.value)}
                      className="w-full h-[42px] px-3 text-sm bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-emerald-700 dark:text-emerald-400 font-black focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                {/* Live Cumulative Preview */}
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1.5">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>বর্তমান ডিম স্টক:</span>
                    <span className="font-bold">{currentPieces.toLocaleString("en-US")} পিস</span>
                  </div>
                  <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                    <span>নতুন যোগ হবে:</span>
                    <span className="font-bold">+{incomingPiecesPreview.toLocaleString("en-US")} পিস</span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-emerald-200 dark:border-emerald-800 font-black text-sm text-[#166534] dark:text-emerald-300">
                    <span>নতুন মোট ডিম স্টক:</span>
                    <span>{(currentPieces + incomingPiecesPreview).toLocaleString("en-US")} পিস</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    সংগ্রহের তারিখ <span className="text-red-500">*</span>
                  </label>
                  <CustomDatePicker value={collectDate} onChange={setCollectDate} />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    মন্তব্য / নোট (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    placeholder="যেমন: সকালের ডিম সংগ্রহ"
                    value={collectNote}
                    onChange={(e) => setCollectNote(e.target.value)}
                    className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsCollectOpen(false)}
                  disabled={submitting}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>স্টকে যোগ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Unified Egg Stock Modal */}
      {isAdjustOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[90vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold m-0 text-white">ডিমের স্টক সমন্বয়</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAdjustOpen(false)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto text-xs">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    বর্তমান মোট ডিম (পিস) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={adjustPieces}
                    onChange={(e) => setAdjustPieces(e.target.value)}
                    className="w-full h-[42px] px-3 text-base bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-emerald-700 dark:text-emerald-400 font-black"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    প্রতি পিস বিক্রয় দর (৳)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={adjustSellPrice}
                    onChange={(e) => setAdjustSellPrice(e.target.value)}
                    className="w-full h-[42px] px-3 text-sm bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-white font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    মন্তব্য / সমন্বয়ের কারণ
                  </label>
                  <input
                    type="text"
                    placeholder="ঐচ্ছিক নোট..."
                    value={adjustNote}
                    onChange={(e) => setAdjustNote(e.target.value)}
                    className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAdjustOpen(false)}
                  disabled={adjusting}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={adjusting}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                >
                  {adjusting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>সমন্বয় সংরক্ষণ</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
