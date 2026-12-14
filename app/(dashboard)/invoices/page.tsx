"use client";

import { useEffect, useState } from "react";
import {
  Receipt,
  Search,
  Printer,
  Eye,
  Wallet,
  X,
  Loader2,
  Calendar,
  CheckCircle,
  AlertCircle,
  Clock,
  UserCheck,
  FileText,
  DollarSign,
  ArrowRight,
  Truck,
  RotateCcw,
  Trash2,
  Pencil,
} from "lucide-react";
import Link from "next/link";
import { formatUnitBangla } from "@/lib/tiles-calculator";
import { formatBdCurrency } from "@/lib/utils";
import { isProtectedSuperAdmin } from "@/lib/roles";
import { formatBoxAndPcs, formatTileOrItemQty, formatOrderQty } from "@/lib/tiles-calculator";
import { ThermalReceiptModal } from "@/components/pos/thermal-receipt";

import { CustomSelect, Pagination, TableSkeleton, PageSkeleton, DeleteConfirmModal } from "@/components/ui";
import { useToast } from "@/components/ui/toast";

interface Invoice {
  id: number;
  order_no: string;
  invoice_date: string | null;
  customer_id: number;
  customer_name: string;
  customer_mobile: string;
  customer_address: string;
  customer_prev_due: number;
  cashier: string;
  sub_total: number;
  delivery_charge: number;
  discount_amount: number;
  return_adjustment_amount: number;
  net_payable: number;
  paid_amount: number;
  due_amount: number;
  payment_method: string;
  payment_status: string;
  total_items: number;
  order_note?: string | null;
  challan_status?: string;
  has_pending_tiles?: boolean;
  has_tiles?: boolean;
  has_challan?: boolean;
  challan_id?: number | null;
  challan_no?: string | null;
  details: Array<{
    id: number;
    product_name: string;
    tile_size?: string | null;
    sqft_per_box?: number | null;
    pcs_per_box?: number | null;
    grade?: string | null;
    surface_finish?: string | null;
    category?: string | null;
    category_id?: number | null;
    quantity: number;
    selling_price: number;
    unit: string;
    line_total: number;
  }>;
  payments: Array<{
    id: number;
    paid_amount: number;
    payment_method: string;
    payment_status: string;
    transaction_id?: string | null;
  }>;
}

interface DeletedInvoice extends Invoice {
  archive_id: number;
  deleted_at: string;
  deleted_by_id?: number;
  deleted_by_name?: string;
  deleted_by_role?: string;
}

