"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { BrandPrintLogo } from "@/components/brand-print-logo";
import { PrintModalPortal } from "@/components/print-modal-portal";
import { BRAND } from "@/lib/brand";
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
  Printer,
  Truck,
  User,
  Package,
  ExternalLink,
  AlertCircle,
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
import { CustomerModal } from "@/components/pos/customer-modal";
import { SupplierModal, SupplierData } from "@/components/suppliers/supplier-modal";

interface CustomerBarterRow {
  customer_id: number;
  customer_name: string;
  customer_mobile: string;
  customer_address: string;
  total_sales_bill: number;
  total_cash_paid: number;
  egg_installment_count?: number;
  total_egg_pieces: number;
  total_egg_trays: number;
  total_egg_value: number;
  current_receivable_due: number;
  customer_excess_credit: number;
  avg_egg_rate: number;
}

interface GeneralExchangeRow {
  id: number;
  reference_no: string;
  party_type: "CUSTOMER" | "SUPPLIER";
  party_id: number;
  party_name: string;
  party_mobile: string;
  party_company: string;
  date: string;
  given_summary: string;
  received_summary: string;
  given_total: number;
  received_total: number;
  cash_amount: number;
  cash_direction: "NONE" | "PAID" | "RECEIVED";
  payment_method: string;
  debit: number;
  credit: number;
  balance_after: number;
  note: string;
  clean_note: string;
}

interface SupplierItem {
  id: number;
  supplier_id: string;
  name: string;
  company: string;
  mobile: string;
  purchase_payable_amount: number;
}

interface EligibleProduct {
  id: number;
  product_name: string;
  quantity: number;
  unit: string;
  cost_price: number;
  sell_price: number;
  category: string;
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
  const [activeTab, setActiveTab] = useState<"general" | "receipts" | "customers" | "settlements">("general");
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [overview, setOverview] = useState<any>(null);
  const [customers, setCustomers] = useState<CustomerBarterRow[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [eligibleProducts, setEligibleProducts] = useState<EligibleProduct[]>([]);
  const [generalExchanges, setGeneralExchanges] = useState<GeneralExchangeRow[]>([]);
  const [dailyReceipts, setDailyReceipts] = useState<DailyReceiptRow[]>([]);
  const [settlements, setSettlements] = useState<SettlementRow[]>([]);
  const [eggStockPieces, setEggStockPieces] = useState(0);

  // Print Voucher State
  const [printVoucher, setPrintVoucher] = useState<any>(null);

  // Quick Add Customer / Supplier Modals
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);
  const [isAddSupplierOpen, setIsAddSupplierOpen] = useState(false);

