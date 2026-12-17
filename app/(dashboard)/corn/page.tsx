"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Wheat,
  Plus,
  ShoppingCart,
  Package,
  Coins,
  TrendingUp,
  History,
  X,
  Loader2,
  Pencil,
  Trash2,
  AlertCircle,
  CheckCircle2,
  UserCheck,
  Tag,
} from "lucide-react";
import { formatBdCurrency, formatBdDate } from "@/lib/utils";
import { CustomSelect } from "@/components/ui/custom-select";
import { CustomDatePicker } from "@/components/ui/date-picker";
import { PageSkeleton, DeleteConfirmModal } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { SupplierModal, SupplierData } from "@/components/suppliers/supplier-modal";

interface CornProduct {
  id: number;
  product_name: string;
  product_code: string;
  quantity: number;
  unit: string;
  bag_weight_kg: number;
  equivalent_kg: number;
  equivalent_mon: number;
  cost_price: number;
  sell_price: number;
  stock_value: number;
  category_id: number;
  category_name: string;
}

interface CornPurchaseRow {
  id: number;
  purchase_id: string;
  date: string;
  supplier_id: number;
  supplier_name: string;
  supplier_company: string;
  product_name: string;
  quantity: number;
  unit: string;
  cost_price: number;
  total_amount: number;
  paid_amount: number;
  due_amount: number;
  payment_method: string;
}

interface CornSaleRow {
  id: number;
  order_id: number;
  order_no: string;
  date: string;
  customer_id: number;
  customer_name: string;
  product_name: string;
  quantity: number;
  selling_price: number;
  total_amount: number;
}

interface SupplierItem {
  id: number;
  supplier_id: string;
  name: string;
  company: string;
  mobile: string;
  purchase_payable_amount: number;
}

interface CornData {
  summary: {
    total_products: number;
    total_corn_types?: number;
    total_stock_bags: number;
    total_stock_kg: number;
    total_stock_mon: number;
    total_stock_value: number;
    total_purchased_amount: number;
    total_sold_amount: number;
  };
  corn_products: CornProduct[];
  stocked_corn_products?: CornProduct[];
  corn_types?: CornProduct[];
  purchase_history: CornPurchaseRow[];
  sales_history: CornSaleRow[];
  suppliers: SupplierItem[];
}

