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
import { calcCompoundEggPieces, formatEggsTrayPcs } from "@/lib/unit-calculator";
import { CustomDatePicker, CustomSelect, useToast, PageSkeleton } from "@/components/ui";
import { Trash2 } from "lucide-react";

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

interface GradeEggStock {
  id: number;
  product_name: string;
  surface_finish: string | null;
  pieces: number;
  trays: number;
  dozens: number;
  cost_price: number;
  sell_price: number;
}

export default function StockEggsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [stock, setStock] = useState<UnifiedEggStock | null>(null);
  const [gradeProducts, setGradeProducts] = useState<GradeEggStock[]>([]);

  // Collect Eggs Modal State (Supports compound খাঁচা + পিস and multi-unit lines)
  const [isCollectOpen, setIsCollectOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [collectProductId, setCollectProductId] = useState<string>("");
  const [collectLines, setCollectLines] = useState<
    Array<{ unit: "tray" | "hali" | "dozen" | "piece"; qty: string; extra_pieces: string }>
  >([{ unit: "tray", qty: "", extra_pieces: "" }]);
  const [collectDate, setCollectDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [collectNote, setCollectNote] = useState<string>("");

  // Adjust Stock Modal State (Compound খাঁচা + পিস synced with total pieces)
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [adjustProductId, setAdjustProductId] = useState<string>("");
  const [adjustProductName, setAdjustProductName] = useState<string>("ডিম");
  const [adjustTrays, setAdjustTrays] = useState<string>("0");
  const [adjustExtraPcs, setAdjustExtraPcs] = useState<string>("0");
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
        const grades: GradeEggStock[] = Array.isArray(json.data.grade_products)
          ? json.data.grade_products.map((g: any) => ({
              id: Number(g.id),
              product_name: g.product_name || "ডিম",
              surface_finish: g.surface_finish || null,
              pieces: Math.max(0, Math.round(Number(g.pieces || 0))),
              trays: Number(g.trays || 0),
              dozens: Number(g.dozens || 0),
              cost_price: Number(g.cost_price || 0),
              sell_price: Number(g.sell_price || 0),
            }))
          : [];
        setGradeProducts(grades);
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
        setGradeProducts([]);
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
  const totalEggStockValue =
    gradeProducts.length > 0
      ? gradeProducts.reduce((s, g) => s + g.pieces * g.sell_price, 0)
      : currentPieces * (stock?.sell_price || 12);
  const currentSellPrice = currentPieces > 0 ? totalEggStockValue / currentPieces : stock?.sell_price || 12;

  const incomingPiecesPreview = collectLines.reduce(
    (sum, line) =>
      sum +
      calcCompoundEggPieces(
        parseFloat(line.qty || "0") || 0,
        line.unit,
        parseFloat(line.extra_pieces || "0") || 0
      ),
    0
  );

  const handleOpenCollect = (prodId?: number) => {
    const targetId = prodId
      ? String(prodId)
      : gradeProducts[0]?.id
      ? String(gradeProducts[0].id)
      : "";
    setCollectProductId(targetId);
    setCollectLines([{ unit: "tray", qty: "", extra_pieces: "" }]);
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
      const payloadItems = collectLines
        .map((l) => ({
          qty: parseFloat(l.qty || "0") || 0,
          unit: l.unit,
          extra_pieces: l.unit === "piece" ? 0 : Math.round(parseFloat(l.extra_pieces || "0") || 0),
        }))
        .filter((l) => calcCompoundEggPieces(l.qty, l.unit, l.extra_pieces) > 0);

      const res = await fetch("/api/egg/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_id: collectProductId ? Number(collectProductId) : undefined,
          items: payloadItems,
          date: collectDate,
          note: collectNote.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "ডিম সংগ্রহ সফলভাবে স্টকে যোগ হয়েছে!", "সফল");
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

  const handleOpenAdjust = (gradeItem?: GradeEggStock) => {
    const basePcs = gradeItem ? gradeItem.pieces : currentPieces;
    if (gradeItem) {
      setAdjustProductId(String(gradeItem.id));
      setAdjustProductName(gradeItem.product_name);
      setAdjustSellPrice(String(gradeItem.sell_price || 9.5));
    } else {
      setAdjustProductId(stock?.product_id ? String(stock.product_id) : "");
      setAdjustProductName(stock?.name || "ডিম");
      setAdjustSellPrice(String(stock?.sell_price || 9.5));
    }
    setAdjustPieces(String(basePcs));
    setAdjustTrays(String(Math.floor(basePcs / 30)));
    setAdjustExtraPcs(String(basePcs % 30));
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
          product_id: adjustProductId ? Number(adjustProductId) : undefined,
          total_pieces: Math.max(0, Math.floor(Number(adjustPieces || 0))),
          sell_price: parseFloat(adjustSellPrice || "0") || 0,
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
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/60 dark:text-sky-400 border border-sky-200 dark:border-[#1e3a5f] flex items-center justify-center shrink-0">
            <Egg className="w-6 h-6 text-[#1e3a5f]" />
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
            onClick={() => handleOpenCollect()}
            className="h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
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
            <Boxes className="w-4 h-4 text-[#1e3a5f]" />
          </div>
          <div className="text-xl font-black text-[#1e3a5f] dark:text-sky-400 mt-1">
            {formatEggsTrayPcs(currentPieces)}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
            মোট {currentPieces.toLocaleString("en-US")} পিস বিক্রয়যোগ্য ডিম
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>খাঁচা / ট্রে হিসাব</span>
            <Layers className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-xl font-black text-sky-700 dark:text-sky-400 mt-1">
            {currentTrays.toLocaleString("en-US")} খাঁচা{currentRemPieces > 0 ? ` ${currentRemPieces} পিস` : ""}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            ৩০ পিস = ১ খাঁচা ({currentPieces.toLocaleString("en-US")} পিস)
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
            <Calendar className="w-4 h-4 text-[#1e3a5f]" />
          </div>
          <div className="text-xl font-black text-slate-800 dark:text-white mt-1">
            {formatBdCurrency(totalEggStockValue)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            গড় দর: ৳{currentSellPrice.toFixed(2)} / পিস
          </div>
        </div>
      </div>

      {/* 3. Real DB Egg Stock Table (All Active Egg Grades Synced with Products & Sales Portal) */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="table-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold whitespace-nowrap">
                <th className="text-center w-12 p-[10px]">ক্র: নং</th>
                <th className="p-[10px]">ডিমের ধরন / পণ্যের নাম</th>
                <th className="text-center p-[10px]">মোট মজুত (পিস)</th>
                <th className="text-center p-[10px]">খাঁচা / ট্রে</th>
                <th className="text-center p-[10px]">হালি</th>
                <th className="text-right p-[10px]">বিক্রয় দর (পিস)</th>
                <th className="text-right p-[10px]">মোট মূল্য</th>
                <th className="text-center w-64 p-[10px]">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(gradeProducts.length > 0
                ? gradeProducts
                : [
                    {
                      id: stock?.product_id || 0,
                      product_name: stock?.name || "ডিম",
                      surface_finish: "EGG_UNIFIED",
                      pieces: currentPieces,
                      trays: currentTrays,
                      dozens: Math.floor(currentPieces / 12),
                      cost_price: 0,
                      sell_price: currentSellPrice,
                    },
                  ]
              ).map((g, idx) => {
                const gTrays = Math.floor(g.pieces / 30);
                const gRem = g.pieces % 30;
                const gHalis = Math.floor(g.pieces / 4);
                return (
                  <tr key={g.id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="text-center font-bold text-slate-400 p-[12px]">{idx + 1}</td>
                    <td className="p-[12px]">
                      <div className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                        <Egg className="w-4 h-4 text-[#1e3a5f]" />
                        <span>{g.product_name}</span>
                      </div>
                    </td>
                    <td className="text-center font-black text-[#1e3a5f] dark:text-sky-400 text-sm p-[12px]">
                      <div>{formatEggsTrayPcs(g.pieces)}</div>
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        ({g.pieces.toLocaleString("en-US")} পিস)
                      </div>
                    </td>
                    <td className="text-center font-bold text-sky-700 dark:text-sky-400 p-[12px]">
                      {gTrays.toLocaleString("en-US")} খাঁচা
                      {gRem > 0 && (
                        <span className="text-[11px] text-amber-600 dark:text-amber-400 font-bold block">
                          {gRem} পিস
                        </span>
                      )}
                    </td>
                    <td className="text-center font-bold text-amber-600 dark:text-amber-400 p-[12px]">
                      {gHalis.toLocaleString("en-US")} হালি
                    </td>
                    <td className="text-right font-bold text-slate-800 dark:text-slate-200 p-[12px]">
                      ৳{g.sell_price.toFixed(2)}
                    </td>
                    <td className="text-right font-mono font-bold text-slate-800 dark:text-slate-200 p-[12px]">
                      {formatBdCurrency(g.pieces * g.sell_price)}
                    </td>
                    <td className="text-center p-[12px]">
                      <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenCollect(g.id)}
                          className="h-[28px] px-2 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#1e3a5f] border border-sky-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>সংগ্রহ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenAdjust(g)}
                          className="h-[28px] px-2 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-bold text-[11px] flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          <span>সমন্বয়</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => router.push("/sales-portal?tab=EGGS")}
                          className="h-[28px] px-2 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold text-[11px] flex items-center gap-1 transition-all cursor-pointer shadow-xs"
                        >
                          <ShoppingCart className="w-3 h-3" />
                          <span>বিক্রি</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile View */}
        <div className="md:hidden p-3 space-y-2.5">
          {(gradeProducts.length > 0
            ? gradeProducts
            : [
                {
                  id: stock?.product_id || 0,
                  product_name: stock?.name || "ডিম",
                  surface_finish: "EGG_UNIFIED",
                  pieces: currentPieces,
                  trays: currentTrays,
                  dozens: Math.floor(currentPieces / 12),
                  cost_price: 0,
                  sell_price: currentSellPrice,
                },
              ]
          ).map((g, idx) => {
            const gTrays = Math.floor(g.pieces / 30);
            const gHalis = Math.floor(g.pieces / 4);
            return (
              <div key={g.id || idx} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-700/70 pb-2">
                  <div className="flex items-center gap-2">
                    <Egg className="w-4 h-4 text-[#1e3a5f]" />
                    <div className="font-bold text-slate-900 dark:text-white text-sm">{g.product_name}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-[#1e3a5f] font-black text-[#1e3a5f] dark:text-sky-400 text-xs">
                    {formatEggsTrayPcs(g.pieces)}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 text-center">
                    <span className="text-[10px] text-slate-400 block">মোট পিস</span>
                    <span className="font-bold text-sky-700 dark:text-sky-400">{g.pieces.toLocaleString("en-US")} পিস</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 text-center">
                    <span className="text-[10px] text-slate-400 block">হালি</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">{gHalis} হালি</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 text-center">
                    <span className="text-[10px] text-slate-400 block">দর (পিস)</span>
                    <span className="font-bold text-slate-800 dark:text-white">৳{g.sell_price.toFixed(2)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleOpenAdjust(g)}
                    className="flex-1 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>সমন্বয়</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push("/sales-portal?tab=EGGS")}
                    className="flex-1 h-8 rounded-lg bg-[#1e3a5f] text-white font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>বিক্রি</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Collect Eggs Modal */}
      {isCollectOpen && (() => {
        const selectedTarget =
          gradeProducts.find((g) => String(g.id) === String(collectProductId)) || gradeProducts[0];
        const basePieces = selectedTarget ? selectedTarget.pieces : currentPieces;
        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[90vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Egg className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold m-0 text-white">নতুন ডিম সংগ্রহ (স্টক যোগ)</h3>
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
                {gradeProducts.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      ডিমের ধরন / পণ্য নির্বাচন করুন *
                    </label>
                    <CustomSelect
                      options={gradeProducts.map((g) => ({
                        value: String(g.id),
                        label: g.product_name,
                        subLabel: `বর্তমান: ${g.pieces.toLocaleString("en-US")} পিস`,
                      }))}
                      value={collectProductId}
                      onChange={(v) => setCollectProductId(String(v))}
                      placeholder="ডিম নির্বাচন করুন"
                    />
                  </div>
                )}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      সংগৃহীত ডিম (খাঁচা + পিস / বহু-একক) <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setCollectLines((prev) => [
                          ...prev,
                          { unit: "tray", qty: "", extra_pieces: "" },
                        ])
                      }
                      className="text-[11px] font-bold text-[#1e3a5f] dark:text-sky-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>আরও একক যোগ</span>
                    </button>
                  </div>

                  {collectLines.map((line, lIdx) => {
                    const linePcs = calcCompoundEggPieces(
                      parseFloat(line.qty || "0") || 0,
                      line.unit,
                      parseFloat(line.extra_pieces || "0") || 0
                    );
                    return (
                      <div
                        key={lIdx}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2"
                      >
                        <div className="grid grid-cols-12 gap-2 items-end">
                          <div className={line.unit === "piece" ? "col-span-6" : "col-span-5"}>
                            <label className="block text-[10px] font-bold text-slate-500 mb-1">
                              একক
                            </label>
                            <CustomSelect
                              options={[
                                { value: "tray", label: "খাঁচা (৩০ পিস)" },
                                { value: "hali", label: "হালি (৪ পিস)" },
                                { value: "dozen", label: "ডজন (১২ পিস)" },
                                { value: "piece", label: "পিস (১ পিস)" },
                              ]}
                              value={line.unit}
                              onChange={(v) =>
                                setCollectLines((prev) =>
                                  prev.map((item, i) =>
                                    i === lIdx
                                      ? {
                                          ...item,
                                          unit: v as "tray" | "hali" | "dozen" | "piece",
                                          extra_pieces: v === "piece" ? "" : item.extra_pieces,
                                        }
                                      : item
                                  )
                                )
                              }
                            />
                          </div>
                          <div className={line.unit === "piece" ? "col-span-5" : "col-span-3"}>
                            <label className="block text-[10px] font-bold text-slate-500 mb-1">
                              {line.unit === "tray"
                                ? "খাঁচা"
                                : line.unit === "hali"
                                ? "হালি"
                                : line.unit === "dozen"
                                ? "ডজন"
                                : "পিস"}
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              placeholder="১২"
                              value={line.qty}
                              onChange={(e) =>
                                setCollectLines((prev) =>
                                  prev.map((item, i) =>
                                    i === lIdx ? { ...item, qty: e.target.value } : item
                                  )
                                )
                              }
                              className="w-full h-[42px] px-2.5 text-sm bg-white dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-[#1e3a5f] dark:text-sky-400 font-black focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
                            />
                          </div>
                          {line.unit !== "piece" && (
                            <div className="col-span-3">
                              <label className="block text-[10px] font-bold text-amber-700 dark:text-amber-400 mb-1">
                                + পিস
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                placeholder="৭"
                                value={line.extra_pieces}
                                onChange={(e) =>
                                  setCollectLines((prev) =>
                                    prev.map((item, i) =>
                                      i === lIdx
                                        ? { ...item, extra_pieces: e.target.value }
                                        : item
                                    )
                                  )
                                }
                                className="w-full h-[42px] px-2.5 text-sm bg-white dark:bg-[#1e293b] border border-amber-300 dark:border-amber-700 rounded-xl text-amber-700 dark:text-amber-300 font-black focus:outline-none focus:ring-2 focus:ring-amber-500"
                              />
                            </div>
                          )}
                          <div className="col-span-1 flex justify-end pb-1.5">
                            {collectLines.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCollectLines((prev) => prev.filter((_, i) => i !== lIdx))
                                }
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                title="মুছুন"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        {linePcs > 0 && (
                          <div className="text-[11px] font-bold text-[#1e3a5f] dark:text-sky-300">
                            হিসাব: {formatEggsTrayPcs(linePcs)} ({linePcs.toLocaleString("en-US")} পিস)
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Live Cumulative Preview */}
                <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-[#1e3a5f] space-y-1.5">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>বর্তমান ডিম স্টক:</span>
                    <span className="font-bold">
                      {formatEggsTrayPcs(basePieces)} ({basePieces.toLocaleString("en-US")} পিস)
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[#1e3a5f] dark:text-sky-400">
                    <span>নতুন যোগ হবে:</span>
                    <span className="font-bold">
                      +{formatEggsTrayPcs(incomingPiecesPreview)} ({incomingPiecesPreview.toLocaleString("en-US")} পিস)
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-sky-200 dark:border-[#1e3a5f] font-black text-sm text-[#1e3a5f] dark:text-sky-300">
                    <span>নতুন মোট ডিম স্টক:</span>
                    <span>
                      {formatEggsTrayPcs(basePieces + incomingPiecesPreview)} ({(basePieces + incomingPiecesPreview).toLocaleString("en-US")} পিস)
                    </span>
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
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>স্টকে যোগ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
        );
      })()}

      {/* Adjust Egg Stock Modal */}
      {isAdjustOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[90vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold m-0 text-white">ডিমের স্টক সমন্বয় — {adjustProductName}</h3>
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
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      খাঁচা (৩০ পিস)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={adjustTrays}
                      onChange={(e) => {
                        const t = Math.max(0, Math.floor(Number(e.target.value || 0)));
                        const p = Math.max(0, Math.floor(Number(adjustExtraPcs || 0)));
                        setAdjustTrays(e.target.value);
                        setAdjustPieces(String(t * 30 + p));
                      }}
                      className="w-full h-[42px] px-3 text-base bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-[#1e3a5f] dark:text-sky-400 font-black"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-amber-700 dark:text-amber-400 mb-1">
                      + অতিরিক্ত পিস
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={adjustExtraPcs}
                      onChange={(e) => {
                        const t = Math.max(0, Math.floor(Number(adjustTrays || 0)));
                        const p = Math.max(0, Math.floor(Number(e.target.value || 0)));
                        setAdjustExtraPcs(e.target.value);
                        setAdjustPieces(String(t * 30 + p));
                      }}
                      className="w-full h-[42px] px-3 text-base bg-slate-50 dark:bg-[#1e293b] border border-amber-300 dark:border-amber-700 rounded-xl text-amber-700 dark:text-amber-300 font-black"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    বর্তমান মোট ডিম (পিস) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={adjustPieces}
                    onChange={(e) => {
                      const total = Math.max(0, Math.floor(Number(e.target.value || 0)));
                      setAdjustPieces(e.target.value);
                      setAdjustTrays(String(Math.floor(total / 30)));
                      setAdjustExtraPcs(String(total % 30));
                    }}
                    className="w-full h-[42px] px-3 text-base bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-[#1e3a5f] dark:text-sky-400 font-black"
                  />
                  <div className="text-[11px] font-bold text-sky-700 dark:text-sky-400 mt-1">
                    প্রদর্শিত হবে: {formatEggsTrayPcs(Math.max(0, Math.floor(Number(adjustPieces || 0))))}
                  </div>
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
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm disabled:opacity-50"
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