  // General Exchange Modal State
  const [isGeneralModalOpen, setIsGeneralModalOpen] = useState(false);
  const [genForm, setGenForm] = useState({
    party_type: "CUSTOMER" as "CUSTOMER" | "SUPPLIER",
    party_id: "",
    given_enabled: true,
    given_product_id: "",
    given_name: "",
    given_qty: "1",
    given_unit: "বস্তা",
    given_rate: "0",
    received_enabled: true,
    received_product_id: "",
    received_name: "",
    received_qty: "1",
    received_unit: "খাঁচা",
    received_rate: "0",
    cash_direction: "NONE" as "NONE" | "PAID" | "RECEIVED",
    cash_amount: "0",
    payment_method: "Cash",
    date: new Date().toISOString().split("T")[0],
    note: "",
  });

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
  const [deleteTarget, setDeleteTarget] = useState<{
    id: number;
    reference_no: string;
    party_name: string;
    type: "GENERAL" | "EGG_RECEIPT";
  } | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const qs = new URLSearchParams();
      if (selectedCustomerId && selectedCustomerId !== "all") {
        qs.set("customer_id", selectedCustomerId);
      }
      const res = await fetch(`/api/feed-egg-exchange?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.status === "success" && json.data) {
        setOverview(json.data.overview);
        setCustomers(json.data.customers || []);
        setSuppliers(json.data.suppliers || []);
        setEligibleProducts(json.data.eligible_products || []);
        setGeneralExchanges(json.data.general_exchanges || []);
        setDailyReceipts(json.data.daily_receipts || []);
        setSettlements(json.data.settlements || []);
        setEggStockPieces(Number(json.data.unified_egg_stock?.total_pieces || 0));
      } else {
        toast.error(json.message || "বিনিময় ডাটা লোড ব্যর্থ", "ত্রুটি");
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

  useEffect(() => {
    if (typeof window === "undefined" || (customers.length === 0 && suppliers.length === 0)) return;
    const sp = new URLSearchParams(window.location.search);
    const act = sp.get("action");
    if (act === "receive") {
      const cid = sp.get("customer_id");
      if (cid) {
        setActiveTab("receipts");
        handleOpenReceive(Number(cid));
      }
    } else if (act === "general") {
      const pType = sp.get("party_type") === "SUPPLIER" ? "SUPPLIER" : "CUSTOMER";
      const pId = sp.get("party_id") || "";
      setActiveTab("general");
      setGenForm((p) => ({
        ...p,
        party_type: pType,
        party_id: pId || (pType === "CUSTOMER" ? String(customers[0]?.customer_id || "") : String(suppliers[0]?.id || "")),
      }));
      setIsGeneralModalOpen(true);
    }
    if (act) {
      window.history.replaceState({}, "", "/feed-egg-exchange");
    }
  }, [customers.length, suppliers.length]);

  const previewPieces = Math.round((parseFloat(form.qty || "0") || 0) * getUnitMult(form.unit));
  const previewValue = Number(((parseFloat(form.qty || "0") || 0) * (parseFloat(form.rate || "0") || 0)).toFixed(2));

  const filteredGeneralExchanges = useMemo(() => {
    if (!searchTerm.trim()) return generalExchanges;
    const q = searchTerm.toLowerCase();
    return generalExchanges.filter(
      (g) =>
        g.party_name.toLowerCase().includes(q) ||
        g.reference_no.toLowerCase().includes(q) ||
        g.given_summary.toLowerCase().includes(q) ||
        g.received_summary.toLowerCase().includes(q) ||
        g.note.toLowerCase().includes(q)
    );
  }, [generalExchanges, searchTerm]);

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

  const handleOpenGeneralModal = (defaultType?: "CUSTOMER" | "SUPPLIER", defaultPartyId?: number) => {
    const pType = defaultType || "CUSTOMER";
    const fallbackId =
      pType === "CUSTOMER"
        ? customers[0]?.customer_id
          ? String(customers[0].customer_id)
          : ""
        : suppliers[0]?.id
        ? String(suppliers[0].id)
        : "";
    setGenForm({
      party_type: pType,
      party_id: defaultPartyId ? String(defaultPartyId) : fallbackId,
      given_enabled: true,
      given_product_id: "",
      given_name: "",
      given_qty: "1",
      given_unit: "বস্তা",
      given_rate: "0",
      received_enabled: true,
      received_product_id: "",
      received_name: "",
      received_qty: "1",
      received_unit: "খাঁচা",
      received_rate: "0",
      cash_direction: "NONE",
      cash_amount: "0",
      payment_method: "Cash",
      date: new Date().toISOString().split("T")[0],
      note: "",
    });
    setIsGeneralModalOpen(true);
  };

  const handleGeneralSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!genForm.party_id) {
      toast.error("অনুগ্রহ করে কাস্টমার বা সরবরাহকারী নির্বাচন করুন", "সতর্কতা");
      return;
    }
    const gName = genForm.given_name.trim();
    const rName = genForm.received_name.trim();
    const blockedCheck = (s: string) => {
      const l = s.toLowerCase();
      if (l.includes("ফিড") || l.includes("feed")) return false;
      return l.includes("ভুট্টা") || l.includes("corn") || l.includes("বাচ্চা") || l.includes("chick");
    };
    if ((genForm.given_enabled && blockedCheck(gName)) || (genForm.received_enabled && blockedCheck(rName))) {
      toast.error("১ দিনের বাচ্চা ও ভুট্টা শুধুমাত্র ক্যাশ/নগদ লেনদেন — বিনিময় প্রযোজ্য নয়!", "নিয়ম সতর্কতা");
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch("/api/feed-egg-exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "GENERAL_EXCHANGE",
          party_type: genForm.party_type,
          party_id: Number(genForm.party_id),
          given: genForm.given_enabled && gName
            ? {
                product_id: genForm.given_product_id ? Number(genForm.given_product_id) : null,
                item_name: gName,
                qty: parseFloat(genForm.given_qty || "0") || 0,
                unit: genForm.given_unit || "পিস",
                rate: parseFloat(genForm.given_rate || "0") || 0,
              }
            : null,
          received: genForm.received_enabled && rName
            ? {
                product_id: genForm.received_product_id ? Number(genForm.received_product_id) : null,
                item_name: rName,
                qty: parseFloat(genForm.received_qty || "0") || 0,
                unit: genForm.received_unit || "পিস",
                rate: parseFloat(genForm.received_rate || "0") || 0,
              }
            : null,
          cash_direction: genForm.cash_direction,
          cash_amount: parseFloat(genForm.cash_amount || "0") || 0,
          payment_method: genForm.payment_method,
          date: genForm.date,
          note: genForm.note,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message, "সফল");
        setIsGeneralModalOpen(false);
        setActiveTab("general");
        await loadData();
      } else {
        toast.error(json.message || "সংরক্ষণ করা যায়নি", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setSubmitting(true);
      const qs = deleteTarget.type === "GENERAL" ? `id=${deleteTarget.id}&type=GENERAL` : `id=${deleteTarget.id}`;
      const res = await fetch(`/api/feed-egg-exchange?${qs}`, { method: "DELETE" });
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
              পণ্য ও ডিম বিনিময় (Exchange &amp; Barter)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              কাস্টমার ও সরবরাহকারীর সাথে পণ্য বিনিময় এবং ফিডের বকেয়ার বিপরীতে ধাপে ধাপে ডিম গ্রহণ ও হিসাব সমন্বয় (বাচ্চা ও ভুট্টা ব্যতীত)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => handleOpenGeneralModal()}
            className="h-[38px] px-4 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <ArrowRightLeft className="w-4 h-4 text-amber-300" />
            <span>নতুন বিনিময়</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenReceive()}
            className="h-[38px] px-4 rounded-xl border border-[#1e3a5f] bg-white dark:bg-slate-800 text-[#1e3a5f] dark:text-sky-300 hover:bg-sky-50 text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Egg className="w-4 h-4 text-amber-600" />
            <span>+ ডিম দিয়ে শোধ</span>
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
            { id: "general", label: `পণ্য বিনিময় (${generalExchanges.length})` },
            { id: "receipts", label: `ডিম দিয়ে শোধ (${dailyReceipts.length})` },
            { id: "customers", label: `কাস্টমার বিল ও ডিম হিসাব (${customers.length})` },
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

      {/* 3b. TAB 0: GENERAL EXCHANGES (Customer & Supplier Product/Value Exchanges) */}
      {activeTab === "general" && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden shadow-xs">
          <div className="px-4 py-2.5 bg-amber-50/70 dark:bg-amber-950/20 border-b border-amber-200 dark:border-amber-800/50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              ফিড, ডিম, ঔষধ ও যেকোনো অনুমোদিত পণ্য কাস্টমার বা সরবরাহকারীর সাথে বিনিময় করুন (১ দিনের বাচ্চা ও ভুট্টা শুধুমাত্র ক্যাশ — বিনিময় নয়)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="table-header-brand">
                  <th className="p-2.5">রেফারেন্স ও তারিখ</th>
                  <th className="p-2.5">পার্টি (কাস্টমার / সরবরাহকারী)</th>
                  <th className="p-2.5">যা দেওয়া হয়েছে</th>
                  <th className="p-2.5">যা নেওয়া হয়েছে</th>
                  <th className="p-2.5 text-right">ডেবিট (৳)</th>
                  <th className="p-2.5 text-right">ক্রেডিট (৳)</th>
                  <th className="p-2.5 text-center">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredGeneralExchanges.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 font-bold">
                      এখনো কোনো সাধারণ পণ্য বিনিময় রেকর্ড নেই। &quot;নতুন বিনিময়&quot; বাটনে ক্লিক করে যুক্ত করুন।
                    </td>
                  </tr>
                ) : (
                  filteredGeneralExchanges.map((g) => (
                    <tr key={g.id} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/50">
                      <td className="p-2.5 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#1e3a5f] dark:text-sky-300">{g.reference_no}</div>
                        <div className="text-[11px] text-slate-500">{formatBdDate(g.date)}</div>
                      </td>
                      <td className="p-2.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-black ${
                            g.party_type === "SUPPLIER"
                              ? "bg-amber-100 text-amber-900"
                              : "bg-sky-100 text-[#1e3a5f]"
                          }`}>
                            {g.party_type === "SUPPLIER" ? "সরবরাহকারী" : "কাস্টমার"}
                          </span>
                          <Link
                            href={g.party_type === "SUPPLIER" ? `/suppliers/${g.party_id}` : `/customers/${g.party_id}`}
                            className="font-bold text-[#1e3a5f] dark:text-sky-300 hover:underline inline-flex items-center gap-1"
                          >
                            <span>{g.party_name}</span>
                            <ExternalLink className="w-3 h-3 opacity-60" />
                          </Link>
                        </div>
                        {g.party_mobile && <div className="text-[10px] font-mono text-slate-400 mt-0.5">{g.party_mobile}</div>}
                      </td>
                      <td className="p-2.5 text-slate-700 dark:text-slate-300">{g.given_summary}</td>
                      <td className="p-2.5 text-slate-700 dark:text-slate-300">{g.received_summary}</td>
                      <td className="p-2.5 text-right font-mono font-bold text-rose-600">{g.debit > 0 ? formatBdCurrency(g.debit) : "—"}</td>
                      <td className="p-2.5 text-right font-mono font-bold text-[#1e3a5f] dark:text-sky-400">{g.credit > 0 ? formatBdCurrency(g.credit) : "—"}</td>
                      <td className="p-2.5 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <Link
                            href={g.party_type === "SUPPLIER" ? `/suppliers/${g.party_id}` : `/customers/${g.party_id}`}
                            className="p-1.5 rounded-lg text-[#1e3a5f] dark:text-sky-300 hover:bg-sky-50"
                            title="প্রোফাইল দেখুন"
                          >
                            <Users className="w-3.5 h-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setPrintVoucher({ kind: "GENERAL", row: g })}
                            className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-50 cursor-pointer"
                            title="ভাউচার প্রিন্ট"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                id: g.id,
                                reference_no: g.reference_no,
                                party_name: g.party_name,
                                type: "GENERAL",
                              })
                            }
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="বাতিল ও রিভার্স"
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
                          <Link
                            href={`/customers/${r.customer_id}`}
                            className="font-bold text-[#1e3a5f] dark:text-sky-300 hover:underline inline-flex items-center gap-1"
                          >
                            <span>{r.customer_name}</span>
                            <ExternalLink className="w-3 h-3 opacity-60" />
                          </Link>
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
                        <td className="p-2.5 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1">
                            <Link
                              href={`/customers/${r.customer_id}`}
                              className="p-1.5 rounded-lg text-[#1e3a5f] dark:text-sky-300 hover:bg-sky-50"
                              title="কাস্টমার প্রোফাইল"
                            >
                              <Users className="w-3.5 h-3.5" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => setPrintVoucher({ kind: "EGG", row: r })}
                              className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-50 cursor-pointer"
                              title="প্রিন্ট ভাউচার"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  id: r.id,
                                  reference_no: r.reference_no,
                                  party_name: r.customer_name,
                                  type: "EGG_RECEIPT",
                                })
                              }
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="বাতিল করুন"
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
                      <td className="p-2.5">
                        <Link href={`/customers/${s.customer_id}`} className="font-bold text-[#1e3a5f] dark:text-sky-300 hover:underline">
                          {s.customer_name}
                        </Link>
                      </td>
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

      {/* GENERAL PRODUCT EXCHANGE MODAL (Customer / Supplier) */}
      {isGeneralModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-3xl shadow-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden max-h-[92vh] flex flex-col">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-amber-300" />
                <div>
                  <h3 className="text-sm font-black m-0 text-white">নতুন পণ্য বিনিময় (কাস্টমার / সরবরাহকারী)</h3>
                  <p className="text-[11px] text-sky-100 m-0">ফিড, ডিম, ঔষধ ও অনুমোদিত পণ্য বিনিময় — বাচ্চা ও ভুট্টা ব্যতীত</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGeneralModalOpen(false)}
                className="w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleGeneralSubmit} className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              {/* Party Type & Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block font-bold mb-1.5">পার্টির ধরন</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setGenForm((p) => ({
                          ...p,
                          party_type: "CUSTOMER",
                          party_id: customers[0]?.customer_id ? String(customers[0].customer_id) : "",
                        }))
                      }
                      className={`h-[38px] rounded-xl font-bold flex items-center justify-center gap-1 cursor-pointer ${
                        genForm.party_type === "CUSTOMER"
                          ? "bg-[#1e3a5f] text-white"
                          : "bg-white dark:bg-slate-900 border border-slate-300 text-slate-600"
                      }`}
                    >
                      <User className="w-3.5 h-3.5" /> কাস্টমার
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setGenForm((p) => ({
                          ...p,
                          party_type: "SUPPLIER",
                          party_id: suppliers[0]?.id ? String(suppliers[0].id) : "",
                        }))
                      }
                      className={`h-[38px] rounded-xl font-bold flex items-center justify-center gap-1 cursor-pointer ${
                        genForm.party_type === "SUPPLIER"
                          ? "bg-[#1e3a5f] text-white"
                          : "bg-white dark:bg-slate-900 border border-slate-300 text-slate-600"
                      }`}
                    >
                      <Truck className="w-3.5 h-3.5" /> মহাজন
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold mb-1.5">
                    {genForm.party_type === "CUSTOMER" ? "কাস্টমার নির্বাচন করুন *" : "সরবরাহকারী / মহাজন নির্বাচন করুন *"}
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <CustomSelect
                        value={genForm.party_id}
                        onChange={(v) => setGenForm((p) => ({ ...p, party_id: String(v) }))}
                        options={
                          genForm.party_type === "CUSTOMER"
                            ? customers.map((c) => ({
                                value: String(c.customer_id),
                                label: c.customer_name,
                                subLabel: c.customer_mobile,
                                badge: c.current_receivable_due > 0 ? `পাওনা: ${formatBdCurrency(c.current_receivable_due)}` : undefined,
                              }))
                            : suppliers.map((s) => ({
                                value: String(s.id),
                                label: s.name,
                                subLabel: `${s.company ? `${s.company} • ` : ""}${s.mobile || ""}`,
                                badge: s.purchase_payable_amount > 0 ? `দেনা: ${formatBdCurrency(s.purchase_payable_amount)}` : undefined,
                              }))
                        }
                        placeholder="নির্বাচন করুন"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        genForm.party_type === "CUSTOMER"
                          ? setIsAddCustomerOpen(true)
                          : setIsAddSupplierOpen(true)
                      }
                      className="w-[42px] h-[42px] rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white flex items-center justify-center shrink-0 shadow-xs cursor-pointer transition-colors"
                      title={genForm.party_type === "CUSTOMER" ? "নতুন কাস্টমার যোগ করুন" : "নতুন সরবরাহকারী যোগ করুন"}
                    >
                      <Plus className="w-5 h-5 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              </div>

              {/* 2 Columns: Given vs Received */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Given Out */}
                <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-sky-950/20 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-[#1e3a5f] dark:text-sky-300 flex items-center gap-1.5">
                      <Package className="w-4 h-4" /> যা দেওয়া হচ্ছে (Given Out)
                    </span>
                    <input
                      type="checkbox"
                      checked={genForm.given_enabled}
                      onChange={(e) => setGenForm((p) => ({ ...p, given_enabled: e.target.checked }))}
                    />
                  </div>
                  {genForm.given_enabled && (
                    <>
                      <div>
                        <label className="block text-[10.5px] font-bold mb-1">ডাটাবেজ পণ্য থেকে বাছুন (ঐচ্ছিক)</label>
                        <CustomSelect
                          value={genForm.given_product_id}
                          onChange={(v) => {
                            const id = String(v);
                            const matched = eligibleProducts.find((x) => String(x.id) === id);
                            setGenForm((p) => ({
                              ...p,
                              given_product_id: id,
                              given_name: matched ? matched.product_name : p.given_name,
                              given_unit: matched ? matched.unit : p.given_unit,
                              given_rate: matched ? String(matched.sell_price || matched.cost_price || 0) : p.given_rate,
                            }));
                          }}
                          options={[
                            { value: "", label: "-- কাস্টম আইটেম লিখুন --" },
                            ...eligibleProducts.map((ep) => ({
                              value: String(ep.id),
                              label: ep.product_name,
                              subLabel: `স্টক: ${ep.quantity} ${ep.unit}`,
                            })),
                          ]}
                          placeholder="পণ্য নির্বাচন..."
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-bold mb-1">পণ্যের নাম *</label>
                        <input
                          type="text"
                          value={genForm.given_name}
                          onChange={(e) => setGenForm((p) => ({ ...p, given_name: e.target.value }))}
                          placeholder="যেমন: লেয়ার ফিড / ডিম / ঔষধ"
                          className="w-full h-[38px] px-3 rounded-xl border border-slate-300 bg-white dark:bg-slate-800"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <div>
                          <label className="block text-[10px] font-bold mb-0.5">পরিমাণ</label>
                          <input
                            type="number"
                            step="any"
                            value={genForm.given_qty}
                            onChange={(e) => setGenForm((p) => ({ ...p, given_qty: e.target.value }))}
                            className="w-full h-[36px] px-2 rounded-lg border border-slate-300 bg-white dark:bg-slate-800 font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold mb-0.5">একক</label>
                          <CustomSelect
                            value={genForm.given_unit}
                            onChange={(v) => setGenForm((p) => ({ ...p, given_unit: String(v) }))}
                            options={[
                              { value: "বস্তা", label: "বস্তা" },
                              { value: "মণ", label: "মণ" },
                              { value: "কেজি", label: "কেজি" },
                              { value: "খাঁচা", label: "খাঁচা" },
                              { value: "পিস", label: "পিস" },
                              { value: "বোতল", label: "বোতল" },
                            ]}
                            triggerClassName="h-[36px] text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold mb-0.5">দর (৳)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={genForm.given_rate}
                            onChange={(e) => setGenForm((p) => ({ ...p, given_rate: e.target.value }))}
                            className="w-full h-[36px] px-2 rounded-lg border border-slate-300 bg-white dark:bg-slate-800 font-bold"
                          />
                        </div>
                      </div>
                      <div className="text-right font-black text-[#1e3a5f] dark:text-sky-300">
                        মোট মূল্য: {formatBdCurrency((parseFloat(genForm.given_qty || "0") || 0) * (parseFloat(genForm.given_rate || "0") || 0))}
                      </div>
                    </>
                  )}
                </div>

                {/* Received In */}
                <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <Egg className="w-4 h-4" /> যা নেওয়া হচ্ছে (Received In)
                    </span>
                    <input
                      type="checkbox"
                      checked={genForm.received_enabled}
                      onChange={(e) => setGenForm((p) => ({ ...p, received_enabled: e.target.checked }))}
                    />
                  </div>
                  {genForm.received_enabled && (
                    <>
                      <div>
                        <label className="block text-[10.5px] font-bold mb-1">ডাটাবেজ পণ্য থেকে বাছুন (ঐচ্ছিক)</label>
                        <CustomSelect
                          value={genForm.received_product_id}
                          onChange={(v) => {
                            const id = String(v);
                            const matched = eligibleProducts.find((x) => String(x.id) === id);
                            setGenForm((p) => ({
                              ...p,
                              received_product_id: id,
                              received_name: matched ? matched.product_name : p.received_name,
                              received_unit: matched ? matched.unit : p.received_unit,
                              received_rate: matched ? String(matched.cost_price || matched.sell_price || 0) : p.received_rate,
                            }));
                          }}
                          options={[
                            { value: "", label: "-- কাস্টম আইটেম (যেমন: খালি বস্তা) --" },
                            ...eligibleProducts.map((ep) => ({
                              value: String(ep.id),
                              label: ep.product_name,
                              subLabel: `স্টক: ${ep.quantity} ${ep.unit}`,
                            })),
                          ]}
                          placeholder="পণ্য নির্বাচন..."
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-bold mb-1">পণ্যের নাম *</label>
                        <input
                          type="text"
                          value={genForm.received_name}
                          onChange={(e) => setGenForm((p) => ({ ...p, received_name: e.target.value }))}
                          placeholder="যেমন: বড় ডিম / খালি বস্তা / ফিড"
                          className="w-full h-[38px] px-3 rounded-xl border border-amber-300 bg-white dark:bg-slate-800"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <div>
                          <label className="block text-[10px] font-bold mb-0.5">পরিমাণ</label>
                          <input
                            type="number"
                            step="any"
                            value={genForm.received_qty}
                            onChange={(e) => setGenForm((p) => ({ ...p, received_qty: e.target.value }))}
                            className="w-full h-[36px] px-2 rounded-lg border border-amber-300 bg-white dark:bg-slate-800 font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold mb-0.5">একক</label>
                          <CustomSelect
                            value={genForm.received_unit}
                            onChange={(v) => setGenForm((p) => ({ ...p, received_unit: String(v) }))}
                            options={[
                              { value: "খাঁচা", label: "খাঁচা" },
                              { value: "হালি", label: "হালি" },
                              { value: "ডজন", label: "ডজন" },
                              { value: "পিস", label: "পিস" },
                              { value: "বস্তা", label: "বস্তা" },
                              { value: "মণ", label: "মণ" },
                              { value: "কেজি", label: "কেজি" },
                            ]}
                            triggerClassName="h-[36px] text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold mb-0.5">দর (৳)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={genForm.received_rate}
                            onChange={(e) => setGenForm((p) => ({ ...p, received_rate: e.target.value }))}
                            className="w-full h-[36px] px-2 rounded-lg border border-amber-300 bg-white dark:bg-slate-800 font-bold"
                          />
                        </div>
                      </div>
                      <div className="text-right font-black text-amber-800 dark:text-amber-300">
                        মোট মূল্য: {formatBdCurrency((parseFloat(genForm.received_qty || "0") || 0) * (parseFloat(genForm.received_rate || "0") || 0))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Optional Cash & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">নগদ টাকা সমন্বয় (ঐচ্ছিক)</label>
                  <CustomSelect
                    value={genForm.cash_direction}
                    onChange={(v) => setGenForm((p) => ({ ...p, cash_direction: v as any }))}
                    options={[
                      { value: "NONE", label: "নগদ টাকা নেই (শুধু পণ্য)" },
                      { value: "RECEIVED", label: "নগদ গ্রহণ করেছি (+)" },
                      { value: "PAID", label: "নগদ প্রদান করেছি (-)" },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">নগদ টাকা (৳)</label>
                  <input
                    type="number"
                    min="0"
                    disabled={genForm.cash_direction === "NONE"}
                    value={genForm.cash_amount}
                    onChange={(e) => setGenForm((p) => ({ ...p, cash_amount: e.target.value }))}
                    className="w-full h-[42px] px-3 rounded-xl border border-slate-300 bg-white dark:bg-slate-800 disabled:opacity-50 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">তারিখ</label>
                  <CustomDatePicker value={genForm.date} onChange={(val) => setGenForm((p) => ({ ...p, date: val }))} />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">নোট / মন্তব্য</label>
                <input
                  type="text"
                  value={genForm.note}
                  onChange={(e) => setGenForm((p) => ({ ...p, note: e.target.value }))}
                  placeholder="বিনিময় সংক্রান্ত বিস্তারিত..."
                  className="w-full h-[42px] px-3 rounded-xl border border-slate-300 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsGeneralModalOpen(false)}
                  className="px-4 h-[40px] rounded-xl bg-red-600 text-white font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 h-[40px] rounded-xl bg-[#1e3a5f] text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>বিনিময় সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINT EXCHANGE VOUCHER MODAL */}
      {printVoucher && (() => {
        const isGen = printVoucher.kind === "GENERAL";
        const r = printVoucher.row;
        const sheet = (
          <div className="bg-white text-slate-900 p-6 flex flex-col justify-between min-h-[260mm] text-xs">
            <div className="space-y-4">
              <div className="text-center border-b-2 border-[#1e3a5f] pb-3">
                <div className="text-[11px] font-bold text-[#1e3a5f] mb-1">বিসমিল্লাহির রাহমানির রাহীম</div>
                <div className="flex justify-center mb-1.5">
                  <BrandPrintLogo size="lg" />
                </div>
                <p className="text-[10.5px] font-bold text-amber-800">{BRAND.PROPRIETOR_BN} • {BRAND.DEALER_BN}</p>
                <p className="text-[10px] text-slate-600">{BRAND.ADDRESS_BN}</p>
                <div className="mt-2 inline-block px-4 py-1 bg-[#1e3a5f] text-white font-bold text-[11px]">
                  {isGen ? "পণ্য বিনিময় ও হিসাব সমন্বয় ভাউচার" : "ডিম বিনিময় ও বকেয়া সমন্বয় ভাউচার"}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 border border-slate-300 bg-slate-50">
                <div>
                  <span className="text-slate-500 block text-[10px]">ভাউচার নং:</span>
                  <strong className="font-mono">{r.reference_no}</strong>
                  <span className="text-slate-500 block text-[10px] mt-1">তারিখ:</span>
                  <strong>{formatBdDate(r.date)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">পার্টি:</span>
                  <strong>{isGen ? r.party_name : r.customer_name}</strong>
                  <span className="text-slate-500 block text-[10px] mt-1">মোবাইল:</span>
                  <span className="font-mono">{isGen ? r.party_mobile : r.customer_mobile}</span>
                </div>
              </div>

              <table className="w-full border-collapse border border-[#1e3a5f]">
                <thead>
                  <tr className="bg-[#1e3a5f] text-white font-bold">
                    <th className="p-2 border border-[#1e3a5f] text-left">বিবরণ</th>
                    <th className="p-2 border border-[#1e3a5f] text-right">পরিমাণ / তথ্য</th>
                    <th className="p-2 border border-[#1e3a5f] text-right">মূল্য (৳)</th>
                  </tr>
                </thead>
                <tbody>
                  {isGen ? (
                    <>
                      <tr>
                        <td className="p-2 border border-slate-300 font-bold">প্রদত্ত পণ্য (Given Out)</td>
                        <td className="p-2 border border-slate-300 text-right">{r.given_summary}</td>
                        <td className="p-2 border border-slate-300 text-right font-mono">{formatBdCurrency(r.given_total)}</td>
                      </tr>
                      <tr>
                        <td className="p-2 border border-slate-300 font-bold">গৃহীত পণ্য (Received In)</td>
                        <td className="p-2 border border-slate-300 text-right">{r.received_summary}</td>
                        <td className="p-2 border border-slate-300 text-right font-mono">{formatBdCurrency(r.received_total)}</td>
                      </tr>
                    </>
                  ) : (
                    <tr>
                      <td className="p-2 border border-slate-300 font-bold">{r.egg_grade}</td>
                      <td className="p-2 border border-slate-300 text-right">{r.qty} {getUnitBn(r.unit)} ({r.pieces} পিস)</td>
                      <td className="p-2 border border-slate-300 text-right font-mono font-bold">{formatBdCurrency(r.total_value)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-auto pt-8 grid grid-cols-2 gap-12 text-center font-bold text-slate-700">
              <div className="border-t border-dotted border-slate-500 pt-1">গ্রাহক / পার্টির স্বাক্ষর</div>
              <div className="border-t border-dotted border-slate-500 pt-1">কর্তৃপক্ষের স্বাক্ষর</div>
            </div>
          </div>
        );

        return (
          <>
            <div className="no-print fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
                <div className="modal-header-brand px-5 py-3 flex items-center justify-between text-white">
                  <span className="font-bold text-sm">বিনিময় ভাউচার প্রিভিউ: {r.reference_no}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-3 py-1 rounded-lg bg-amber-400 text-[#0f1f38] text-xs font-black flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> প্রিন্ট
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintVoucher(null)}
                      className="w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="overflow-y-auto flex-1">{sheet}</div>
              </div>
            </div>
            <PrintModalPortal isOpen={true}>{sheet}</PrintModalPortal>
          </>
        );
      })()}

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
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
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
                  <button
                    type="button"
                    onClick={() => setIsAddCustomerOpen(true)}
                    className="w-[42px] h-[42px] rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white flex items-center justify-center shrink-0 shadow-xs cursor-pointer transition-colors"
                    title="নতুন কাস্টমার যোগ করুন"
                  >
                    <Plus className="w-5 h-5 stroke-[2.5]" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">ডিমের ধরন / গ্রেড</label>
                  <CustomSelect
                    value={form.egg_grade}
                    onChange={(v) => {
                      const nextGrade = String(v);
                      const isSmall = nextGrade.includes("ছোট");
                      const nextRate =
                        form.unit === "khacha"
                          ? isSmall
                            ? "264"
                            : "285"
                          : form.unit === "hali"
                          ? isSmall
                            ? "35.2"
                            : "38"
                          : isSmall
                          ? "8.8"
                          : "9.5";
                      setForm((p) => ({ ...p, egg_grade: nextGrade, rate: nextRate }));
                    }}
                    options={[
                      { value: "বড় ডিম", label: "বড় ডিম (Large)" },
                      { value: "ছোট ডিম", label: "ছোট ডিম (Small)" },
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
                      const isSmall = form.egg_grade.includes("ছোট");
                      const defaultRate =
                        nextU === "khacha"
                          ? isSmall
                            ? "264"
                            : "285"
                          : nextU === "hali"
                          ? isSmall
                            ? "35.2"
                            : "38"
                          : isSmall
                          ? "8.8"
                          : "9.5";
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
        title={deleteTarget?.type === "GENERAL" ? "পণ্য বিনিময় বাতিল করুন" : "ডিম বিনিময় বাতিল করুন"}
        itemName={deleteTarget ? `${deleteTarget.reference_no} (${deleteTarget.party_name})` : ""}
        isLoading={submitting}
      />

      <CustomerModal
        isOpen={isAddCustomerOpen}
        onClose={() => setIsAddCustomerOpen(false)}
        onCustomerCreated={(created) => {
          toast.success(`"${created.customer_name}" কাস্টমার যুক্ত হয়েছে!`, "সফল");
          if (isGeneralModalOpen) {
            setGenForm((p) => ({ ...p, party_type: "CUSTOMER", party_id: String(created.id) }));
          }
          if (isReceiveOpen) {
            setForm((p) => ({ ...p, customer_id: String(created.id) }));
          }
          loadData();
        }}
      />

      <SupplierModal
        isOpen={isAddSupplierOpen}
        onClose={() => setIsAddSupplierOpen(false)}
        onSupplierCreated={(created: SupplierData) => {
          toast.success(`"${created.name}" সরবরাহকারী যুক্ত হয়েছে!`, "সফল");
          setGenForm((p) => ({ ...p, party_type: "SUPPLIER", party_id: String(created.id) }));
          loadData();
        }}
      />
    </div>
  );
}