export default function InvoicesPage() {
  const { toast } = useToast();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [deletedInvoices, setDeletedInvoices] = useState<DeletedInvoice[]>([]);
  const [loadingDeleted, setLoadingDeleted] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [selectedDeletedInvoice, setSelectedDeletedInvoice] = useState<DeletedInvoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Challan Modal State
  const [isChallanModalOpen, setIsChallanModalOpen] = useState(false);
  const [challanOrderId, setChallanOrderId] = useState<number | null>(null);

  // Modals
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isCollectDueOpen, setIsCollectDueOpen] = useState(false);
  const [thermalReceiptData, setThermalReceiptData] = useState<any | null>(null);

  // Due collection state
  const [dueCollectData, setDueCollectData] = useState({
    paid_amount: "",
    discount_amount: "0",
    payment_method: "Cash",
    transaction_id: "",
    note: "",
  });
  const [submittingDue, setSubmittingDue] = useState(false);

  // Delete Invoice state
  const [invoiceToDelete, setInvoiceToDelete] = useState<Invoice | null>(null);
  const [isDeletingInvoice, setIsDeletingInvoice] = useState(false);

  // Detect Super Admin role (ONLY Super Admin can see Deleted tab)
  useEffect(() => {
    try {
      const stored = localStorage.getItem("user");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (isProtectedSuperAdmin(parsed)) setIsSuperAdmin(true);
      }
    } catch {}

    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    fetch("/api/users/profile", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((json) => {
        if (json?.status === "success" && json.data) {
          setIsSuperAdmin(isProtectedSuperAdmin(json.data));
        }
      })
      .catch(() => {});
  }, []);

  const loadDeletedInvoices = async () => {
    try {
      setLoadingDeleted(true);
      const res = await fetch(`/api/invoices?deleted=true&search=${encodeURIComponent(search)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data.status === "success" && Array.isArray(data.data)) {
        setDeletedInvoices(data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDeleted(false);
    }
  };

  useEffect(() => {
    if (!isSuperAdmin) return;
    const timer = setTimeout(() => {
      loadDeletedInvoices();
    }, hasLoaded ? 250 : 0);
    return () => clearTimeout(timer);
  }, [isSuperAdmin, search]);

  const handleDeleteInvoice = (inv: Invoice) => {
    setInvoiceToDelete(inv);
  };

  const confirmDeleteInvoice = async () => {
    if (!invoiceToDelete) return;
    try {
      setIsDeletingInvoice(true);
      const res = await fetch(`/api/invoices/${invoiceToDelete.id}`, { method: "DELETE" });
      const data = await res.json();
      if (res.ok && data.status === "success") {
        toast.success(data.message || "চালান সফলভাবে মুছে ফেলা হয়েছে!", "সফল");
        setInvoiceToDelete(null);
        await loadInvoices();
        if (isSuperAdmin) {
          await loadDeletedInvoices();
        }
      } else {
        toast.error(data.message || "চালান মুছে ফেলা যায়নি", "ব্যর্থ");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার এরর", "ত্রুটি");
    } finally {
      setIsDeletingInvoice(false);
    }
  };

  const loadInvoices = async (silent?: boolean | unknown) => {
    try {
      if (silent !== true) setLoading(true);
      const res = await fetch(`/api/invoices?search=${encodeURIComponent(search)}`);
      const data = await res.json();
      if (data.status === "success") {
        setInvoices(data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setHasLoaded(true);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadInvoices(hasLoaded);
    }, hasLoaded ? 250 : 0);
    return () => clearTimeout(timer);
  }, [search]);

  // Handle Due Collection Submission
  const handleCollectDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice || !dueCollectData.paid_amount) return;

    try {
      setSubmittingDue(true);
      const res = await fetch("/api/customers/due-collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: selectedInvoice.customer_id,
          order_id: selectedInvoice.id,
          paid_amount: dueCollectData.paid_amount,
          discount_amount: dueCollectData.discount_amount,
          payment_method: dueCollectData.payment_method,
          transaction_id: dueCollectData.transaction_id,
          note: dueCollectData.note,
        }),
      });

      const data = await res.json();
      if (data.status === "success") {
        setIsCollectDueOpen(false);
        setSelectedInvoice(null);
        setCurrentPage(1);
        loadInvoices();
      } else {
        toast.error(data.message || "বকেয়া আদায় ব্যর্থ হয়েছে");
      }
    } catch (err) {
      toast.error("সার্ভার যোগাযোগ ত্রুটি");
    } finally {
      setSubmittingDue(false);
    }
  };

  // Trigger 80mm receipt
  const triggerThermalReceipt = (inv: Invoice) => {
    setThermalReceiptData({
      id: inv.id,
      order_no: inv.order_no,
      has_tiles: Boolean(
        inv.has_tiles ||
        inv.has_pending_tiles ||
        inv.has_challan ||
        (inv.challan_status && inv.challan_status !== "NOT_REQUIRED")
      ),
      challan_status: inv.challan_status,
      invoice_date: inv.invoice_date || new Date().toISOString().split("T")[0],
      customer: {
        customer_name: inv.customer_name,
        mobile: inv.customer_mobile,
        address_details: inv.customer_address,
      },
      cashier: inv.cashier,
      sub_total: inv.sub_total,
      discount_amount: inv.discount_amount,
      delivery_charge: inv.delivery_charge,
      return_adjustment_amount: inv.return_adjustment_amount,
      paid_amount: inv.paid_amount,
      due_amount: inv.due_amount,
      previous_due_amount: inv.customer_prev_due,
      payment_method: inv.payment_method,
      order_note: inv.order_note,
      details: inv.details.map((d) => ({
        product_name: d.product_name,
        tile_size: d.tile_size,
        sqft_per_box: d.sqft_per_box,
        grade: d.grade,
        quantity: d.quantity,
        price: d.selling_price,
        total: d.line_total,
      })),
    });
  };

  // Category matcher for Poultry / Fish / Eggs invoice filter
  const matchesInvoiceCategory = (inv: Invoice, filter: string): boolean => {
    if (filter === "all") return true;
    return (inv.details || []).some((d) => {
      const sf = (d.surface_finish || "").toUpperCase();
      const cat = (d.category || "").toLowerCase();
      const name = (d.product_name || "").toLowerCase();
      const isFeed =
        cat.includes("feed") ||
        cat.includes("ফিড") ||
        name.includes("feed") ||
        name.includes("ফিড") ||
        name.includes("বস্তা") ||
        name.includes("খাবার");
      if (isFeed) return false;

      if (filter === "EGGS") {
        return (
          sf === "EGG_BROKEN" ||
          cat.includes("egg") ||
          cat.includes("ডিম") ||
          name.includes("ডিম") ||
          name.includes("egg")
        );
      }
      if (filter === "FEED") {
        return (
          cat.includes("feed") ||
          cat.includes("ফিড") ||
          name.includes("ফিড") ||
          name.includes("feed")
        );
      }
      if (filter === "CORN") {
        return (
          cat.includes("corn") ||
          cat.includes("ভুট্টা") ||
          name.includes("ভুট্টা") ||
          name.includes("corn")
        );
      }
      if (filter === "MEDICINE") {
        return (
          cat.includes("medicine") ||
          cat.includes("ঔষধ") ||
          name.includes("নেক্রোসিন") ||
          name.includes("ভিটামিন")
        );
      }
      if (filter === "POULTRY") {
        if (name.includes("ডিম") || name.includes("egg") || cat.includes("ডিম") || cat.includes("egg")) {
          return false;
        }
        return (
          sf.startsWith("FLOCK:") ||
          cat.includes("poultry") ||
          cat.includes("chicken") ||
          cat.includes("মুরগি") ||
          name.includes("মুরগি") ||
          name.includes("chicken") ||
          name.includes("broiler") ||
          name.includes("ব্রয়লার") ||
          name.includes("লেয়ার") ||
          name.includes("layer") ||
          name.includes("সোনালী") ||
          name.includes("sonali") ||
          name.includes("ফাউমি") ||
          name.includes("বাচ্চা")
        );
      }
      return true;
    });
  };

  // Filtered invoices
  const filteredInvoices = invoices.filter((inv) => {
    if (!matchesInvoiceCategory(inv, categoryFilter)) return false;
    if (statusFilter === "paid" && inv.payment_status !== "Paid") return false;
    if (statusFilter === "due" && inv.due_amount <= 0) return false;
    if (statusFilter === "partial" && inv.payment_status !== "Partial Paid") return false;
    return true;
  });

  const isDeletedTab = isSuperAdmin && statusFilter === "deleted";
  const filteredDeletedInvoices = deletedInvoices.filter((inv) =>
    matchesInvoiceCategory(inv, categoryFilter)
  );
  const startIndex = (currentPage - 1) * pageSize;
  const displayedInvoices = filteredInvoices.slice(startIndex, startIndex + pageSize);
  const displayedDeletedInvoices = filteredDeletedInvoices.slice(startIndex, startIndex + pageSize);

  const totalSalesRevenue = invoices.reduce((sum, inv) => sum + inv.net_payable, 0);
  const totalSalesDue = invoices.reduce((sum, inv) => sum + inv.due_amount, 0);

  if (loading && !hasLoaded) {

    return <PageSkeleton />;

  }

  return (
    <div className="space-y-4">
      {/* 1. Header & Summary Statistics (Strict Marss Corp Rule) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/50 dark:text-sky-400 border border-sky-100 dark:border-rose-900/40 flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white m-0 leading-tight">
              বিক্রয় মেমো রেজিস্টার (Sales Invoices)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              কাস্টমার বিক্রয় মেমো, পেমেন্ট, চালান প্রিন্ট ও বকেয়া আদায়ের সমন্বিত হিসাব
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Revenue */}
          <div className="h-[38px] px-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-[#132642]/40 flex items-center gap-2">
            <span className="text-[11px] font-bold text-[#1e3a5f] dark:text-sky-400 uppercase">
              মোট বিক্রয়:
            </span>
            <span className="text-xs font-black text-[#1e3a5f] dark:text-sky-300">
              {formatBdCurrency(totalSalesRevenue)}
            </span>
          </div>

          {/* Sales Due */}
          <div className="h-[38px] px-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 flex items-center gap-2">
            <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400 uppercase">
              মোট বকেয়া:
            </span>
            <span className="text-xs font-black text-rose-800 dark:text-rose-300">
              {formatBdCurrency(totalSalesDue)}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Search & Status Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-3 rounded-2xl border border-[#cbd5e1] dark:border-[#334155]">
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            placeholder="Search by Invoice #, Customer name, or mobile..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full h-[38px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] font-medium"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>

        {/* Category Filter Dropdown + Status Filter Tabs */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <div className="w-[175px] shrink-0">
            <CustomSelect
              value={categoryFilter}
              onChange={(val) => {
                setCategoryFilter(String(val));
                setCurrentPage(1);
              }}
              options={[
                { value: "all", label: "সব মেমো (All)" },
                { value: "FEED", label: "ফিড (মুরগি ও মাছ)" },
                { value: "EGGS", label: "ডিমের মেমো" },
                { value: "POULTRY", label: "বাচ্চা ও মুরগি" },
                { value: "CORN", label: "ভুট্টা (Corn)" },
                { value: "MEDICINE", label: "ঔষধ ও অন্যান্য" },
              ]}
              placeholder="মেমো ফিল্টার..."
              searchThreshold={5}
              triggerClassName="h-[34px] min-h-[34px] px-3 rounded-lg text-xs font-bold"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {[
              { label: "All Invoices", value: "all" },
              { label: "Paid", value: "paid" },
              { label: "Partial Paid", value: "partial" },
              { label: "Due", value: "due" },
            ].map((tab) => (
              <button
                key={tab.value}
                onClick={() => {
                  setStatusFilter(tab.value);
                  setCurrentPage(1);
                }}
                className={`h-[32px] px-3.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${statusFilter === tab.value
                  ? "bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white shadow-xs"
                  : "bg-slate-100 dark:bg-[#1e293b] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                  }`}
              >
                {tab.label}
              </button>
            ))}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("deleted");
                  setCurrentPage(1);
                  loadDeletedInvoices();
                }}
                className={`h-[32px] px-3.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  statusFilter === "deleted"
                    ? "bg-rose-600 text-white shadow-xs"
                    : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60 hover:bg-rose-100 dark:hover:bg-rose-950/70"
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Deleted</span>
                {deletedInvoices.length > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                      statusFilter === "deleted"
                        ? "bg-white/20 text-white"
                        : "bg-rose-200/80 dark:bg-rose-900 text-rose-800 dark:text-rose-200"
                    }`}
                  >
                    {deletedInvoices.length}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3. Desktop Table (Active Invoices OR Super Admin Deleted Invoices) */}
      {isDeletedTab ? (
        <div className="hidden md:block bg-white dark:bg-[#0f172a] rounded-2xl border border-rose-200 dark:border-rose-900/60 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-gradient-to-r from-rose-800 via-rose-700 to-red-700 text-white font-bold whitespace-nowrap">
                  <th className="text-center w-[50px] p-[10px]">ক্র: নং</th>
                  <th className="p-[10px]">মেমো নং ও তারিখ</th>
                  <th className="p-[10px]">কাস্টমার</th>
                  <th className="text-center p-[10px]">আইটেম</th>
                  <th className="text-right p-[10px]">পরিশোধযোগ্য</th>
                  <th className="text-right p-[10px]">পরিশোধিত</th>
                  <th className="text-right p-[10px]">বকেয়া</th>
                  <th className="p-[10px]">ডিলিট করেছেন ও সময়</th>
                  <th className="text-center w-24 p-[10px]">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loadingDeleted ? (
                  <tr>
                    <td colSpan={9} className="text-center text-slate-400 p-8">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-rose-600" />
                      <span>ডিলিটেড ইনভয়েস লোড হচ্ছে...</span>
                    </td>
                  </tr>
                ) : displayedDeletedInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center text-slate-400 font-bold p-8">
                      কোনো ডিলিটেড ইনভয়েস পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  displayedDeletedInvoices.map((inv, idx) => (
                    <tr
                      key={inv.archive_id || inv.id}
                      className="hover:bg-rose-50/40 dark:hover:bg-rose-950/20 transition-colors"
                    >
                      <td className="text-center font-bold text-slate-500 p-[10px]">
                        {startIndex + idx + 1}
                      </td>
                      <td className="p-[10px]">
                        <div className="font-bold text-rose-700 dark:text-rose-400 font-mono text-xs flex items-center gap-1.5">
                          <span>{inv.order_no}</span>
                          <span className="px-1.5 py-0.2 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-[9px] font-black uppercase">
                            DELETED
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3 h-3" />
                          <span>{inv.invoice_date || "N/A"}</span>
                        </div>
                      </td>
                      <td className="p-[10px]">
                        {inv.customer_id ? (
                          <Link
                            href={`/customers/${inv.customer_id}`}
                            className="font-bold text-slate-800 dark:text-slate-200 hover:underline block"
                          >
                            {inv.customer_name}
                          </Link>
                        ) : (
                          <div className="font-bold text-slate-800 dark:text-slate-200">
                            {inv.customer_name}
                          </div>
                        )}
                        <div className="text-[10px] text-slate-400">{inv.customer_mobile}</div>
                      </td>
                      <td className="text-center p-[10px]">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-bold text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {(inv.details || []).length} আইটেম ({inv.total_items})
                        </span>
                      </td>
                      <td className="text-right font-black text-slate-900 dark:text-white p-[10px] whitespace-nowrap">
                        {formatBdCurrency(inv.net_payable)}
                      </td>
                      <td className="text-right font-bold text-[#1e3a5f] dark:text-sky-400 p-[10px] whitespace-nowrap">
                        {formatBdCurrency(inv.paid_amount)}
                      </td>
                      <td className="text-right font-black text-rose-600 p-[10px] whitespace-nowrap">
                        {formatBdCurrency(inv.due_amount)}
                      </td>
                      <td className="p-[10px] whitespace-nowrap">
                        <div className="font-bold text-slate-700 dark:text-slate-200">
                          {inv.deleted_by_name || "Admin"}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {inv.deleted_at
                            ? new Date(inv.deleted_at).toLocaleString("en-GB", {
                                day: "2-digit",
                                month: "2-digit",
                                year: "2-digit",
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "—"}
                        </div>
                      </td>
                      <td className="text-center p-[10px]">
                        <button
                          type="button"
                          onClick={() => setSelectedDeletedInvoice(inv)}
                          className="h-7 px-2.5 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 font-bold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                          title="ডিলিটেড ইনভয়েস বিস্তারিত দেখুন"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={currentPage}
            totalItems={filteredDeletedInvoices.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
            pageSizeOptions={[20, 50, 100, 200, 500]}
          />
        </div>
      ) : (
      <div className="hidden md:block bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="table-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold whitespace-nowrap">
                <th className="text-center w-[50px] p-[10px]">ক্র: নং</th>
                <th className="p-[10px]">মেমো নং ও তারিখ</th>
                <th className="p-[10px]">কাস্টমার</th>
                <th className="text-center p-[10px]">আইটেম</th>
                <th className="text-right p-[10px]">পরিশোধযোগ্য</th>
                <th className="text-right p-[10px]">পরিশোধিত</th>
                <th className="text-right p-[10px]">বকেয়া</th>
                <th className="text-center p-[10px]">স্ট্যাটাস</th>
                <th className="text-center w-36 p-[10px]">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center text-slate-400 p-[10px]">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-rose-600" />
                    <span>Loading invoices...</span>
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center text-slate-400 font-bold p-[10px]">
                    No invoices matching the search criteria.
                  </td>
                </tr>
              ) : (
                displayedInvoices.map((inv, idx) => (
                  <tr
                    key={inv.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="text-center font-bold text-slate-500 p-[10px]">
                      {startIndex + idx + 1}
                    </td>
                    <td className="p-[10px]">
                      <Link
                        href={`/invoices/${inv.id}`}
                        className="font-bold text-slate-800 dark:text-slate-100 hover:text-[#1e3a5f] dark:hover:text-sky-400 hover:underline font-mono text-xs inline-block transition-colors"
                        title="মেমো বিস্তারিত দেখুন"
                      >
                        {inv.order_no}
                      </Link>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                        <Calendar className="w-3 h-3" />
                        <span>{inv.invoice_date || "N/A"}</span>
                      </div>
                    </td>
                    <td className="p-[10px]">
                      {inv.customer_id ? (
                        <Link
                          href={`/customers/${inv.customer_id}`}
                          className="font-bold text-slate-800 dark:text-slate-200 hover:text-[#1e3a5f] dark:hover:text-sky-400 hover:underline inline-block transition-colors"
                          title="কাস্টমার প্রোফাইল দেখুন"
                        >
                          {inv.customer_name}
                        </Link>
                      ) : (
                        <div className="font-bold text-slate-800 dark:text-slate-200">
                          {inv.customer_name}
                        </div>
                      )}
                      <div className="text-[10px] text-slate-400">{inv.customer_mobile}</div>
                    </td>
                    <td className="text-center p-[10px]">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-bold text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatOrderQty(inv.details, inv.total_items, inv.has_tiles)}
                      </span>
                    </td>
                    <td className="text-right font-black text-slate-900 dark:text-white p-[10px]">
                      {formatBdCurrency(inv.net_payable)}
                    </td>
                    <td className="text-right font-bold text-[#1e3a5f] dark:text-sky-400 p-[10px]">
                      {formatBdCurrency(inv.paid_amount)}
                    </td>
                    <td className="text-right p-[10px]">
                      <span
                        className={`font-black ${inv.due_amount > 0 ? "text-rose-600" : "text-[#1e3a5f]"
                          }`}
                      >
                        {formatBdCurrency(inv.due_amount)}
                      </span>
                    </td>
                    <td className="text-center p-[10px]">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${inv.payment_status === "Paid"
                          ? "bg-sky-100 text-[#1e3a5f] dark:bg-sky-950 dark:text-sky-300"
                          : inv.payment_status === "Partial Paid"
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                            : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                          }`}
                      >
                        {inv.payment_status}
                      </span>
                    </td>
                    <td className="text-center p-[10px]">
                      <div className="flex items-center justify-center gap-1.5">
                        {/* View Invoice Bill */}
                        <Link
                          href={`/invoices/${inv.id}`}
                          className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
                          title="View Invoice Bill"
                        >
                          <Eye className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                        </Link>

                        {/* Thermal Print */}
                        <button
                          type="button"
                          onClick={() => triggerThermalReceipt(inv)}
                          className="w-7 h-7 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 text-[#1e3a5f] dark:text-sky-300 flex items-center justify-center transition-colors cursor-pointer"
                          title="Print 80mm Cash Receipt"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>

                        {/* Delivery Challan Action - Only if a challan exists */}
                        {Boolean(inv.has_challan) && (
                          <button
                            type="button"
                            onClick={() => {
                              setChallanOrderId(inv.id);
                              setIsChallanModalOpen(true);
                            }}
                            className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer bg-sky-100 hover:bg-sky-200 dark:bg-sky-950 text-[#1e3a5f] dark:text-sky-300"
                            title={`View Challan (${inv.challan_no})`}
                          >
                            <Truck className="w-3.5 h-3.5" />
                          </button>
                        )}



                        {/* Delete Invoice */}
                        <button
                          type="button"
                          onClick={() => handleDeleteInvoice(inv)}
                          className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 border border-rose-200 dark:border-rose-800 flex items-center justify-center transition-colors cursor-pointer"
                          title="চালান মুছে ফেলুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>

                        {/* Collect Due */}
                        {inv.due_amount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedInvoice(inv);
                              setDueCollectData({
                                paid_amount: String(inv.due_amount),
                                discount_amount: "0",
                                payment_method: "Cash",
                                transaction_id: "",
                                note: `Due collection for ${inv.order_no}`,
                              });
                              setIsCollectDueOpen(true);
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] flex items-center gap-1 transition-colors cursor-pointer"
                            title="Collect Due Payment"
                          >
                            <Wallet className="w-3 h-3" />
                            <span>Collect</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls Desktop */}
        <Pagination
          currentPage={currentPage}
          totalItems={filteredInvoices.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[20, 50, 100, 200, 500]}
        />
      </div>
      )}

      {/* 4. Mobile Card View */}
      {isDeletedTab ? (
        <div className="block md:hidden space-y-2.5">
          {displayedDeletedInvoices.length === 0 ? (
            <div className="bg-white dark:bg-[#0f172a] p-8 rounded-2xl border border-rose-200 dark:border-rose-900/50 text-center text-xs font-bold text-slate-400">
              কোনো ডিলিটেড ইনভয়েস পাওয়া যায়নি।
            </div>
          ) : (
            displayedDeletedInvoices.map((inv) => (
              <div
                key={inv.archive_id || inv.id}
                className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-rose-200 dark:border-rose-900/60 shadow-xs space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono font-bold text-xs text-rose-700 dark:text-rose-400">
                      {inv.order_no}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {inv.customer_name} ({inv.customer_mobile})
                    </div>
                    <div className="text-[10px] text-slate-400">
                      ডিলিট: {inv.deleted_by_name || "Admin"} • {inv.invoice_date || "—"}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-black uppercase">
                    DELETED
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-[#1e293b] p-2 rounded-xl">
                  <div>
                    <span className="text-[10px] text-slate-400 block">মোট মূল্য:</span>
                    <span className="font-bold">{formatBdCurrency(inv.net_payable)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 block">পরিশোধিত / বকেয়া:</span>
                    <span className="font-bold text-[#1e3a5f]">{formatBdCurrency(inv.paid_amount)}</span>{" "}
                    / <span className="font-bold text-rose-600">{formatBdCurrency(inv.due_amount)}</span>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedDeletedInvoice(inv)}
                    className="h-[32px] w-full px-3 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>কুইক ভিউ (বিস্তারিত দেখুন)</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
      <div className="block md:hidden space-y-2.5">
        {displayedInvoices.map((inv) => (
          <div
            key={inv.id}
            className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs space-y-2"
          >
            <div className="flex items-start justify-between">
              <div>
                <Link
                  href={`/invoices/${inv.id}`}
                  className="font-mono font-bold text-xs text-slate-900 dark:text-white hover:text-[#1e3a5f] hover:underline block"
                >
                  {inv.order_no}
                </Link>
                {inv.customer_id ? (
                  <Link
                    href={`/customers/${inv.customer_id}`}
                    className="text-[11px] font-semibold text-[#1e3a5f] hover:underline block"
                  >
                    {inv.customer_name} ({inv.customer_mobile})
                  </Link>
                ) : (
                  <p className="text-[11px] font-semibold text-[#1e3a5f]">
                    {inv.customer_name} ({inv.customer_mobile})
                  </p>
                )}
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${inv.payment_status === "Paid"
                  ? "bg-sky-100 text-[#1e3a5f]"
                  : "bg-rose-100 text-rose-700"
                  }`}
              >
                {inv.payment_status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-[#1e293b] p-2 rounded-xl">
              <div>
                <span className="text-[10px] text-slate-400 block">Net Payable:</span>
                <span className="font-bold">{formatBdCurrency(inv.net_payable)}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 block">
                  Due Amount:
                </span>
                <span
                  className={`font-black ${inv.due_amount > 0
                    ? "text-rose-600"
                    : "text-[#1e3a5f]"
                    }`}
                >
                  {formatBdCurrency(inv.due_amount)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              {/* Print Button */}
              <button
                type="button"
                onClick={() => triggerThermalReceipt(inv)}
                className="h-[30px] w-full px-3 rounded-lg bg-[#1e3a5f] text-white font-bold text-xs flex items-center justify-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>



              {/* Delete Button */}
              <button
                type="button"
                onClick={() => handleDeleteInvoice(inv)}
                className="h-[30px] w-full px-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 border border-rose-200 dark:border-rose-800 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>

              {/* View Button */}
              <Link
                href={`/invoices/${inv.id}`}
                className="h-[30px] w-full px-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center justify-center"
              >
                View
              </Link>
            </div>
          </div>
        ))}

        {/* Pagination Controls Mobile */}
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] overflow-hidden">
          <Pagination
            currentPage={currentPage}
            totalItems={filteredInvoices.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
            pageSizeOptions={[20, 50, 100, 200, 500]}
          />
        </div>
      </div>
      )}

      {/* DELETED INVOICE QUICK VIEW MODAL (Super Admin Only) */}
      {selectedDeletedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-2xl bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[90vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-white" />
                <div>
                  <h3 className="text-sm font-bold tracking-wide uppercase m-0 text-white">
                    ডিলিটেড ইনভয়েস বিবরণী: {selectedDeletedInvoice.order_no}
                  </h3>
                  <p className="text-[11px] text-sky-100 m-0">
                    ডিলিট করেছেন: {selectedDeletedInvoice.deleted_by_name || "Admin"} •{" "}
                    {selectedDeletedInvoice.deleted_at
                      ? new Date(selectedDeletedInvoice.deleted_at).toLocaleString("en-GB")
                      : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDeletedInvoice(null)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  এই মেমোটি মুছে ফেলা হয়েছে এবং এর সংশ্লিষ্ট সকল পণ্যের স্টক, কাস্টমারের বকেয়া/লেজার ও টাকার হিসাব স্বয়ংক্রিয়ভাবে ফেরত/সমন্বয় করা হয়েছে।
                </span>
              </div>

              {/* Customer & Meta Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 dark:bg-[#1e293b] p-3.5 rounded-xl border border-[#cbd5e1] dark:border-[#334155]">
                <div className="space-y-0.5">
                  <span className="text-slate-400 block text-[10px]">কাস্টমার:</span>
                  <strong className="text-slate-900 dark:text-white font-bold text-sm block">
                    {selectedDeletedInvoice.customer_name}
                  </strong>
                  {selectedDeletedInvoice.customer_mobile && (
                    <div className="text-slate-500 font-mono">
                      মোবাইল: {selectedDeletedInvoice.customer_mobile}
                    </div>
                  )}
                  {selectedDeletedInvoice.customer_address && (
                    <div className="text-slate-400 text-[11px]">
                      ঠিকানা: {selectedDeletedInvoice.customer_address}
                    </div>
                  )}
                </div>
                <div className="space-y-0.5 sm:text-right">
                  <span className="text-slate-400 block text-[10px]">মেমো তথ্য:</span>
                  <div>
                    ইনভয়েস তারিখ: <strong>{selectedDeletedInvoice.invoice_date || "N/A"}</strong>
                  </div>
                  <div className="text-slate-500">
                    ক্যাশিয়ার: <strong>{selectedDeletedInvoice.cashier || "Admin"}</strong>
                  </div>
                  <div className="text-slate-500">
                    পেমেন্ট মাধ্যম: <strong>{selectedDeletedInvoice.payment_method || "Cash"}</strong> • স্ট্যাটাস:{" "}
                    <strong>{selectedDeletedInvoice.payment_status}</strong>
                  </div>
                </div>
              </div>

              {/* Deleted Invoice Line Items Table */}
              <div className="rounded-xl border border-[#cbd5e1] dark:border-[#334155] overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 dark:bg-[#1e293b] font-bold text-slate-700 dark:text-slate-200">
                    <tr>
                      <th className="p-[10px] text-center w-10">ক্র:</th>
                      <th className="p-[10px]">পণ্যের নাম</th>
                      <th className="p-[10px] text-center">পরিমাণ</th>
                      <th className="p-[10px] text-right">দর (৳)</th>
                      <th className="p-[10px] text-right">মোট মূল্য (৳)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(selectedDeletedInvoice.details || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-4 text-center text-slate-400">
                          কোনো আইটেম বিবরণ পাওয়া যায়নি।
                        </td>
                      </tr>
                    ) : (
                      selectedDeletedInvoice.details.map((d, i) => (
                        <tr key={d.id || i}>
                          <td className="p-[10px] text-center text-slate-400 font-bold">{i + 1}</td>
                          <td className="p-[10px]">
                            <div className="font-bold text-slate-900 dark:text-white">
                              {d.product_name}
                            </div>
                            {d.category && (
                              <div className="text-[10px] text-slate-400">{d.category}</div>
                            )}
                          </td>
                          <td className="p-[10px] text-center font-bold whitespace-nowrap">
                            {d.quantity} {formatUnitBangla(d.unit)}
                          </td>
                          <td className="p-[10px] text-right font-mono">
                            {formatBdCurrency(Number(d.selling_price || 0))}
                          </td>
                          <td className="p-[10px] text-right font-bold text-[#1e3a5f] dark:text-sky-400 font-mono">
                            {formatBdCurrency(Number(d.line_total || 0))}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Financial Breakdown */}
              <div className="bg-slate-50 dark:bg-[#1e293b] p-3.5 rounded-xl border border-[#cbd5e1] dark:border-[#334155] space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">মোট (Subtotal):</span>
                  <strong>{formatBdCurrency(selectedDeletedInvoice.sub_total)}</strong>
                </div>
                {selectedDeletedInvoice.delivery_charge > 0 && (
                  <div className="flex justify-between text-slate-500">
                    <span>ডেলিভারি চার্জ:</span>
                    <span>+{formatBdCurrency(selectedDeletedInvoice.delivery_charge)}</span>
                  </div>
                )}
                {selectedDeletedInvoice.discount_amount > 0 && (
                  <div className="flex justify-between text-[#1e3a5f] font-bold">
                    <span>ডিসকাউন্ট:</span>
                    <span>-{formatBdCurrency(selectedDeletedInvoice.discount_amount)}</span>
                  </div>
                )}
                {selectedDeletedInvoice.return_adjustment_amount > 0 && (
                  <div className="flex justify-between text-amber-700 font-bold">
                    <span>ফেরত / সমন্বয়:</span>
                    <span>-{formatBdCurrency(selectedDeletedInvoice.return_adjustment_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-black pt-1.5 border-t border-slate-200 dark:border-slate-700 text-sm">
                  <span>নেট পরিশোধযোগ্য:</span>
                  <span className="text-[#1e3a5f] dark:text-sky-400">
                    {formatBdCurrency(selectedDeletedInvoice.net_payable)}
                  </span>
                </div>
                <div className="flex justify-between text-[#1e3a5f] dark:text-sky-400 font-bold">
                  <span>পরিশোধিত ছিল (ফেরত সমন্বয়কৃত):</span>
                  <span>{formatBdCurrency(selectedDeletedInvoice.paid_amount)}</span>
                </div>
                <div className="flex justify-between text-rose-600 font-black">
                  <span>বকেয়া ছিল (কাস্টমার থেকে কর্তনকৃত):</span>
                  <span>{formatBdCurrency(selectedDeletedInvoice.due_amount)}</span>
                </div>
              </div>

              {selectedDeletedInvoice.order_note && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155]">
                  <span className="text-[10px] font-bold text-slate-400 block mb-0.5">মন্তব্য / নোট:</span>
                  <p className="text-slate-700 dark:text-slate-300 m-0">{selectedDeletedInvoice.order_note}</p>
                </div>
              )}
            </div>

            <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedDeletedInvoice(null)}
                className="h-[38px] px-5 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. VIEW INVOICE DETAILS MODAL */}
      {isDetailModalOpen && selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-2xl bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[90vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold tracking-wide uppercase m-0 text-white">
                  Invoice Details: {selectedInvoice.order_no}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                
                <button
                  type="button"
                  onClick={() => triggerThermalReceipt(selectedInvoice)}
                  className="h-[30px] p-3 rounded-lg bg-[#132642] hover:bg-[#0f1f38] text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsDetailModalOpen(false)}
                  className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Customer & Invoice Meta */}
              <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-[#1e293b] p-3 rounded-xl border border-[#cbd5e1] dark:border-[#334155] text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px]">Customer:</span>
                  <strong className="text-slate-800 dark:text-white font-bold">
                    {selectedInvoice.customer_name}
                  </strong>
                  <div className="text-slate-500">{selectedInvoice.customer_mobile}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {selectedInvoice.customer_address}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Date / Cashier:</span>
                  <strong>{selectedInvoice.invoice_date}</strong>
                  <div className="text-slate-500">Cashier: {selectedInvoice.cashier}</div>
                  <div className="text-slate-500">Method: {selectedInvoice.payment_method}</div>
                </div>
              </div>

              {/* Line Items */}
              <div className="rounded-xl border border-[#cbd5e1] dark:border-[#334155] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 dark:bg-[#1e293b] font-bold">
                    <tr>
                      <th className="p-[10px]">আইটেম</th>
                      <th className="text-center w-16 p-[10px]">পরিমাণ</th>
                      <th className="text-right w-24 p-[10px]">দর (৳)</th>
                      <th className="text-right w-28 p-[10px]">মোট (৳)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {selectedInvoice.details.map((d) => (
                      <tr key={d.id}>
                        <td className="font-medium p-[10px]">
                          <div>{d.product_name}</div>
                        </td>
                        <td className="text-center font-bold whitespace-nowrap p-[10px]">
                          {formatTileOrItemQty(d.quantity, d)}
                        </td>
                        <td className="text-right p-[10px]">{d.selling_price.toFixed(2)}</td>
                        <td className="text-right font-bold p-[10px]">{d.line_total.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Financial Breakdown */}
              <div className="bg-slate-50 dark:bg-[#1e293b] p-3.5 rounded-xl space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <strong>{formatBdCurrency(selectedInvoice.sub_total)}</strong>
                </div>
                {selectedInvoice.delivery_charge > 0 && (
                  <div className="flex justify-between text-slate-500">
                    <span>Delivery Charge:</span>
                    <span>+{formatBdCurrency(selectedInvoice.delivery_charge)}</span>
                  </div>
                )}
                {selectedInvoice.discount_amount > 0 && (
                  <div className="flex justify-between text-[#1e3a5f] font-bold">
                    <span>Discount:</span>
                    <span>-{formatBdCurrency(selectedInvoice.discount_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-black pt-1 border-t border-slate-200 dark:border-slate-800 text-sm">
                  <span>Net Payable:</span>
                  <span className="text-[#1e3a5f] dark:text-sky-400">
                    {formatBdCurrency(selectedInvoice.net_payable)}
                  </span>
                </div>
                <div className="flex justify-between text-[#1e3a5f] font-bold">
                  <span>Paid ({selectedInvoice.payment_method}):</span>
                  <span>{formatBdCurrency(selectedInvoice.paid_amount)}</span>
                </div>
                <div className="flex justify-between text-rose-600 font-black">
                  <span>Due Balance:</span>
                  <span>{formatBdCurrency(selectedInvoice.due_amount)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. COLLECT DUE MODAL */}
      {isCollectDueOpen && selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[90vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold tracking-wide uppercase m-0 text-white">
                  Collect Customer Due
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCollectDueOpen(false)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCollectDue} className="p-5 space-y-3.5 flex-1 overflow-y-auto custom-scrollbar">
              <div className="bg-slate-50 dark:bg-[#1e293b] p-3 rounded-xl border border-[#cbd5e1] dark:border-[#334155] space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Invoice:</span>
                  <strong className="font-mono">{selectedInvoice.order_no}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Customer:</span>
                  <strong className="font-bold">{selectedInvoice.customer_name}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Invoice Due:</span>
                  <strong className="font-black text-rose-600">
                    {formatBdCurrency(selectedInvoice.due_amount)}
                  </strong>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Collected Amount (৳) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={dueCollectData.paid_amount}
                  onChange={(e) =>
                    setDueCollectData({ ...dueCollectData, paid_amount: e.target.value })
                  }
                  className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-black text-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Discount / Concession (৳)
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={dueCollectData.discount_amount}
                  onChange={(e) =>
                    setDueCollectData({ ...dueCollectData, discount_amount: e.target.value })
                  }
                  className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Payment Method
                </label>
                <CustomSelect
                  value={dueCollectData.payment_method}
                  onChange={(val) =>
                    setDueCollectData({ ...dueCollectData, payment_method: val })
                  }
                  options={[
                    { value: "Cash", label: "Cash" },
                    { value: "bKash", label: "bKash" },
                    { value: "Nagad", label: "Nagad" },
                    { value: "Rocket", label: "Rocket" },
                    { value: "Bank", label: "Bank Transfer" },
                    { value: "Card", label: "Card" },
                  ]}
                  placeholder="Select Payment Method"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Transaction ID / Ref
                </label>
                <input
                  type="text"
                  placeholder="Optional reference"
                  value={dueCollectData.transaction_id}
                  onChange={(e) =>
                    setDueCollectData({ ...dueCollectData, transaction_id: e.target.value })
                  }
                  className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsCollectDueOpen(false)}
                  disabled={submittingDue}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingDue}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  {submittingDue && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm Collection</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. THERMAL RECEIPT MODAL */}
      {invoiceToDelete && (
        <DeleteConfirmModal
          isOpen={!!invoiceToDelete}
          onClose={() => setInvoiceToDelete(null)}
          onConfirm={confirmDeleteInvoice}
          title="চালান মুছে ফেলা"
          warningMessage={`আপনি কি নিশ্চিতভাবে ${invoiceToDelete.order_no} (${invoiceToDelete.customer_name}, মোট: ${formatBdCurrency(invoiceToDelete.net_payable)}) মেমোটি মুছে ফেলতে চান? মুছে ফেললে সংশ্লিষ্ট সকল পণ্য স্টক, ফিড/ডিম/বাচ্চা/ভুট্টা/ঔষধের হিসাব, কাস্টমারের বকেয়া/লেজার এবং ক্যাশ/ব্যাংক ব্যালেন্স স্বয়ংক্রিয়ভাবে ফেরত ও সমন্বয় হয়ে যাবে।`}
          isLoading={isDeletingInvoice}
        />
      )}

      {thermalReceiptData && (
        <ThermalReceiptModal
          receiptData={thermalReceiptData}
          onClose={() => setThermalReceiptData(null)}
          onOpenChallan={(oid) => {
            setChallanOrderId(oid);
            setIsChallanModalOpen(true);
          }}
        />
      )}

      
    </div>
  );
}