export default function CornStockPage() {
  const { toast } = useToast();
  const [data, setData] = useState<CornData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"stock" | "purchases" | "sales" | "types">("stock");

  // Stock-In Modal
  const [isStockInOpen, setIsStockInOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedProdId, setSelectedProdId] = useState("");
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [stockUnit, setStockUnit] = useState<"bag" | "mon" | "kg" | "gram">("bag");
  const [stockAmount, setStockAmount] = useState("10");
  const [stockExtraKg, setStockExtraKg] = useState("");
  const [costPerUnit, setCostPerUnit] = useState("1550");
  const [paidAmount, setPaidAmount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [stockDate, setStockDate] = useState(new Date().toISOString().split("T")[0]);
  const [stockNote, setStockNote] = useState("");

  // New Corn Product Modal
  const [isCreateProdOpen, setIsCreateProdOpen] = useState(false);
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
  const [newProdName, setNewProdName] = useState("");
  const [newProdCost, setNewProdCost] = useState("1550");
  const [newProdSell, setNewProdSell] = useState("1700");

  // Edit / Delete Corn Type Modal
  const [editingProd, setEditingProd] = useState<CornProduct | null>(null);
  const [deleteCornTarget, setDeleteCornTarget] = useState<CornProduct | null>(null);
  const [deletingCorn, setDeletingCorn] = useState(false);
  const [editName, setEditName] = useState("");
  const [editCost, setEditCost] = useState("");
  const [editSell, setEditSell] = useState("");
  const [editQty, setEditQty] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/corn");
      const json = await res.json();
      if (res.ok && json.status === "success") {
        setData(json.data);
        if (json.data.corn_products?.length > 0 && !selectedProdId) {
          const first = json.data.corn_products[0];
          setSelectedProdId(String(first.id));
          setCostPerUnit(String(first.cost_price || 1550));
        }
        if (json.data.suppliers?.length > 0 && !selectedSupplierId) {
          setSelectedSupplierId(String(json.data.suppliers[0].id));
        }
      } else {
        toast.error(json.message || "ভুট্টা স্টক লোড করা যায়নি", "ত্রুটি");
      }
    } catch {
      toast.error("সার্ভার সংযোগে সমস্যা", "ত্রুটি");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const allCornTypes = useMemo(() => data?.corn_types || data?.corn_products || [], [data]);
  const stockedCornList = useMemo(
    () => data?.stocked_corn_products || allCornTypes.filter((p) => p.quantity > 0),
    [data, allCornTypes]
  );

  const selectedProduct = useMemo(() => {
    return allCornTypes.find((p) => String(p.id) === String(selectedProdId)) || null;
  }, [allCornTypes, selectedProdId]);

  const computedPreview = useMemo(() => {
    const qtyNum = parseFloat(stockAmount) || 0;
    const extraKgNum = stockUnit === "mon" || stockUnit === "bag" ? Math.max(0, parseFloat(stockExtraKg) || 0) : 0;
    const rateNum = parseFloat(costPerUnit) || 0;
    const bagWeight = selectedProduct?.bag_weight_kg || 50;

    let eqBags = qtyNum;
    let eqKg = qtyNum * bagWeight + extraKgNum;
    let billUnits = qtyNum;
    if (stockUnit === "bag") {
      eqKg = qtyNum * bagWeight + extraKgNum;
      eqBags = bagWeight > 0 ? eqKg / bagWeight : qtyNum;
      billUnits = eqBags;
    } else if (stockUnit === "mon") {
      eqKg = qtyNum * 40 + extraKgNum;
      eqBags = bagWeight > 0 ? eqKg / bagWeight : 0;
      billUnits = eqKg / 40;
    } else if (stockUnit === "kg") {
      eqKg = qtyNum;
      eqBags = bagWeight > 0 ? eqKg / bagWeight : 0;
      billUnits = qtyNum;
    } else if (stockUnit === "gram") {
      eqKg = qtyNum / 1000;
      eqBags = bagWeight > 0 ? eqKg / bagWeight : 0;
      billUnits = qtyNum;
    }
    const eqMon = eqKg / 40;
    const totalBill = Number((billUnits * rateNum).toFixed(2));
    const due = Math.max(0, totalBill - (parseFloat(paidAmount) || 0));
    return { eqBags, eqKg, eqMon, totalBill, due };
  }, [stockAmount, stockExtraKg, costPerUnit, paidAmount, stockUnit, selectedProduct]);

  const openStockInModal = (prod?: CornProduct) => {
    const target = prod || allCornTypes[0];
    if (target) {
      setSelectedProdId(String(target.id));
      setCostPerUnit(String(target.cost_price || 1550));
    }
    if (!selectedSupplierId && data?.suppliers?.length) {
      setSelectedSupplierId(String(data.suppliers[0].id));
    }
    setStockUnit("bag");
    setStockAmount("10");
    setStockExtraKg("");
    setPaidAmount("0");
    setPaymentMethod("Cash");
    setStockDate(new Date().toISOString().split("T")[0]);
    setStockNote("");
    setIsStockInOpen(true);
  };

  const handleStockInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProdId || !selectedSupplierId) {
      toast.error("ভুট্টা পণ্য ও সরবরাহকারী নির্বাচন করুন", "সতর্কতা");
      return;
    }
    try {
      setSubmitting(true);
      const res = await fetch("/api/corn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_id: Number(selectedProdId),
          supplier_id: Number(selectedSupplierId),
          unit: stockUnit,
          amount: parseFloat(stockAmount) || 0,
          extra_kg: stockUnit === "mon" || stockUnit === "bag" ? Math.max(0, parseFloat(stockExtraKg) || 0) : 0,
          bag_weight_kg: selectedProduct?.bag_weight_kg || 50,
          cost_price_per_unit: parseFloat(costPerUnit) || 0,
          paid_amount: parseFloat(paidAmount) || 0,
          payment_method: paymentMethod,
          date: stockDate,
          note: stockNote.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "ভুট্টা স্টক সফলভাবে যুক্ত হয়েছে!", "সফল");
        setIsStockInOpen(false);
        setActiveTab("stock");
        await loadData();
      } else {
        toast.error(json.message || "সংরক্ষণ করা যায়নি", "ব্যর্থ");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার এরর", "ত্রুটি");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCornType = async () => {
    if (!deleteCornTarget) return;
    try {
      setDeletingCorn(true);
      const res = await fetch(`/api/corn?id=${deleteCornTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "ভুট্টার ধরন মুছে ফেলা হয়েছে", "সফল");
        setDeleteCornTarget(null);
        await loadData();
      } else {
        toast.error(json.message || "মুছে ফেলা যায়নি", "ত্রুটি");
      }
    } finally {
      setDeletingCorn(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdName.trim()) {
      toast.error("পণ্য নাম লিখুন", "সতর্কতা");
      return;
    }
    try {
      setSubmitting(true);
      const res = await fetch("/api/corn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_PRODUCT",
          product_name: newProdName.trim(),
          cost_price: parseFloat(newProdCost) || 0,
          sell_price: parseFloat(newProdSell) || 0,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message, "সফল");
        setIsCreateProdOpen(false);
        if (json.id) {
          setSelectedProdId(String(json.id));
          if (parseFloat(newProdCost) > 0) setCostPerUnit(String(parseFloat(newProdCost)));
        }
        setNewProdName("");
        await loadData();
      } else {
        toast.error(json.message || "তৈরি করা যায়নি", "ব্যর্থ");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProd) return;
    try {
      setSubmitting(true);
      const res = await fetch("/api/corn", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingProd.id,
          product_name: editName.trim(),
          cost_price: parseFloat(editCost) || 0,
          sell_price: parseFloat(editSell) || 0,
          quantity: parseFloat(editQty) || 0,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success("ভুট্টার তথ্য হালনাগাদ হয়েছে!", "সফল");
        setEditingProd(null);
        await loadData();
      } else {
        toast.error(json.message || "হালনাগাদ ব্যর্থ হয়েছে", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !data) {
    return <PageSkeleton />;
  }

  const summary = data?.summary || {
    total_products: 0,
    total_stock_bags: 0,
    total_stock_kg: 0,
    total_stock_mon: 0,
    total_stock_value: 0,
    total_purchased_amount: 0,
    total_sold_amount: 0,
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Wheat className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-tight m-0">
              ভুট্টার স্টক ও ক্রয়-বিক্রয় ব্যবস্থাপনা (Corn Trading)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 m-0">
              বস্তা, মণ (৪০ কেজি) ও কেজি হিসাব • ক্রয় ও বিক্রয়ের সাথে স্বয়ংক্রিয় স্টক সমন্বয়
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCreateProdOpen(true)}
            className="h-[38px] px-3 rounded-xl border border-[#1e3a5f] text-[#1e3a5f] dark:text-sky-300 dark:border-sky-700 hover:bg-sky-50 dark:hover:bg-sky-950/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন ভুট্টার ধরন</span>
          </button>

          <button
            type="button"
            onClick={() => openStockInModal()}
            className="h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ভুট্টা ক্রয় / স্টক ইন</span>
          </button>

          <Link
            href="/sales-portal"
            className="h-[38px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>ভুট্টা বিক্রয় পোর্টাল</span>
          </Link>
        </div>
      </div>

      {/* Cash Only Rule Banner */}
      <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-xs font-bold text-amber-900 dark:text-amber-300">
        <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
        <span>
          ব্যবসায়িক নীতি: ভুট্টা ও ১ দিনের বাচ্চা শুধুমাত্র নগদ / ক্রয়-বিক্রয় ক্যাশ লেনদেন — এখানে কোনো পণ্য বা ডিম বিনিময় (Exchange) প্রযোজ্য নয়।
        </span>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155]">
          <div className="flex items-center justify-between text-xs text-slate-500 font-bold mb-1">
            <span>মোট ভুট্টা মজুত</span>
            <Package className="w-4 h-4 text-[#1e3a5f] dark:text-sky-400" />
          </div>
          <div className="text-xl font-black text-[#1e3a5f] dark:text-sky-400">
            {summary.total_stock_bags.toLocaleString("en-US")} বস্তা
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-1">
            {summary.total_stock_mon.toFixed(1)} মণ • {summary.total_stock_kg.toLocaleString("en-US")} কেজি
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155]">
          <div className="flex items-center justify-between text-xs text-slate-500 font-bold mb-1">
            <span>বর্তমান স্টক মূল্য</span>
            <Coins className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-black text-slate-900 dark:text-white">
            {formatBdCurrency(summary.total_stock_value)}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-1">
            সক্রিয় ভুট্টা পণ্য: {summary.total_products} টি
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155]">
          <div className="flex items-center justify-between text-xs text-slate-500 font-bold mb-1">
            <span>মোট ভুট্টা ক্রয়</span>
            <History className="w-4 h-4 text-[#1e3a5f]" />
          </div>
          <div className="text-xl font-black text-slate-900 dark:text-white">
            {formatBdCurrency(summary.total_purchased_amount)}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-1">
            {data?.purchase_history?.length || 0} টি ক্রয় চালান
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155]">
          <div className="flex items-center justify-between text-xs text-slate-500 font-bold mb-1">
            <span>মোট ভুট্টা বিক্রয়</span>
            <TrendingUp className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-black text-amber-700 dark:text-amber-400">
            {formatBdCurrency(summary.total_sold_amount)}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-1">
            {data?.sales_history?.length || 0} টি বিক্রয় মেমো আইটেম
          </div>
        </div>
      </div>

      {/* Tabs (including dedicated ভুট্টার ধরন tab — Req 13) */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: "stock", label: `বর্তমান ভুট্টা স্টক (${stockedCornList.length})` },
          { key: "purchases", label: `ভুট্টা ক্রয় ইতিহাস (${data?.purchase_history?.length || 0})` },
          { key: "sales", label: `ভুট্টা বিক্রয় ইতিহাস (${data?.sales_history?.length || 0})` },
          { key: "types", label: `ভুট্টার ধরন (${allCornTypes.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key as any)}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              activeTab === t.key
                ? "bg-[#1e3a5f] text-white shadow-xs"
                : "bg-white dark:bg-[#0f172a] text-slate-600 dark:text-slate-300 border border-[#cbd5e1] dark:border-[#334155]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Current Stock (ONLY varieties with quantity > 0 — Synced 1:1 with Sales Portal!) */}
      {activeTab === "stock" && (
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold">
                  <th className="p-3">ভুট্টার বিবরণ</th>
                  <th className="p-3 text-center">বর্তমান মজুত</th>
                  <th className="p-3 text-center">মণ ও কেজি রূপান্তর</th>
                  <th className="p-3 text-right">ক্রয় দর (৳)</th>
                  <th className="p-3 text-right">বিক্রয় দর (৳)</th>
                  <th className="p-3 text-right">মোট স্টক মূল্য</th>
                  <th className="p-3 text-center">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {stockedCornList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 font-bold">
                      বর্তমানে কোনো ভুট্টা মজুত নেই। উপরে &quot;+ ভুট্টা ক্রয় / স্টক ইন&quot; বাটনে ক্লিক করে স্টক যোগ করুন।
                    </td>
                  </tr>
                ) : (
                  stockedCornList.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-3">
                        <div className="font-bold text-slate-900 dark:text-white">{p.product_name}</div>
                        <div className="text-[11px] font-mono text-slate-400">{p.product_code}</div>
                      </td>
                      <td className="p-3 text-center">
                        <span className="px-2.5 py-1 rounded-full bg-sky-50 dark:bg-sky-950/40 text-[#1e3a5f] dark:text-sky-300 font-extrabold">
                          {p.quantity} {p.unit}
                        </span>
                      </td>
                      <td className="p-3 text-center font-semibold text-slate-600 dark:text-slate-300">
                        {p.equivalent_mon.toFixed(2)} মণ ({p.equivalent_kg.toLocaleString("en-US")} কেজি)
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-slate-700 dark:text-slate-300">
                        {formatBdCurrency(p.cost_price)}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-[#1e3a5f] dark:text-sky-400">
                        {formatBdCurrency(p.sell_price)}
                      </td>
                      <td className="p-3 text-right font-mono font-black text-slate-900 dark:text-white">
                        {formatBdCurrency(p.stock_value)}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openStockInModal(p)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" /> স্টক ইন
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProd(p);
                              setEditName(p.product_name);
                              setEditCost(String(p.cost_price));
                              setEditSell(String(p.sell_price));
                              setEditQty(String(p.quantity));
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                            title="তথ্য সম্পাদনা"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Purchase History */}
      {activeTab === "purchases" && (
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold">
                  <th className="p-3">চালান ও তারিখ</th>
                  <th className="p-3">সরবরাহকারী</th>
                  <th className="p-3">পণ্য</th>
                  <th className="p-3 text-center">পরিমাণ</th>
                  <th className="p-3 text-right">দর (৳)</th>
                  <th className="p-3 text-right">মোট বিল</th>
                  <th className="p-3 text-right">বকেয়া</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data?.purchase_history || []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 font-bold">
                      এখনও কোনো ভুট্টা ক্রয়ের ইতিহাস নেই।
                    </td>
                  </tr>
                ) : (
                  (data?.purchase_history || []).map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-3">
                        <Link
                          href={`/purchases/${row.id}`}
                          className="font-mono font-bold text-[#1e3a5f] dark:text-sky-400 hover:underline"
                        >
                          {row.purchase_id}
                        </Link>
                        <div className="text-[11px] text-slate-400">{formatBdDate(row.date)}</div>
                      </td>
                      <td className="p-3">
                        <Link
                          href={`/suppliers/${row.supplier_id}`}
                          className="font-bold text-slate-900 dark:text-white hover:text-[#1e3a5f] dark:hover:text-sky-400 hover:underline"
                        >
                          {row.supplier_name}
                        </Link>
                        {row.supplier_company && (
                          <div className="text-[11px] text-slate-400">{row.supplier_company}</div>
                        )}
                      </td>
                      <td className="p-3 font-semibold">{row.product_name}</td>
                      <td className="p-3 text-center font-bold">
                        {row.quantity} {row.unit}
                      </td>
                      <td className="p-3 text-right font-mono">{formatBdCurrency(row.cost_price)}</td>
                      <td className="p-3 text-right font-mono font-bold">{formatBdCurrency(row.total_amount)}</td>
                      <td className="p-3 text-right font-mono font-bold text-rose-600">
                        {formatBdCurrency(row.due_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Sales History */}
      {activeTab === "sales" && (
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold">
                  <th className="p-3">মেমো নং ও তারিখ</th>
                  <th className="p-3">কাস্টমার</th>
                  <th className="p-3">পণ্য</th>
                  <th className="p-3 text-center">পরিমাণ</th>
                  <th className="p-3 text-right">দর (৳)</th>
                  <th className="p-3 text-right">মোট টাকা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data?.sales_history || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400 font-bold">
                      এখনও কোনো ভুট্টা বিক্রয় রেকর্ড নেই।
                    </td>
                  </tr>
                ) : (
                  (data?.sales_history || []).map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-3">
                        <Link
                          href={`/invoices/${row.order_id}`}
                          className="font-mono font-bold text-[#1e3a5f] dark:text-sky-400 hover:underline"
                        >
                          {row.order_no}
                        </Link>
                        <div className="text-[11px] text-slate-400">{formatBdDate(row.date)}</div>
                      </td>
                      <td className="p-3">
                        {row.customer_id ? (
                          <Link
                            href={`/customers/${row.customer_id}`}
                            className="font-bold text-slate-900 dark:text-white hover:text-[#1e3a5f] hover:underline flex items-center gap-1"
                          >
                            <UserCheck className="w-3.5 h-3.5 text-[#1e3a5f]" />
                            {row.customer_name}
                          </Link>
                        ) : (
                          row.customer_name
                        )}
                      </td>
                      <td className="p-3 font-semibold">{row.product_name}</td>
                      <td className="p-3 text-center font-bold">{row.quantity}</td>
                      <td className="p-3 text-right font-mono">{formatBdCurrency(row.selling_price)}</td>
                      <td className="p-3 text-right font-mono font-bold text-[#1e3a5f]">
                        {formatBdCurrency(row.total_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Corn Types Management (Edit & Delete — Req 13) */}
      {activeTab === "types" && (
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] overflow-hidden">
          <div className="px-4 py-2.5 bg-sky-50/70 dark:bg-sky-950/20 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#1e3a5f] dark:text-sky-300 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5" />
              ভুট্টার ধরন তালিকা ({allCornTypes.length} টি ধরন — ক্রয় / স্টক ইন ড্রপডাউনে স্বয়ংক্রিয়ভাবে দেখায়)
            </span>
            <button
              type="button"
              onClick={() => setIsCreateProdOpen(true)}
              className="px-3 py-1 rounded-lg bg-[#1e3a5f] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" /> নতুন ধরন
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold">
                  <th className="p-3 text-center w-14">ক্র: নং</th>
                  <th className="p-3">ভুট্টার ধরনের নাম</th>
                  <th className="p-3 text-center">বস্তা ওজন</th>
                  <th className="p-3 text-center">স্টক অবস্থা</th>
                  <th className="p-3 text-right">নির্ধারিত ক্রয় দর</th>
                  <th className="p-3 text-right">নির্ধারিত বিক্রয় দর</th>
                  <th className="p-3 text-center w-36">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {allCornTypes.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 font-bold">
                      কোনো ভুট্টার ধরন যুক্ত নেই। &quot;+ নতুন ভুট্টার ধরন&quot; বাটনে ক্লিক করে যোগ করুন।
                    </td>
                  </tr>
                ) : (
                  allCornTypes.map((p, idx) => (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-3 text-center font-bold text-slate-400">{idx + 1}</td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900 dark:text-white">{p.product_name}</div>
                        <div className="text-[11px] font-mono text-slate-400">{p.product_code}</div>
                      </td>
                      <td className="p-3 text-center font-semibold">{p.bag_weight_kg} কেজি</td>
                      <td className="p-3 text-center">
                        {p.quantity > 0 ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-[#1e3a5f] font-bold text-[11px]">
                            মজুত: {p.quantity} {p.unit}
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 font-bold text-[11px]">
                            স্টক ০ (ক্রয় বাকি)
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right font-mono font-semibold">{formatBdCurrency(p.cost_price)}</td>
                      <td className="p-3 text-right font-mono font-bold text-[#1e3a5f] dark:text-sky-400">
                        {formatBdCurrency(p.sell_price)}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProd(p);
                              setEditName(p.product_name);
                              setEditCost(String(p.cost_price));
                              setEditSell(String(p.sell_price));
                              setEditQty(String(p.quantity));
                            }}
                            className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 cursor-pointer"
                            title="সম্পাদনা করুন"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteCornTarget(p)}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                            title="মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal 1: Corn Stock-In */}
      {isStockInOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-6 py-4 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2">
                <Wheat className="w-5 h-5 text-amber-300" />
                <div>
                  <h3 className="font-bold text-base m-0 text-white">নতুন ভুট্টা স্টক যোগ / ক্রয় (Corn Stock-In)</h3>
                  <p className="text-[11px] text-sky-100 m-0">বস্তা, মণ (৪০ কেজি), কেজি বা গ্রামে ক্রয় করে স্টকে যুক্ত করুন</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsStockInOpen(false)}
                className="w-7 h-7 rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleStockInSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    ভুট্টার ধরন নির্বাচন করুন *
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <CustomSelect
                        options={allCornTypes.map((p) => ({
                          value: String(p.id),
                          label: p.product_name,
                          subLabel: `বর্তমান: ${p.quantity} ${p.unit}`,
                        }))}
                        value={selectedProdId}
                        onChange={(v) => {
                          setSelectedProdId(String(v));
                          const m = allCornTypes.find((p) => String(p.id) === String(v));
                          if (m && m.cost_price > 0) setCostPerUnit(String(m.cost_price));
                        }}
                        placeholder="ভুট্টা নির্বাচন করুন"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsCreateProdOpen(true)}
                      className="w-[42px] h-[42px] rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white flex items-center justify-center shrink-0 shadow-xs cursor-pointer transition-colors"
                      title="নতুন ভুট্টার ধরন যোগ করুন"
                    >
                      <Plus className="w-5 h-5 stroke-[2.5]" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    সরবরাহকারী / মহাজন নির্বাচন করুন *
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <CustomSelect
                        options={(data?.suppliers || []).map((s) => ({
                          value: String(s.id),
                          label: s.name,
                          subLabel: `${s.company ? `${s.company} • ` : ""}${s.mobile || ""}`,
                        }))}
                        value={selectedSupplierId}
                        onChange={(v) => setSelectedSupplierId(String(v))}
                        placeholder="-- সরবরাহকারী বেছে নিন --"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSupplierModalOpen(true)}
                      className="w-[42px] h-[42px] rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white flex items-center justify-center shrink-0 shadow-xs cursor-pointer transition-colors"
                      title="নতুন সরবরাহকারী যোগ করুন"
                    >
                      <Plus className="w-5 h-5 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2.5">
                <div className={stockUnit === "mon" || stockUnit === "bag" ? "col-span-4" : "col-span-4"}>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    স্টক একক (Unit) *
                  </label>
                  <CustomSelect
                    options={[
                      { value: "bag", label: "বস্তা (Bag)" },
                      { value: "mon", label: "মণ (৪০ কেজি)" },
                      { value: "kg", label: "কেজি (Kg)" },
                      { value: "gram", label: "গ্রাম (Gram)" },
                    ]}
                    value={stockUnit}
                    onChange={(v) => {
                      setStockUnit(v as any);
                      if (v !== "mon" && v !== "bag") setStockExtraKg("");
                    }}
                    placeholder="একক"
                  />
                </div>

                <div className={stockUnit === "mon" || stockUnit === "bag" ? "col-span-3" : "col-span-4"}>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    পরিমাণ ({stockUnit === "bag" ? "বস্তা" : stockUnit === "mon" ? "মণ" : stockUnit === "kg" ? "কেজি" : "গ্রাম"}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={stockAmount}
                    onChange={(e) => setStockAmount(e.target.value)}
                    className="w-full h-[42px] px-3 rounded-xl bg-white dark:bg-slate-800 border border-[#cbd5e1] dark:border-[#334155] text-xs font-bold"
                  />
                </div>

                {(stockUnit === "mon" || stockUnit === "bag") && (
                  <div className="col-span-2">
                    <label className="block text-xs font-bold text-amber-700 dark:text-amber-400 mb-1.5">
                      + কেজি
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="0"
                      value={stockExtraKg}
                      onChange={(e) => setStockExtraKg(e.target.value)}
                      className="w-full h-[42px] px-2.5 rounded-xl bg-amber-50/40 dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-xs font-bold text-amber-800"
                    />
                  </div>
                )}

                <div className={stockUnit === "mon" || stockUnit === "bag" ? "col-span-3" : "col-span-4"}>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    প্রতি {stockUnit === "bag" ? "বস্তা" : stockUnit === "mon" ? "মণ" : stockUnit === "kg" ? "কেজি" : "গ্রাম"} দর (৳) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={costPerUnit}
                    onChange={(e) => setCostPerUnit(e.target.value)}
                    className="w-full h-[42px] px-3 rounded-xl bg-white dark:bg-slate-800 border border-[#cbd5e1] dark:border-[#334155] text-xs font-bold"
                  />
                </div>
              </div>

              {/* Conversion Preview */}
              <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-2 text-xs">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-sky-100 dark:border-slate-700">
                    <span className="text-[10px] text-slate-500 block">বস্তা রূপান্তর</span>
                    <strong className="text-[#1e3a5f] dark:text-sky-300">{computedPreview.eqBags.toFixed(2)} বস্তা</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-sky-100 dark:border-slate-700">
                    <span className="text-[10px] text-slate-500 block">মণ রূপান্তর</span>
                    <strong className="text-amber-700 dark:text-amber-300">{computedPreview.eqMon.toFixed(2)} মণ</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-sky-100 dark:border-slate-700">
                    <span className="text-[10px] text-slate-500 block">কেজি রূপান্তর</span>
                    <strong className="text-[#1e3a5f] dark:text-sky-300">{computedPreview.eqKg.toFixed(2)} কেজি</strong>
                  </div>
                </div>
                <div className="flex justify-between font-bold pt-1 border-t border-sky-200 dark:border-slate-700">
                  <span>মোট ক্রয় বিল:</span>
                  <span className="text-[#1e3a5f] dark:text-sky-300 font-mono">{formatBdCurrency(computedPreview.totalBill)}</span>
                </div>
                <div className="flex justify-between font-bold text-rose-600">
                  <span>সাপ্লায়ার বকেয়া:</span>
                  <span className="font-mono">{formatBdCurrency(computedPreview.due)}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">নগদ পরিশোধ (৳)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    className="w-full h-[42px] px-3 rounded-xl bg-white dark:bg-slate-800 border border-[#cbd5e1] dark:border-[#334155] text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">পেমেন্ট মাধ্যম</label>
                  <CustomSelect
                    options={[
                      { value: "Cash", label: "নগদ (Cash)" },
                      { value: "Bank Transfer", label: "ব্যাংক (Bank)" },
                      { value: "bKash", label: "বিকাশ (bKash)" },
                    ]}
                    value={paymentMethod}
                    onChange={(v) => setPaymentMethod(String(v))}
                    placeholder="মাধ্যম"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">তারিখ</label>
                  <CustomDatePicker value={stockDate} onChange={setStockDate} />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">মন্তব্য (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={stockNote}
                  onChange={(e) => setStockNote(e.target.value)}
                  placeholder="যেমন: চালান নং বা গাড়ির তথ্য..."
                  className="w-full h-[42px] px-3 rounded-xl bg-white dark:bg-slate-800 border border-[#cbd5e1] dark:border-[#334155] text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsStockInOpen(false)}
                  className="px-4 h-[40px] rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 h-[40px] rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>স্টক ইন সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Create New Corn Product */}
      {isCreateProdOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden">
            <div className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm m-0 text-white">নতুন ভুট্টা পণ্য যোগ</h3>
              <button
                type="button"
                onClick={() => setIsCreateProdOpen(false)}
                className="w-7 h-7 rounded-full bg-[#dc2626] text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateProduct} className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">পণ্যের নাম *</label>
                <input
                  type="text"
                  required
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                  placeholder="যেমন: ভাঙ্গা ভুট্টা (৫০ কেজি বস্তা)"
                  className="w-full h-[42px] px-3 rounded-xl border border-[#cbd5e1] dark:border-[#334155] text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">ক্রয় দর প্রতি বস্তা (৳)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newProdCost}
                    onChange={(e) => setNewProdCost(e.target.value)}
                    className="w-full h-[42px] px-3 rounded-xl border border-[#cbd5e1] dark:border-[#334155] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">বিক্রয় দর প্রতি বস্তা (৳)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newProdSell}
                    onChange={(e) => setNewProdSell(e.target.value)}
                    className="w-full h-[42px] px-3 rounded-xl border border-[#cbd5e1] dark:border-[#334155] text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateProdOpen(false)}
                  className="px-4 h-[38px] rounded-xl bg-[#dc2626] text-white text-xs font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 h-[38px] rounded-xl bg-[#1e3a5f] text-white text-xs font-bold cursor-pointer"
                >
                  তৈরি করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Edit Corn Product */}
      {editingProd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden">
            <div className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm m-0 text-white">ভুট্টা পণ্য সম্পাদনা</h3>
              <button
                type="button"
                onClick={() => setEditingProd(null)}
                className="w-7 h-7 rounded-full bg-[#dc2626] text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">পণ্যের নাম *</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-[42px] px-3 rounded-xl border border-[#cbd5e1] dark:border-[#334155] text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold mb-1">মজুত ({editingProd.unit})</label>
                  <input
                    type="number"
                    step="any"
                    value={editQty}
                    onChange={(e) => setEditQty(e.target.value)}
                    className="w-full h-[42px] px-3 rounded-xl border border-[#cbd5e1] dark:border-[#334155] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">ক্রয় দর</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editCost}
                    onChange={(e) => setEditCost(e.target.value)}
                    className="w-full h-[42px] px-3 rounded-xl border border-[#cbd5e1] dark:border-[#334155] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">বিক্রয় দর</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editSell}
                    onChange={(e) => setEditSell(e.target.value)}
                    className="w-full h-[42px] px-3 rounded-xl border border-[#cbd5e1] dark:border-[#334155] text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProd(null)}
                  className="px-4 h-[38px] rounded-xl bg-[#dc2626] text-white text-xs font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 h-[38px] rounded-xl bg-[#1e3a5f] text-white text-xs font-bold cursor-pointer"
                >
                  আপডেট করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal 4: Quick Add Supplier */}
      <SupplierModal
        isOpen={isSupplierModalOpen}
        onClose={() => setIsSupplierModalOpen(false)}
        onSupplierCreated={(created: SupplierData) => {
          toast.success(`"${created.name}" সরবরাহকারী যুক্ত হয়েছে!`, "সফল");
          setSelectedSupplierId(String(created.id));
          loadData();
        }}
      />

      {/* Delete Corn Type Confirm Modal */}
      <DeleteConfirmModal
        isOpen={Boolean(deleteCornTarget)}
        onClose={() => setDeleteCornTarget(null)}
        onConfirm={handleDeleteCornType}
        title="ভুট্টার ধরন মুছে ফেলুন"
        itemName={deleteCornTarget?.product_name || ""}
        isLoading={deletingCorn}
      />
    </div>
  );
}
