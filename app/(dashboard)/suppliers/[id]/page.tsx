"use client";
import { BrandPrintLogo } from "@/components/brand-print-logo";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Truck,
  Phone,
  Mail,
  MapPin,
  Building2,
  Wallet,
  ShoppingCart,
  RotateCcw,
  Calendar,
  Plus,
  Loader2,
  Check,
  X,
  Hash,
  Printer,
  FileSpreadsheet,
  ArrowRightLeft,
  CalendarRange,
  AlertTriangle,
  Clock,
  SlidersHorizontal,
} from "lucide-react";
import { SharePrintButton } from "@/components/share-print-button";
import { DueScheduleEditor, EditableDueInstallment } from "@/components/due-schedule-editor";
import type { DueInstallmentItem } from "@/lib/unit-calculator";
import { BRAND } from "@/lib/brand";

interface LedgerItem {
  id: number;
  date: string;
  transaction_type: string;
  reference_type: string;
  reference_no: string | null;
  debit: number;
  credit: number;
  balance: number;
  note: string | null;
  created_at: string;
}
import { formatBdCurrency } from "@/lib/utils";
import { CustomDatePicker, CustomSelect , PageSkeleton } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

interface PurchaseItem {
  id: number;
  entry_type?: "PURCHASE" | "EXCHANGE" | "OPENING_DUE";
  purchase_id: string;
  referance_no: string | null;
  grand_subtotal: number;
  paid_amount: number;
  due_amount: number;
  date: string | null;
  created_at: string;
}

interface PaymentItem {
  id: number;
  paid_amount: number;
  discount_amount: number;
  due_amount: number;
  purchase_payable_amount: number;
  due_collection_date: string | null;
  payment_method: string | null;
  transaction_id: string | null;
  payment_status: string | null;
  created_at: string;
}

interface ReturnItem {
  id: number;
  purchase_id: number;
  product_id: number;
  product_name: string;
  product_code?: any;
  amount: number;
  quantity: number;
  date: string;
  created_at: string | null;
}

interface SupplierData {
  id: number;
  supplier_id: string;
  name: string;
  company: string;
  mobile: string;
  email: string | null;
  address: string;
  purchase_payable_amount: number;
  credit_limit?: number;
  remaining_credit_limit?: number;
  is_over_limit?: boolean;
  due_start_date?: string | null;
  due_end_date?: string | null;
  due_installments?: DueInstallmentItem[];
  due_schedule?: {
    hasSchedule: boolean;
    isOverdue: boolean;
    windowLabel: string;
    overdueDays: number;
    overdueAmount?: number;
    installments?: DueInstallmentItem[];
  };
  is_due_overdue?: boolean;
  status: string;
  supplier_status?: string;
  note?: string | null;
  created_at: string;
  kpi: {
    total_purchases: number;
    total_purchase_amount: number;
    total_paid_amount: number;
    total_purchase_due: number;
    current_payable: number;
    credit_limit?: number;
    remaining_credit_limit?: number;
    total_returns?: number;
    total_exchange_debit?: number;
    is_due_overdue?: boolean;
  };
  purchases: PurchaseItem[];
  supplier_due_collections: PaymentItem[];
  purchase_returns: ReturnItem[];
  party_ledger_entries?: LedgerItem[];
}

function parseMetaTag(raw: string | null | undefined, tag: string) {
  if (!raw) return null;
  const marker = `[${tag}:`;
  const i = raw.indexOf(marker);
  if (i === -1) return null;
  const end = raw.lastIndexOf("]");
  if (end <= i + marker.length) return null;
  try {
    return JSON.parse(raw.slice(i + marker.length, end));
  } catch {
    return null;
  }
}

function parseSupplierLedgerEntry(ple: LedgerItem) {
  const eexMeta = parseMetaTag(ple.note, "EEX_META");
  const eesMeta = parseMetaTag(ple.note, "EES_META");
  const cleanRawNote = (ple.note || "")
    .replace(/\|\s*\[EEX_META:[\s\S]*\]/g, "")
    .replace(/\|\s*\[EES_META:[\s\S]*\]/g, "")
    .replace(/\|\s*\[PEX_META:[\s\S]*\]/g, "")
    .replace(/\[EEX_META:[\s\S]*\]/g, "")
    .replace(/\[EES_META:[\s\S]*\]/g, "")
    .replace(/\[PEX_META:[\s\S]*\]/g, "")
    .trim();
  const unitBn =
    eexMeta?.unit === "khacha"
      ? "খাঁচা"
      : eexMeta?.unit === "hali"
      ? "হালি"
      : "পিস";
  const isEggExchange =
    ple.reference_type === "FEED_EGG_EXCHANGE" ||
    ple.reference_no?.startsWith("EEX-") ||
    Boolean(eexMeta);
  const isEggSettlement =
    ple.reference_type === "FEED_EGG_SETTLEMENT" ||
    ple.reference_no?.startsWith("EES-") ||
    Boolean(eesMeta);
  const isEggCarryover = ple.reference_type === "FEED_EGG_CARRYOVER";
  const isFeedPurchase =
    ple.reference_type === "PURCHASE" && ple.reference_no?.startsWith("FEED-");

  return {
    eexMeta,
    eesMeta,
    cleanRawNote,
    unitBn,
    isEggExchange,
    isEggSettlement,
    isEggCarryover,
    isFeedPurchase,
  };
}

export default function SupplierProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { toast } = useToast();

  const [supplier, setSupplier] = useState<SupplierData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"purchases" | "payments" | "returns" | "ledger">("purchases");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab]);

  // Pay Due Modal State
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [paidAmount, setPaidAmount] = useState("");
  const [discountAmount, setDiscountAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [transactionId, setTransactionId] = useState("");
  const [payNote, setPayNote] = useState("");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split("T")[0]);
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Limit & Schedule Quick Edit Modal
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    credit_limit: String(BRAND.DEFAULT_DUE_LIMIT),
    due_start_date: "",
    due_end_date: "",
  });
  const [scheduleInstallments, setScheduleInstallments] = useState<EditableDueInstallment[]>([]);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const openScheduleModal = () => {
    if (!supplier) return;
    setScheduleForm({
      credit_limit: String(supplier.credit_limit ?? BRAND.DEFAULT_DUE_LIMIT),
      due_start_date: supplier.due_start_date ? String(supplier.due_start_date).slice(0, 10) : "",
      due_end_date: supplier.due_end_date ? String(supplier.due_end_date).slice(0, 10) : "",
    });
    const existingInsts = supplier.due_installments || supplier.due_schedule?.installments || [];
    setScheduleInstallments(
      existingInsts.map((inst) => ({
        id: inst.id,
        amount: String(inst.amount),
        paid_amount: inst.paid_amount,
        start_date: inst.start_date || inst.end_date || "",
        end_date: inst.end_date || "",
        status: inst.status,
        note: inst.note || "",
      }))
    );
    setIsScheduleModalOpen(true);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplier) return;
    try {
      setSavingSchedule(true);
      const res = await fetch(`/api/suppliers/${supplier.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          credit_limit: scheduleForm.credit_limit,
          due_start_date: scheduleForm.due_start_date || null,
          due_end_date: scheduleForm.due_end_date || null,
          due_installments: scheduleInstallments.map((inst) => ({
            amount: parseFloat(inst.amount || "0") || 0,
            paid_amount: inst.paid_amount || 0,
            start_date: inst.start_date || null,
            end_date: inst.end_date,
            status: inst.status,
            note: inst.note || "",
          })),
        }),
      });
      const data = await res.json();
      if (res.ok && data.status === "success") {
        toast.success("সাপ্লায়ার দেনা লিমিট ও সময়সীমা সফলভাবে আপডেট হয়েছে!");
        setIsScheduleModalOpen(false);
        fetchSupplierProfile();
        if (typeof window !== "undefined") window.dispatchEvent(new Event("ih-notifications-refresh"));
      } else {
        toast.error(data.message || "আপডেট ব্যর্থ হয়েছে");
      }
    } catch {
      toast.error("সার্ভার যোগাযোগ ত্রুটি");
    } finally {
      setSavingSchedule(false);
    }
  };

  const fetchSupplierProfile = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/suppliers/${id}`);
      const data = await res.json();
      if (res.ok && data.status === "success") {
        setSupplier(data.data);
      } else {
        toast.error(data.message || "Supplier not found");
      }
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to load supplier profile");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSupplierProfile();
  }, [id]);

  const handleOpenPayModal = () => {
    setPaidAmount("");
    setDiscountAmount("");
    setPaymentMethod("Cash");
    setTransactionId("");
    setPayNote(supplier ? `Due payment to ${supplier.name}` : "");
    setPaymentDate(new Date().toISOString().split("T")[0]);
    setIsPayModalOpen(true);
  };

  const handlePayDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplier) return;

    const paidNum = parseFloat(paidAmount || "0");
    const discNum = parseFloat(discountAmount || "0");

    if (paidNum <= 0 && discNum <= 0) {
      toast.error("Please enter a valid paid or discount amount");
      return;
    }

    try {
      setSubmittingPayment(true);
      const res = await fetch("/api/suppliers/due-collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplier_id: supplier.id,
          paid_amount: paidNum,
          discount_amount: discNum,
          payment_method: paymentMethod,
          transaction_id: transactionId,
          due_collection_date: paymentDate,
          note: payNote,
        }),
      });

      const data = await res.json();
      if (res.ok && data.status === "success") {
        toast.success(data.message || "Supplier due payment recorded successfully!");
        setIsPayModalOpen(false);
        fetchSupplierProfile();
      } else {
        toast.error(data.message || "Failed to record payment");
      }
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to process payment");
    } finally {
      setSubmittingPayment(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-rose-600" />
        <p className="text-xs text-slate-500 font-medium">Loading supplier profile...</p>
      </div>
    );
  }

  if (!supplier) {
    return (
      <div className="p-8 text-center space-y-3">
        <div className="text-rose-600 font-bold">Supplier profile not found</div>
        <Link
          href="/suppliers"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Suppliers</span>
        </Link>
      </div>
    );
  }

  const currentPayable = supplier.kpi.current_payable;
  const numPaid = parseFloat(paidAmount || "0");
  const numDisc = parseFloat(discountAmount || "0");
  const modalRemainingPayable = Math.max(0, currentPayable - (numPaid + numDisc));

  if (loading && !supplier) {

    return <PageSkeleton />;

  }

  return (
    <div className="space-y-4">
      <div className="space-y-4 print:hidden">
      {/* 1. Header & Breadcrumb */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/suppliers"
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all shrink-0 cursor-pointer"
            title="Back to Suppliers List"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-xl font-bold text-slate-800 dark:text-white tracking-tight leading-tight m-0">
                {supplier.name}
              </h1>
              <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-mono text-[11px] font-bold border border-rose-200 dark:border-rose-900">
                {supplier.supplier_id}
              </span>
              {supplier.supplier_status === "CLOSED" && (
                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-black border border-amber-300">
                  আগের ক্লোজড সাপ্লায়ার
                </span>
              )}
              {supplier.is_over_limit && (
                <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-extrabold shadow-xs">
                  দেনা লিমিট ক্রস!
                </span>
              )}
              {supplier.is_due_overdue && (
                <span className="px-2 py-0.5 rounded-md bg-amber-600 text-white text-[10px] font-extrabold shadow-xs inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  বিলের মেয়াদ উত্তীর্ণ!
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              {supplier.company ? `${supplier.company} — ` : ""}Supplier Ledger &amp; Due Payment
            </p>
          </div>
        </div>

        {/* Action Buttons: Print Statement, Exchange & Pay Due */}
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto print:hidden">
          <Link
            href={`/feed-egg-exchange?action=general&party_type=SUPPLIER&party_id=${supplier.id}`}
            className="h-[38px] px-3 rounded-xl border border-[#1e3a5f] dark:border-sky-700 bg-sky-50 dark:bg-sky-950/30 hover:bg-sky-100 text-[#1e3a5f] dark:text-sky-300 text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
          >
            <ArrowRightLeft className="w-4 h-4" />
            <span>পণ্য বিনিময়</span>
          </Link>
          <button
            type="button"
            onClick={openScheduleModal}
            className="h-[38px] px-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#0f172a] hover:bg-amber-50 dark:hover:bg-slate-800 text-[#1e3a5f] dark:text-amber-300 text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            title="দেনা লিমিট ও পরিশোধের সময়সীমা সেট করুন"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600" />
            <span>লিমিট/তারিখ</span>
          </button>
          <SharePrintButton
            title={`সরবরাহকারী স্টেটমেন্ট — ${supplier.name} (${supplier.supplier_id})`}
            text={`মেসার্স ইমাম হাসমী (IH Poultry Feeds)\nসরবরাহকারী: ${supplier.name} (${supplier.company})\nমোবাইল: ${supplier.mobile}\nমোট ক্রয়: ${formatBdCurrency(supplier.kpi.total_purchase_amount)}\nমোট পরিশোধ: ${formatBdCurrency(supplier.kpi.total_paid_amount)}\nবর্তমান প্রদেয় দেনা: ${formatBdCurrency(supplier.kpi.current_payable)}\nদেনা লিমিট: ${formatBdCurrency(supplier.credit_limit ?? BRAND.DEFAULT_DUE_LIMIT)}`}
            label="শেয়ার"
            variant="outline"
            size="md"
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="h-[38px] px-3.5 rounded-xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#0f172a] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            title="Print Supplier Statement"
          >
            <Printer className="w-4 h-4 text-[#1e3a5f]" />
            <span>প্রিন্ট স্টেটমেন্ট</span>
          </button>
          <button
            type="button"
            onClick={handleOpenPayModal}
            className="h-[38px] px-4 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] active:scale-[0.98] text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
          >
            <Wallet className="w-4 h-4" />
            <span>Pay Due</span>
          </button>
        </div>
      </div>

      {/* 2. Supplier Details Card */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] p-4 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
              <Building2 className="w-4 h-4 text-rose-600" />
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">কোম্পানি</span>
              <span className="font-bold text-slate-800 dark:text-white">
                {supplier.company || "N/A"}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
              <Phone className="w-4 h-4 text-rose-600" />
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Mobile</span>
              <span className="font-bold text-slate-800 dark:text-white font-mono">
                {supplier.mobile || "N/A"}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
              <MapPin className="w-4 h-4 text-rose-600" />
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">ঠিকানা</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {supplier.address || "N/A"}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
              <Mail className="w-4 h-4 text-rose-600" />
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Email</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {supplier.email || "N/A"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Alert Banner when Over Limit or Due Schedule Overdue */}
      {(supplier.is_over_limit || supplier.is_due_overdue) && (
        <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              {supplier.is_over_limit && (
                <div className="font-black text-rose-800 dark:text-rose-300">
                  সতর্কতা: প্রদেয় দেনা ({formatBdCurrency(supplier.kpi.current_payable)}) নির্ধারিত লিমিট ({formatBdCurrency(supplier.credit_limit ?? BRAND.DEFAULT_DUE_LIMIT)}) অতিক্রম করেছে!
                </div>
              )}
              {supplier.is_due_overdue && supplier.due_schedule && (
                <div className="font-bold text-rose-700 dark:text-rose-300">
                  পরিশোধের সময়সীমা ({supplier.due_schedule.windowLabel}) {supplier.due_schedule.overdueDays} দিন আগে অতিক্রম হয়েছে — এখনো {formatBdCurrency(supplier.kpi.current_payable)} প্রদেয় বাকি।
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleOpenPayModal}
            className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            এখনই পরিশোধ করুন
          </button>
        </div>
      )}

      {/* 3. Dynamic KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-rose-200 dark:border-rose-900/50 bg-rose-50/20 dark:bg-rose-950/10 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
              বর্তমান বকেয়া দেনা (Payable)
            </div>
            <div className="text-xl font-black text-rose-700 dark:text-rose-400 mt-0.5">
              {formatBdCurrency(supplier.kpi.current_payable)}
            </div>
            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
              অবশিষ্ট লিমিট: {formatBdCurrency(supplier.kpi.remaining_credit_limit ?? Math.max(0, (supplier.credit_limit ?? BRAND.DEFAULT_DUE_LIMIT) - supplier.kpi.current_payable))}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-[#cbd5e1] dark:border-[#334155] shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              মোট ক্রয় মূল্য ({supplier.kpi.total_purchases} টি)
            </div>
            <div className="text-xl font-black text-slate-800 dark:text-white mt-0.5">
              {formatBdCurrency(supplier.kpi.total_purchase_amount)}
            </div>
            <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
              ক্রয় ফেরত: {formatBdCurrency(supplier.kpi.total_returns || 0)}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
            <ShoppingCart className="w-5 h-5" />
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-[#cbd5e1] dark:border-[#334155] shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              সরবরাহকারীকে মোট পরিশোধ
            </div>
            <div className="text-xl font-black text-[#1e3a5f] dark:text-sky-400 mt-0.5">
              {formatBdCurrency(supplier.kpi.total_paid_amount)}
            </div>
            <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
              বিনিময় সমন্বয়: {formatBdCurrency(supplier.kpi.total_exchange_debit || 0)}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-[#1e3a5f] dark:text-sky-400 flex items-center justify-center font-bold">
            ৳
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-amber-200 dark:border-amber-900/40 bg-amber-50/20 dark:bg-amber-950/10 shadow-xs flex items-center justify-between">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
              দেনা লিমিট ও সময়সীমা
            </div>
            <div className="text-lg font-black text-[#1e3a5f] dark:text-sky-300 mt-0.5 font-mono">
              {formatBdCurrency(supplier.credit_limit ?? BRAND.DEFAULT_DUE_LIMIT)}
            </div>
            <div className={`text-[10px] font-bold mt-0.5 truncate ${supplier.is_due_overdue ? "text-rose-600" : "text-slate-500 dark:text-slate-400"}`}>
              {supplier.due_schedule?.hasSchedule ? supplier.due_schedule.windowLabel : "তারিখ রেঞ্জ সেট করা হয়নি"}
            </div>
          </div>
          <button
            type="button"
            onClick={openScheduleModal}
            className="w-9 h-9 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0 cursor-pointer"
            title="লিমিট ও তারিখ রেঞ্জ পরিবর্তন করুন"
          >
            <CalendarRange className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Step-by-Step Due Installment Strip (when configured) */}
      {(supplier.due_installments || []).length > 0 && (
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-amber-200 dark:border-amber-900/50 p-3.5 shadow-xs space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-black text-[#1e3a5f] dark:text-sky-300 flex items-center gap-1.5">
              <CalendarRange className="w-4 h-4 text-amber-600" />
              ধাপে ধাপে দেনা পরিশোধের শিডিউল ({(supplier.due_installments || []).length} ধাপ)
            </span>
            <button
              type="button"
              onClick={openScheduleModal}
              className="text-[11px] font-bold text-[#1e3a5f] dark:text-amber-300 hover:underline cursor-pointer"
            >
              ধাপ পরিবর্তন / যোগ করুন →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {(supplier.due_installments || []).map((inst, i) => (
              <div
                key={inst.id || i}
                className={`p-2.5 rounded-xl border text-xs ${
                  inst.status === "PAID"
                    ? "bg-sky-50/70 dark:bg-sky-950/20 border-sky-200 dark:border-sky-800"
                    : inst.is_overdue
                    ? "bg-rose-50/80 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800"
                    : "bg-amber-50/50 dark:bg-amber-950/15 border-amber-200 dark:border-amber-900/40"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-black text-[#1e3a5f] dark:text-white">ধাপ #{i + 1}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-black ${
                      inst.status === "PAID"
                        ? "bg-[#1e3a5f] text-white"
                        : inst.is_overdue
                        ? "bg-rose-600 text-white"
                        : "bg-amber-500 text-white"
                    }`}
                  >
                    {inst.status === "PAID"
                      ? "পরিশোধিত"
                      : inst.is_overdue
                      ? `${inst.overdue_days} দিন উত্তীর্ণ`
                      : inst.status === "PARTIAL"
                      ? "আংশিক"
                      : "বকেয়া"}
                  </span>
                </div>
                <div className="font-mono font-black text-sm mt-1 text-slate-900 dark:text-white">
                  {formatBdCurrency(inst.amount)}
                  {inst.paid_amount > 0 && inst.status !== "PAID" && (
                    <span className="text-[10px] font-bold text-[#1e3a5f] dark:text-sky-300 ml-1">
                      (জমা: {formatBdCurrency(inst.paid_amount)})
                    </span>
                  )}
                </div>
                <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                  {inst.start_date && inst.start_date !== inst.end_date
                    ? `${inst.start_date} – ${inst.end_date}`
                    : inst.end_date}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("purchases")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === "purchases"
              ? "bg-[#1e3a5f] text-white shadow-xs"
              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
          }`}
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          <span>ক্রয় তালিকা ({supplier.purchases.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("payments")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === "payments"
              ? "bg-[#1e3a5f] text-white shadow-xs"
              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
          }`}
        >
          <Wallet className="w-3.5 h-3.5" />
          <span>বকেয়া পরিশোধ খতিয়ান ({supplier.supplier_due_collections.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("ledger")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
            activeTab === "ledger"
              ? "bg-[#1e3a5f] text-white shadow-xs"
              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>খতিয়ান লেজার ({supplier.party_ledger_entries?.length || 0})</span>
        </button>


      </div>

      {/* 5. Tab Content: Table */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
        {activeTab === "purchases" && (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="table-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-semibold uppercase tracking-wider whitespace-nowrap">
                    <th className="text-center w-[45px] p-[10px]">ক্র: নং</th>
                    <th className="p-[10px]">ক্রয় মেমো</th>
                    <th className="p-[10px]">রেফারেন্স নং</th>
                    <th className="p-[10px]">তারিখ</th>
                    <th className="text-right p-[10px]">মোট টাকা</th>
                    <th className="text-right p-[10px]">পরিশোধিত</th>
                    <th className="text-right p-[10px]">বকেয়া দেনা</th>
                    <th className="text-center p-[10px]">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                  {supplier.purchases.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center text-slate-400 font-medium p-[10px]">
                        No purchase records found for this supplier.
                      </td>
                    </tr>
                  ) : (
                    supplier.purchases.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((p, idx) => (
                      <tr
                        key={p.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                      >
                        <td className="text-center font-bold text-slate-400 p-[10px]">{(currentPage - 1) * pageSize + idx + 1}</td>
                        <td className="font-mono font-bold text-slate-800 dark:text-white whitespace-nowrap p-[10px]">
                          <span
                            className={`px-2 py-0.5 rounded-md border ${
                              p.entry_type === "EXCHANGE"
                                ? "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300"
                                : p.entry_type === "OPENING_DUE"
                                ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-sans"
                                : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                            }`}
                          >
                            {p.purchase_id}
                          </span>
                        </td>
                        <td className="text-slate-500 font-mono p-[10px]">
                          {p.referance_no || "-"}
                        </td>
                        <td className="text-slate-600 dark:text-slate-300 whitespace-nowrap p-[10px]">
                          {p.date ? new Date(p.date).toLocaleDateString("en-GB") : new Date(p.created_at).toLocaleDateString("en-GB")}
                        </td>
                        <td className="text-right font-bold text-slate-800 dark:text-white p-[10px]">
                          {formatBdCurrency(p.grand_subtotal)}
                        </td>
                        <td className="text-right font-bold text-[#1e3a5f] dark:text-sky-400 p-[10px]">
                          {formatBdCurrency(p.paid_amount)}
                        </td>
                        <td className="text-right font-black text-rose-600 dark:text-rose-400 p-[10px]">
                          {formatBdCurrency(p.due_amount)}
                        </td>
                        <td className="text-center p-[10px]">
                          {p.entry_type === "EXCHANGE" ? (
                            <button
                              type="button"
                              onClick={() => setActiveTab("ledger")}
                              className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 text-[11px] font-bold transition-all inline-block border border-amber-200 dark:border-amber-800 cursor-pointer"
                            >
                              লেজার দেখুন
                            </button>
                          ) : p.entry_type === "OPENING_DUE" ? (
                            <span className="text-[11px] text-slate-400 font-semibold">—</span>
                          ) : (
                            <Link
                              href={`/purchases/${p.id}`}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 text-[11px] font-bold transition-all inline-block border border-rose-200 dark:border-rose-900/50"
                            >
                              View Bill
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Compact Mobile Cards - Purchases */}
            <div className="block md:hidden space-y-2 p-2.5">
              {supplier.purchases.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400 font-medium">
                  No purchase records found for this supplier.
                </div>
              ) : (
                supplier.purchases.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-900/60 p-2.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-bold font-mono ${
                              p.entry_type === "EXCHANGE"
                                ? "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300"
                                : p.entry_type === "OPENING_DUE"
                                ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-sans"
                                : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white"
                            }`}
                          >
                            {p.purchase_id}
                          </span>
                          {p.referance_no && (
                            <span className="text-[10px] font-mono text-slate-500">
                              Ref: {p.referance_no}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                          {p.date ? new Date(p.date).toLocaleDateString("en-GB") : new Date(p.created_at).toLocaleDateString("en-GB")}
                        </div>
                      </div>

                      {p.entry_type === "EXCHANGE" ? (
                        <button
                          type="button"
                          onClick={() => setActiveTab("ledger")}
                          className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold shrink-0 cursor-pointer"
                        >
                          লেজার
                        </button>
                      ) : p.entry_type !== "OPENING_DUE" ? (
                        <Link
                          href={`/purchases/${p.id}`}
                          className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold shrink-0"
                        >
                          View Bill
                        </Link>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 bg-white dark:bg-[#0f172a] rounded-lg border border-slate-200/80 dark:border-slate-800 p-2 text-[11px]">
                      <div>
                        <span className="block text-[9.5px] text-slate-400">মোট টাকা</span>
                        <span className="font-bold text-slate-800 dark:text-white">{formatBdCurrency(p.grand_subtotal)}</span>
                      </div>
                      <div className="text-center">
                        <span className="block text-[9.5px] text-slate-400">পরিশোধিত</span>
                        <span className="font-bold text-[#1e3a5f] dark:text-sky-400">{formatBdCurrency(p.paid_amount)}</span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[9.5px] text-slate-400">বকেয়া দেনা</span>
                        <span className="font-black text-rose-600 dark:text-rose-400">{formatBdCurrency(p.due_amount)}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {activeTab === "payments" && (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="table-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-semibold uppercase tracking-wider whitespace-nowrap">
                    <th className="text-center w-[45px] p-[10px]">ক্র: নং</th>
                    <th className="p-[10px]">পরিশোধের তারিখ</th>
                    <th className="text-right p-[10px]">পূর্বের দেনা</th>
                    <th className="text-right p-[10px]">পরিশোধিত</th>
                    <th className="text-right p-[10px]">Discount</th>
                    <th className="text-right p-[10px]">অবশিষ্ট দেনা</th>
                    <th className="text-center p-[10px]">মাধ্যম</th>
                    <th className="text-center p-[10px]">ট্রানজেকশন আইডি</th>
                    <th className="text-center p-[10px]">স্ট্যাটাস</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                  {supplier.supplier_due_collections.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center text-slate-400 font-medium p-[10px]">
                        No due payment records found for this supplier.
                      </td>
                    </tr>
                  ) : (
                    supplier.supplier_due_collections.map((p, idx) => (
                      <tr
                        key={p.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                      >
                        <td className="text-center font-bold text-slate-400 p-[10px]">{idx + 1}</td>
                        <td className="font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap p-[10px]">
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-rose-600" />
                            <span>
                              {p.due_collection_date
                                ? new Date(p.due_collection_date).toLocaleDateString("en-GB")
                                : new Date(p.created_at).toLocaleDateString("en-GB")}
                            </span>
                          </div>
                        </td>
                        <td className="text-right font-medium text-slate-600 dark:text-slate-400 p-[10px]">
                          {formatBdCurrency(p.purchase_payable_amount)}
                        </td>
                        <td className="text-right font-black text-[#1e3a5f] dark:text-sky-400 p-[10px]">
                          {formatBdCurrency(p.paid_amount)}
                        </td>
                        <td className="text-right text-amber-600 dark:text-amber-400 p-[10px]">
                          {p.discount_amount > 0 ? formatBdCurrency(p.discount_amount) : "-"}
                        </td>
                        <td className="text-right font-bold text-rose-600 dark:text-rose-400 p-[10px]">
                          {formatBdCurrency(p.due_amount)}
                        </td>
                        <td className="text-center font-medium p-[10px]">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {p.payment_method || "Cash"}
                          </span>
                        </td>
                        <td className="text-center font-mono text-[11px] text-slate-500 p-[10px]">
                          {p.transaction_id || "-"}
                        </td>
                        <td className="text-center p-[10px]">
                          <span className="whitespace-nowrap inline-flex items-center shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/60 dark:text-sky-300">
                            {p.payment_status || "Paid"}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Compact Mobile Cards - Payments */}
            <div className="block md:hidden space-y-2 p-2.5">
              {supplier.supplier_due_collections.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400 font-medium">
                  No due payment records found for this supplier.
                </div>
              ) : (
                supplier.supplier_due_collections.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-900/60 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        <Calendar className="w-3.5 h-3.5 text-rose-600" />
                        <span>
                          {p.due_collection_date
                            ? new Date(p.due_collection_date).toLocaleDateString("en-GB")
                            : new Date(p.created_at).toLocaleDateString("en-GB")}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-300">
                          {p.payment_method || "Cash"}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/60 dark:text-sky-300">
                          {p.payment_status || "Paid"}
                        </span>
                      </div>
                    </div>

                    {p.transaction_id && (
                      <div className="text-[10px] font-mono text-slate-500">
                        Trx: {p.transaction_id}
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-1.5 bg-white dark:bg-[#0f172a] rounded-lg border border-slate-200/80 dark:border-slate-800 p-2 text-[11px]">
                      <div>
                        <span className="block text-[9.5px] text-slate-400">পূর্বের দেনা</span>
                        <span className="font-semibold text-slate-600 dark:text-slate-300">{formatBdCurrency(p.purchase_payable_amount)}</span>
                      </div>
                      <div className="text-center">
                        <span className="block text-[9.5px] text-slate-400">পরিশোধিত</span>
                        <span className="font-black text-[#1e3a5f] dark:text-sky-400">{formatBdCurrency(p.paid_amount)}</span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[9.5px] text-slate-400">অবশিষ্ট</span>
                        <span className="font-bold text-rose-600 dark:text-rose-400">{formatBdCurrency(p.due_amount)}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {activeTab === "returns" && (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="table-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-semibold uppercase tracking-wider whitespace-nowrap">
                    <th className="text-center w-[45px] p-[10px]">ক্র: নং</th>
                    <th className="p-[10px]">ফেরতের তারিখ</th>
                    <th className="p-[10px]">ক্রয় আইডি</th>
                    <th className="p-[10px]">ফেরতকৃত পণ্য</th>
                    <th className="text-center p-[10px]">পরিমাণ</th>
                    <th className="text-right p-[10px]">ফেরত / সমন্বয় মূল্য</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                  {supplier.purchase_returns.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center text-slate-400 font-medium p-[10px]">
                        No purchase return records found for this supplier.
                      </td>
                    </tr>
                  ) : (
                    supplier.purchase_returns.map((r, idx) => (
                      <tr
                        key={r.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                      >
                        <td className="text-center font-bold text-slate-400 p-[10px]">{idx + 1}</td>
                        <td className="text-slate-600 dark:text-slate-300 whitespace-nowrap p-[10px]">
                          {r.date ? new Date(r.date).toLocaleDateString("en-GB") : "N/A"}
                        </td>
                        <td className="font-mono font-bold text-slate-800 dark:text-white p-[10px]">
                          #{r.purchase_id}
                        </td>
                        <td className="p-[10px]">
                          <div className="font-bold text-slate-800 dark:text-white">{r.product_name}</div>
                        </td>
                        <td className="text-center font-bold text-slate-800 dark:text-white p-[10px]">
                          {r.quantity} pcs
                        </td>
                        <td className="text-right font-black text-rose-600 dark:text-rose-400 p-[10px]">
                          {formatBdCurrency(r.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Compact Mobile Cards - Returns */}
            <div className="block md:hidden space-y-2 p-2.5">
              {supplier.purchase_returns.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400 font-medium">
                  No purchase return records found for this supplier.
                </div>
              ) : (
                supplier.purchase_returns.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-900/60 p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-slate-800 dark:text-white truncate">{r.product_name}</div>
                      <div className="text-[10px] text-slate-500">
                        #{r.purchase_id} • {r.date ? new Date(r.date).toLocaleDateString("en-GB") : "N/A"} • {r.quantity} pcs
                      </div>
                    </div>
                    <div className="font-black text-xs text-rose-600 dark:text-rose-400 shrink-0">
                      {formatBdCurrency(r.amount)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {activeTab === "ledger" && (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="table-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-semibold uppercase tracking-wider whitespace-nowrap">
                    <th className="text-center w-[45px] p-[10px]">ক্র: নং</th>
                    <th className="p-[10px]">তারিখ</th>
                    <th className="p-[10px]">ভাউচার / রেফারেন্স নং</th>
                    <th className="p-[10px]">লেনদেনের ধরন</th>
                    <th className="p-[10px]">বিবরণ / নোট</th>
                    <th className="text-right p-[10px]">ডেবিট (৳)</th>
                    <th className="text-right p-[10px]">ক্রেডিট (৳)</th>
                    <th className="text-right p-[10px]">অবশিষ্ট পাওনা (৳)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                  {(!supplier.party_ledger_entries || supplier.party_ledger_entries.length === 0) ? (
                    <tr>
                      <td colSpan={8} className="text-center text-slate-400 font-medium p-[10px]">
                        এই সরবরাহকারীর কোনো লেজার রেকর্ড পাওয়া যায়নি।
                      </td>
                    </tr>
                  ) : (
                    supplier.party_ledger_entries.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((ple, idx) => {
                      const {
                        eexMeta,
                        eesMeta,
                        cleanRawNote,
                        unitBn,
                        isEggExchange,
                        isEggSettlement,
                        isEggCarryover,
                        isFeedPurchase,
                      } = parseSupplierLedgerEntry(ple);

                      return (
                        <tr
                          key={ple.id || idx}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          <td className="text-center font-bold text-slate-400 p-[10px]">
                            {(currentPage - 1) * pageSize + idx + 1}
                          </td>
                          <td className="text-slate-600 dark:text-slate-300 whitespace-nowrap p-[10px]">
                            {ple.date ? new Date(ple.date).toLocaleDateString("en-GB") : "-"}
                          </td>
                          <td className="font-mono font-bold text-slate-800 dark:text-white whitespace-nowrap p-[10px]">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                              {ple.reference_no || "-"}
                            </span>
                          </td>
                          <td className="font-bold text-slate-700 dark:text-slate-300 p-[10px]">
                            {isEggExchange ? (
                              <span className="whitespace-nowrap inline-flex items-center shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 gap-1">
                                🥚 ডিম বিনিময় (Egg Barter)
                              </span>
                            ) : isEggSettlement ? (
                              <span className="whitespace-nowrap inline-flex items-center shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-sky-100 text-[#1e3a5f] dark:bg-sky-950/70 dark:text-sky-300 border border-sky-300 dark:border-[#1e3a5f]/60 gap-1">
                                💵 অতিরিক্ত পাওনা শোধ
                              </span>
                            ) : isEggCarryover ? (
                              <span className="whitespace-nowrap inline-flex items-center shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300 border border-sky-300 dark:border-sky-700/60 gap-1">
                                🔁 পরবর্তী ফিডে সমন্বয়
                              </span>
                            ) : isFeedPurchase ? (
                              <span className="whitespace-nowrap inline-flex items-center shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200 dark:border-[#1e3a5f] gap-1">
                                📦 ফিড ক্রয়
                              </span>
                            ) : ple.reference_type === "PRODUCT_EXCHANGE" || ple.reference_no?.startsWith("PEX-") || ple.reference_no?.startsWith("EXC-") || ple.note?.includes("বিনিময়") ? (
                              <span className="whitespace-nowrap inline-flex items-center shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 gap-1">
                                🔄 পণ্য বিনিময় (Exchange)
                              </span>
                            ) : (
                              ple.transaction_type
                            )}
                          </td>
                          <td className="text-slate-700 dark:text-slate-300 min-w-[260px] whitespace-normal break-words p-[10px]">
                            {isEggExchange && eexMeta ? (
                              <div className="space-y-1">
                                <div className="font-bold text-slate-800 dark:text-white flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-sky-700 dark:text-sky-400">
                                    প্রদত্ত ডিম: {eexMeta.qty} {unitBn} ({Number(eexMeta.pieces || 0).toLocaleString("en-US")} পিস)
                                  </span>
                                  <span className="text-slate-300 dark:text-slate-600">•</span>
                                  <span>
                                    দর: ৳{Number(eexMeta.rate || 0).toFixed(2)}/{unitBn}
                                  </span>
                                  <span className="text-slate-300 dark:text-slate-600">•</span>
                                  <span className="text-[#1e3a5f] dark:text-sky-400">
                                    মোট: {formatBdCurrency(Number(eexMeta.total_value || ple.debit || 0))}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                  {eexMeta.month && (
                                    <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 font-semibold">
                                      চুক্তির মাস: {eexMeta.month}
                                    </span>
                                  )}
                                  {eexMeta.deducted_stock && (
                                    <span className="px-1.5 py-0.2 rounded bg-sky-50 dark:bg-sky-950/50 text-[#1e3a5f] dark:text-sky-300 font-semibold">
                                      ডিম স্টক থেকে সমন্বয়
                                    </span>
                                  )}
                                  {eexMeta.user_note && (
                                    <span className="text-slate-600 dark:text-slate-300">
                                      নোট: {eexMeta.user_note}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ) : isEggSettlement && eesMeta ? (
                              <div className="space-y-0.5">
                                <div className="font-bold text-slate-800 dark:text-white">
                                  সরবরাহকারী {eesMeta.payment_method || "Cash"} মাধ্যমে অতিরিক্ত ডিমের পাওনা নগদ শোধ করেছেন
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  মাস: {eesMeta.month || "—"}{eesMeta.user_note ? ` • ${eesMeta.user_note}` : ""}
                                </div>
                              </div>
                            ) : (
                              cleanRawNote || "-"
                            )}
                          </td>
                          <td className="text-right font-bold text-[#1e3a5f] dark:text-sky-400 p-[10px] whitespace-nowrap">
                            {ple.debit > 0 ? formatBdCurrency(ple.debit) : "-"}
                          </td>
                          <td className="text-right font-bold text-rose-600 dark:text-rose-400 p-[10px] whitespace-nowrap">
                            {ple.credit > 0 ? formatBdCurrency(ple.credit) : "-"}
                          </td>
                          <td className="text-right font-black text-slate-900 dark:text-white p-[10px] whitespace-nowrap">
                            {formatBdCurrency(ple.balance)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Compact Mobile Cards - Ledger */}
            <div className="block md:hidden space-y-2 p-2.5">
              {(!supplier.party_ledger_entries || supplier.party_ledger_entries.length === 0) ? (
                <div className="py-6 text-center text-xs text-slate-400 font-medium">
                  এই সরবরাহকারীর কোনো লেজার রেকর্ড পাওয়া যায়নি।
                </div>
              ) : (
                supplier.party_ledger_entries.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((ple, idx) => {
                  const {
                    eexMeta,
                    eesMeta,
                    cleanRawNote,
                    unitBn,
                    isEggExchange,
                    isEggSettlement,
                    isEggCarryover,
                    isFeedPurchase,
                  } = parseSupplierLedgerEntry(ple);

                  return (
                    <div
                      key={ple.id || idx}
                      className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-900/60 p-2.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10.5px] font-mono font-bold text-slate-800 dark:text-white">
                              {ple.reference_no || "-"}
                            </span>
                            {isEggExchange ? (
                              <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black bg-amber-100 text-amber-800 border border-amber-300">
                                🥚 ডিম বিনিময়
                              </span>
                            ) : isEggSettlement ? (
                              <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black bg-sky-100 text-[#1e3a5f] border border-sky-300">
                                💵 অতিরিক্ত শোধ
                              </span>
                            ) : isEggCarryover ? (
                              <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black bg-sky-100 text-sky-800 border border-sky-300">
                                🔁 সমন্বয়
                              </span>
                            ) : isFeedPurchase ? (
                              <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black bg-sky-50 text-[#1e3a5f] border border-sky-200">
                                📦 ফিড ক্রয়
                              </span>
                            ) : (
                              <span className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300">
                                {ple.transaction_type}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {ple.date ? new Date(ple.date).toLocaleDateString("en-GB") : "-"}
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-600 dark:text-slate-300 break-words">
                        {isEggExchange && eexMeta
                          ? `ডিম: ${eexMeta.qty} ${unitBn} • দর ৳${Number(eexMeta.rate || 0).toFixed(2)}/${unitBn}${eexMeta.user_note ? ` • ${eexMeta.user_note}` : ""}`
                          : isEggSettlement && eesMeta
                          ? `${eesMeta.payment_method || "Cash"} মাধ্যমে অতিরিক্ত ডিমের পাওনা নগদ শোধ (${eesMeta.month || "—"})`
                          : cleanRawNote || "-"}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 bg-white dark:bg-[#0f172a] rounded-lg border border-slate-200/80 dark:border-slate-800 p-2 text-[11px]">
                        <div>
                          <span className="block text-[9.5px] text-slate-400">ডেবিট</span>
                          <span className="font-bold text-[#1e3a5f] dark:text-sky-400">
                            {ple.debit > 0 ? formatBdCurrency(ple.debit) : "-"}
                          </span>
                        </div>
                        <div className="text-center">
                          <span className="block text-[9.5px] text-slate-400">ক্রেডিট</span>
                          <span className="font-bold text-rose-600 dark:text-rose-400">
                            {ple.credit > 0 ? formatBdCurrency(ple.credit) : "-"}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="block text-[9.5px] text-slate-400">ব্যালেন্স</span>
                          <span className="font-black text-slate-900 dark:text-white">{formatBdCurrency(ple.balance)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>

            </div>

      {/* PRINT-ONLY STATEMENT SHEET */}
      <div id="supplierPrintStatement" className="hidden print:flex flex-col justify-between min-h-[268mm] p-2 text-black bg-white">
        <div>
          {/* Centered Official Header */}
          <div className="text-center pb-3 border-b-2 border-black space-y-1">
            <div className="flex justify-center">
              <BrandPrintLogo size="lg" />
            </div>
            <p className="text-[10px] text-slate-700 m-0">মেরিল রোড, সরদারপাড়া, পাবনা সদর, পাবনা • মোবাইল: ০১৭৮৭-২২২৫৯৪ (ওয়াসিম), ০১৭২১-৭৯০০৮৮ (হাসান)</p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <span className="inline-block px-3 py-0.5 bg-[#1e3a5f] text-white font-bold text-xs rounded">
                সরবরাহকারী লেজার স্টেটমেন্ট
              </span>
              <span className="text-[10px] text-slate-600">প্রিন্ট তারিখ: {new Date().toLocaleDateString("en-GB")}</span>
            </div>
          </div>

          {/* Details (No banner box) */}
          <div className="grid grid-cols-2 gap-4 py-3 border-b border-black text-xs my-2">
            <div className="space-y-0.5">
              <div><strong>সরবরাহকারী:</strong> {supplier.name}</div>
              <div><strong>কোম্পানি:</strong> {supplier.company || "N/A"}</div>
              <div><strong>মোবাইল:</strong> {supplier.mobile || "N/A"}</div>
              <div><strong>ঠিকানা:</strong> {supplier.address || "N/A"}</div>
            </div>
            <div className="space-y-0.5 text-right">
              <div><strong>সরবরাহকারী কোড:</strong> {supplier.supplier_id}</div>
              <div><strong>মোট ক্রয় মূল্য:</strong> {formatBdCurrency(supplier.kpi.total_purchase_amount)}</div>
              <div><strong>মোট পরিশোধ:</strong> {formatBdCurrency(supplier.kpi.total_paid_amount)}</div>
              <div className="text-rose-700 font-bold"><strong>বর্তমান বকেয়া দেনা:</strong> {formatBdCurrency(supplier.kpi.current_payable)}</div>
            </div>
          </div>

          {/* Table */}
          <div className="mt-3">
            <table className="w-full text-left border-collapse border border-black text-[11px]">
              <thead>
                <tr className="bg-slate-100 font-bold border-b border-black text-center">
                  <th className="border border-black p-1.5 w-10">ক্র: নং</th>
                  <th className="border border-black p-1.5">ক্রয় মেমো আইডি</th>
                  <th className="border border-black p-1.5">রেফারেন্স নং</th>
                  <th className="border border-black p-1.5">তারিখ</th>
                  <th className="border border-black p-1.5 text-right">মোট টাকা (৳)</th>
                  <th className="border border-black p-1.5 text-right">পরিশোধিত (৳)</th>
                  <th className="border border-black p-1.5 text-right">বকেয়া দেনা (৳)</th>
                </tr>
              </thead>
              <tbody>
                {supplier.purchases.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center p-4 border border-black">কোনো ক্রয়ের রেকর্ড নেই।</td>
                  </tr>
                ) : (
                  supplier.purchases.map((p, idx) => (
                    <tr key={p.id} className="border-b border-black">
                      <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                      <td className="border border-black p-1.5 font-bold font-mono">{p.purchase_id}</td>
                      <td className="border border-black p-1.5 font-mono">{p.referance_no || "—"}</td>
                      <td className="border border-black p-1.5 text-center">{p.date || new Date(p.created_at).toLocaleDateString("en-GB")}</td>
                      <td className="border border-black p-1.5 text-right font-mono">{formatBdCurrency(p.grand_subtotal)}</td>
                      <td className="border border-black p-1.5 text-right font-mono text-[#1e3a5f]">{formatBdCurrency(p.paid_amount)}</td>
                      <td className="border border-black p-1.5 text-right font-mono text-rose-800 font-bold">{formatBdCurrency(p.due_amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
              {supplier.purchases.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-100 font-black border-t-2 border-black">
                    <td colSpan={4} className="border border-black p-1.5 text-right">মোট (Total):</td>
                    <td className="border border-black p-1.5 text-right font-mono">{formatBdCurrency(supplier.kpi.total_purchase_amount)}</td>
                    <td className="border border-black p-1.5 text-right font-mono text-[#1e3a5f]">{formatBdCurrency(supplier.kpi.total_paid_amount)}</td>
                    <td className="border border-black p-1.5 text-right font-mono text-rose-800">{formatBdCurrency(supplier.kpi.total_purchase_due)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* Bottom Section */}
        <div className="mt-auto pt-8 break-inside-avoid">
          <div className="flex justify-between items-end text-[11px] font-semibold text-black gap-4 mb-3">
            <div className="w-36 text-center border-t border-dotted border-black pt-1">
              প্রস্তুতকারীর স্বাক্ষর
              
            </div>
            <div className="w-36 text-center border-t border-dotted border-black pt-1">
              যাচাইকারীর স্বাক্ষর
              
            </div>
            <div className="w-36 text-center border-t border-dotted border-black pt-1">
              অনুমোদনকারীর স্বাক্ষর
              
            </div>
          </div>
          <div className="text-center text-[9px] text-slate-500 pt-1 border-t border-slate-300">
            © 2026 IH POULTRY FEEDS (মেসার্স ইমাম হাসমী) | Software By: CodeNext IT
          </div>
        </div>
      </div>

      {/* PRINT-SPECIFIC CSS */}
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10px !important;
          }
          header, aside, nav, footer, .dashboard-header, [data-sidebar], .no-print {
            display: none !important;
          }
          body {
            background-color: #ffffff !important;
            color: #000000 !important;
          }
          #supplierPrintStatement {
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            min-height: calc(297mm - 20mm) !important;
            width: 100% !important;
          }
          #supplierPrintStatement table {
            width: 100% !important;
            border-collapse: collapse !important;
          }
          #supplierPrintStatement tr {
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {/* 6. PAY DUE MODAL */}
      {isPayModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#0f172a] w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[90vh] overflow-hidden">
            {/* Header */}
            <div className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white px-5 py-3.5 flex items-center justify-between shadow-sm shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                  <Wallet className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-bold tracking-tight text-white m-0">
                    সরবরাহকারীর বকেয়া পরিশোধ
                  </h3>
                  <p className="text-[11px] text-white/80 m-0">
                    সরবরাহকারীকে বকেয়া পরিশোধ ও লেজার সমন্বয়
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsPayModalOpen(false)}
                className="w-7 h-7 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center transition-all cursor-pointer shadow-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handlePayDue} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="p-5 space-y-4 overflow-y-auto flex-1 min-h-0 custom-scrollbar">
              <div className="p-3 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/50 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">
                    সরবরাহকারী
                  </span>
                  <span className="font-bold text-xs text-slate-800 dark:text-white">
                    {supplier.name} ({supplier.supplier_id})
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-rose-600 dark:text-rose-400 uppercase font-bold block">
                    বর্তমান প্রদেয় বকেয়া
                  </span>
                  <span className="font-black text-sm text-rose-700 dark:text-rose-400">
                    {formatBdCurrency(currentPayable)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    পরিশোধের পরিমাণ (৳) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    placeholder="টাকার পরিমাণ লিখুন..."
                    className="w-full h-[42px] px-3 rounded-xl border-[1.5px] border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-slate-800/90 text-xs font-bold text-slate-800 dark:text-white outline-none focus:border-[#1e3a5f]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    ছাড় / সমন্বয় (৳)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    placeholder="0"
                    className="w-full h-[42px] px-3 rounded-xl border-[1.5px] border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-slate-800/90 text-xs font-bold text-slate-800 dark:text-white outline-none focus:border-[#1e3a5f]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    পেমেন্ট পদ্ধতি
                  </label>
                  <CustomSelect
                    value={paymentMethod}
                    onChange={(val) => setPaymentMethod(val)}
                    options={[
                      { value: "Cash", label: "নগদ (Cash)" },
                      { value: "Bank", label: "ব্যাংক (Bank Transfer)" },
                      { value: "bKash", label: "বিকাশ (bKash)" },
                      { value: "Nagad", label: "নগদ (Nagad)" },
                      { value: "Rocket", label: "রকেট (Rocket)" },
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    ট্রানজেকশন আইডি / চেক নং
                  </label>
                  <input
                    type="text"
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder="ঐচ্ছিক ট্রানজেকশন আইডি..."
                    className="w-full h-[42px] px-3 rounded-xl border-[1.5px] border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-slate-800/90 text-xs text-slate-800 dark:text-white outline-none focus:border-[#1e3a5f]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    পরিশোধের তারিখ <span className="text-rose-600">*</span>
                  </label>
                  <CustomDatePicker
                    value={paymentDate}
                    onChange={(val) => setPaymentDate(val)}
                    placement="auto"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    নোট / মন্তব্য
                  </label>
                  <input
                    type="text"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    placeholder="পরিশোধ সংক্রান্ত নোট লিখুন..."
                    className="w-full h-[42px] px-3 rounded-xl border-[1.5px] border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-slate-800/90 text-xs text-slate-800 dark:text-white outline-none focus:border-[#1e3a5f]"
                  />
                </div>
              </div>

              {/* Remaining calculation banner */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>বর্তমান প্রদেয় বকেয়া:</span>
                  <span className="font-bold text-slate-800 dark:text-white">
                    {formatBdCurrency(currentPayable)}
                  </span>
                </div>
                <div className="flex justify-between text-[#1e3a5f] dark:text-sky-400 font-bold">
                  <span>মোট কর্তন (পরিশোধ + ছাড়):</span>
                  <span>- {formatBdCurrency(numPaid + numDisc)}</span>
                </div>
                <div className="flex justify-between text-rose-600 dark:text-rose-400 font-black pt-1 border-t border-slate-200 dark:border-slate-800">
                  <span>অবশিষ্ট প্রদেয় বকেয়া:</span>
                  <span>{formatBdCurrency(modalRemainingPayable)}</span>
                </div>
              </div>

              </div>

              {/* Sticky Flush Footer */}
              <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 z-10">
                <button
                  type="button"
                  onClick={() => setIsPayModalOpen(false)}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-rose-700 text-white font-bold text-xs transition-all cursor-pointer shadow-xs"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] active:scale-[0.98] text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {submittingPayment ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>পরিশোধ সম্পন্ন করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Limit & Due Date Range Modal */}
      {isScheduleModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200 print:hidden">
          <div className="w-full max-w-lg bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[90vh] flex flex-col">
            <div className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <CalendarRange className="w-5 h-5 text-amber-300" />
                <h3 className="text-sm font-bold tracking-wide m-0 text-white">
                  দেনা লিমিট ও বিল পরিশোধের তারিখ রেঞ্জ
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsScheduleModalOpen(false)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSchedule} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-5 space-y-4 overflow-y-auto overflow-x-hidden flex-1">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    দেনা লিমিট (Credit Limit ৳ — পরিবর্তনযোগ্য)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={scheduleForm.credit_limit}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, credit_limit: e.target.value })}
                    className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl font-mono font-bold text-slate-900 dark:text-white"
                  />
                </div>
                <DueScheduleEditor
                  totalDue={supplier.kpi.current_payable}
                  startDate={scheduleForm.due_start_date}
                  endDate={scheduleForm.due_end_date}
                  onDateRangeChange={(start, end) =>
                    setScheduleForm({ ...scheduleForm, due_start_date: start, due_end_date: end })
                  }
                  installments={scheduleInstallments}
                  onInstallmentsChange={setScheduleInstallments}
                  partyLabel="দেনা"
                />
              </div>
              <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsScheduleModalOpen(false)}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-rose-700 text-white font-bold text-xs cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingSchedule}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {savingSchedule ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
