"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Wallet,
  Search,
  CheckCircle,
  X,
  Loader2,
  AlertTriangle,
  CalendarRange,
  Clock,
} from "lucide-react";
import { formatBdCurrency } from "@/lib/utils";
import { CustomSelect, CustomDatePicker, Pagination, TableSkeleton, PageSkeleton } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { BRAND } from "@/lib/brand";

interface Customer {
  id: number;
  customer_id: string;
  customer_name: string;
  mobile: string;
  address_details?: string | null;
  previous_due_amount: number;
  customer_status?: "ACTIVE" | "CLOSED" | string;
  credit_limit?: number;
  due_schedule?: {
    hasSchedule: boolean;
    isOverdue: boolean;
    windowLabel: string;
    overdueDays: number;
  };
  is_due_overdue?: boolean;
  note?: string | null;
}

export default function CustomerDuesPage() {
  const { toast } = useToast();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [search, setSearch] = useState("");
  const [dueFilter, setDueFilter] = useState<"ALL" | "ACTIVE" | "CLOSED" | "OVER_LIMIT" | "OVERDUE">("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Modal
  const [isCollectModalOpen, setIsCollectModalOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [collectionData, setCollectionData] = useState({
    paid_amount: "",
    discount_amount: "0",
    payment_method: "Cash",
    transaction_id: "",
    due_collection_date: new Date().toISOString().split("T")[0],
    note: "",
  });
  const [saving, setSaving] = useState(false);

  const loadCustomers = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/customers");
      const data = await res.json();
      if (data.status === "success") {
        const withDues = data.data.filter((c: Customer) => c.previous_due_amount > 0);
        setCustomers(withDues);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setHasLoaded(true);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const handleOpenCollect = (c: Customer) => {
    setSelectedCustomer(c);
    setCollectionData({
      paid_amount: String(c.previous_due_amount),
      discount_amount: "0",
      payment_method: "Cash",
      transaction_id: "",
      due_collection_date: new Date().toISOString().split("T")[0],
      note: `${c.customer_status === "CLOSED" ? "ক্লোজড কাস্টমার " : ""}বকেয়া আদায় — ${c.customer_name}`,
    });
    setIsCollectModalOpen(true);
  };

  const handleSubmitCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !collectionData.paid_amount) return;

    try {
      setSaving(true);
      const res = await fetch("/api/customers/due-collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: selectedCustomer.id,
          paid_amount: collectionData.paid_amount,
          discount_amount: collectionData.discount_amount,
          payment_method: collectionData.payment_method,
          transaction_id: collectionData.transaction_id,
          due_collection_date: collectionData.due_collection_date,
          note: collectionData.note,
        }),
      });

      const data = await res.json();
      if (data.status === "success") {
        toast.success("বকেয়া সফলভাবে আদায় করা হয়েছে!");
        setIsCollectModalOpen(false);
        setSelectedCustomer(null);
        setCurrentPage(1);
        loadCustomers();
      } else {
        toast.error(data.message || "বকেয়া আদায় ব্যর্থ হয়েছে");
      }
    } catch {
      toast.error("সার্ভার যোগাযোগ ত্রুটি");
    } finally {
      setSaving(false);
    }
  };

  const activeDueTotal = customers
    .filter((c) => (c.customer_status || "ACTIVE") !== "CLOSED")
    .reduce((sum, c) => sum + c.previous_due_amount, 0);
  const closedDueCustomers = customers.filter((c) => c.customer_status === "CLOSED");
  const closedDueTotal = closedDueCustomers.reduce((sum, c) => sum + c.previous_due_amount, 0);
  const overLimitCustomers = customers.filter(
    (c) => c.previous_due_amount >= Number(c.credit_limit ?? BRAND.DEFAULT_DUE_LIMIT)
  );
  const overdueCustomers = customers.filter((c) => Boolean(c.is_due_overdue));

  const filteredCustomers = customers.filter((c) => {
    const matchesSearch =
      c.customer_name.toLowerCase().includes(search.toLowerCase()) ||
      c.mobile.includes(search) ||
      c.customer_id.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (dueFilter === "ACTIVE") return (c.customer_status || "ACTIVE") !== "CLOSED";
    if (dueFilter === "CLOSED") return c.customer_status === "CLOSED";
    if (dueFilter === "OVER_LIMIT") return c.previous_due_amount >= Number(c.credit_limit ?? BRAND.DEFAULT_DUE_LIMIT);
    if (dueFilter === "OVERDUE") return Boolean(c.is_due_overdue);
    return true;
  });

  const startIndex = (currentPage - 1) * pageSize;
  const displayedCustomers = filteredCustomers.slice(startIndex, startIndex + pageSize);

  const totalDueAmount = customers.reduce((sum, c) => sum + c.previous_due_amount, 0);

  if (loading && !hasLoaded) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/50 dark:text-sky-400 border border-sky-100 dark:border-slate-800 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white m-0 leading-tight">
              কাস্টমার ও ক্লোজড কাস্টমার বকেয়া খতিয়ান
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              সক্রিয় ও আগের ক্লোজড কাস্টমারদের বকেয়া আদায় এবং ১৫ লক্ষ টাকা লিমিট মনিটরিং
            </p>
          </div>
        </div>

        <div className="h-[42px] px-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-center gap-2.5">
          <span className="text-xs font-bold text-rose-700 dark:text-rose-400 uppercase">
            মোট বকেয়া পাওনা:
          </span>
          <span className="text-sm font-black text-rose-800 dark:text-rose-300">
            {formatBdCurrency(totalDueAmount)}
          </span>
        </div>
      </div>

      {/* Filter Tabs: All / Active / Closed Old Dues / Over 15L Limit */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-[#0f172a] p-2.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155]">
        {[
          { id: "ALL", label: `সকল বকেয়া (${customers.length})` },
          { id: "ACTIVE", label: `সক্রিয় বকেয়া • ${formatBdCurrency(activeDueTotal)}` },
          { id: "CLOSED", label: `আগের ক্লোজড কাস্টমার (${closedDueCustomers.length}) • ${formatBdCurrency(closedDueTotal)}` },
          { id: "OVER_LIMIT", label: `লিমিট ক্রস (${overLimitCustomers.length})` },
          { id: "OVERDUE", label: `মেয়াদ উত্তীর্ণ (${overdueCustomers.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setDueFilter(tab.id as any);
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              dueFilter === tab.id
                ? tab.id === "OVER_LIMIT" || tab.id === "OVERDUE"
                  ? "bg-rose-600 text-white shadow-xs"
                  : tab.id === "CLOSED"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-[#1e3a5f] text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="flex items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-3 rounded-2xl border border-[#cbd5e1] dark:border-[#334155]">
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            placeholder="কাস্টমারের নাম, মোবাইল বা আইডি দিয়ে খুঁজুন..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full h-[38px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] font-medium"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>
        <span className="text-xs font-bold text-slate-500">
          মোট বকেয়াদার: {filteredCustomers.length} জন
        </span>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="table-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold whitespace-nowrap">
                <th className="text-center w-[50px] p-[10px]">ক্র: নং</th>
                <th className="p-[10px]">কাস্টমার ও আইডি</th>
                <th className="p-[10px]">মোবাইল নম্বর</th>
                <th className="p-[10px]">ঠিকানা</th>
                <th className="p-[10px]">লিমিট ও সময়সীমা</th>
                <th className="text-right p-[10px]">মোট বকেয়া</th>
                <th className="text-center w-36 p-[10px]">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-0">
                    <TableSkeleton rows={5} columns={7} />
                  </td>
                </tr>
              ) : filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-slate-400 font-bold p-8">
                    <CheckCircle className="w-8 h-8 text-[#1e3a5f] mx-auto mb-2 opacity-80" />
                    <span>এই ফিল্টারে কোনো বকেয়া কাস্টমার নেই।</span>
                  </td>
                </tr>
              ) : (
                displayedCustomers.map((c, idx) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="text-center font-bold text-slate-500 p-[10px]">
                      {startIndex + idx + 1}
                    </td>
                    <td className="p-[10px]">
                      <div className="font-bold text-slate-800 dark:text-slate-100 text-xs flex items-center gap-1.5 flex-wrap">
                        <Link
                          href={`/customers/${c.id}`}
                          className="hover:text-[#1e3a5f] dark:hover:text-sky-400 transition-colors cursor-pointer"
                        >
                          {c.customer_name}
                        </Link>
                        {c.customer_status === "CLOSED" && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9.5px] font-black">
                            ক্লোজড (আগের বকেয়া)
                          </span>
                        )}
                        {c.previous_due_amount >= Number(c.credit_limit ?? BRAND.DEFAULT_DUE_LIMIT) && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9.5px] font-black inline-flex items-center gap-0.5">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            লিমিট ক্রস!
                          </span>
                        )}
                        {c.is_due_overdue && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white text-[9.5px] font-black inline-flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            মেয়াদ উত্তীর্ণ
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        <Link
                          href={`/customers/${c.id}`}
                          className="text-[#1e3a5f] dark:text-sky-400 font-mono font-bold hover:underline cursor-pointer"
                        >
                          {c.customer_id}
                        </Link>
                      </div>
                    </td>
                    <td className="font-bold text-slate-800 dark:text-slate-200 p-[10px]">
                      {c.mobile}
                    </td>
                    <td className="text-slate-600 dark:text-slate-300 p-[10px]">
                      {c.address_details || "N/A"}
                    </td>
                    <td className="p-[10px]">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono font-bold text-[#1e3a5f] dark:text-sky-300 text-[11px]">
                          {formatBdCurrency(Number(c.credit_limit ?? BRAND.DEFAULT_DUE_LIMIT))}
                        </span>
                        {c.due_schedule?.hasSchedule ? (
                          <span className={`text-[10px] font-bold inline-flex items-center gap-1 ${c.is_due_overdue ? "text-rose-600" : "text-amber-700 dark:text-amber-400"}`}>
                            <CalendarRange className="w-3 h-3 shrink-0" />
                            <span>{c.due_schedule.windowLabel}</span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">—</span>
                        )}
                      </div>
                    </td>
                    <td className="text-right p-[10px]">
                      <span className="font-black text-rose-600 dark:text-rose-400 text-xs">
                        {formatBdCurrency(c.previous_due_amount)}
                      </span>
                    </td>
                    <td className="text-center p-[10px]">
                      <button
                        type="button"
                        onClick={() => handleOpenCollect(c)}
                        className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs mx-auto"
                      >
                        <Wallet className="w-3.5 h-3.5 text-amber-300" />
                        <span className="whitespace-nowrap">বকেয়া আদায়</span>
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
          totalItems={filteredCustomers.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[20, 50, 100, 200, 500]}
        />
      </div>

      {/* Mobile Card List */}
      <div className="block md:hidden space-y-2.5">
        {displayedCustomers.map((c) => (
          <div
            key={c.id}
            className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <Link
                  href={`/customers/${c.id}`}
                  className="font-bold text-xs text-slate-900 dark:text-white hover:text-[#1e3a5f] transition-colors flex items-center gap-1.5 flex-wrap"
                >
                  <span>{c.customer_name}</span>
                  {c.customer_status === "CLOSED" && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9.5px] font-black">
                      ক্লোজড
                    </span>
                  )}
                </Link>
                <p className="text-[11px] text-slate-500">{c.mobile}</p>
              </div>
              <Link
                href={`/customers/${c.id}`}
                className="text-[10px] font-mono font-bold text-[#1e3a5f] dark:text-sky-400 hover:underline"
              >
                {c.customer_id}
              </Link>
            </div>

            <div className="bg-slate-50 dark:bg-[#1e293b] p-2 rounded-xl flex justify-between items-center text-xs">
              <span className="text-slate-400 text-[10px]">বকেয়া টাকা:</span>
              <span className="font-black text-rose-600 text-sm">
                {formatBdCurrency(c.previous_due_amount)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleOpenCollect(c)}
              className="w-full h-[34px] rounded-xl bg-[#1e3a5f] text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 text-amber-300" />
              <span>বকেয়া আদায়</span>
            </button>
          </div>
        ))}

        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] overflow-hidden">
          <Pagination
            currentPage={currentPage}
            totalItems={filteredCustomers.length}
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

      {/* Collect Modal */}
      {isCollectModalOpen && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-2xl bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[90vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-amber-300" />
                <h3 className="text-sm font-bold tracking-wide uppercase m-0 text-white">
                  {selectedCustomer.customer_status === "CLOSED"
                    ? "ক্লোজড কাস্টমার বকেয়া আদায়"
                    : "কাস্টমার বকেয়া আদায়"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCollectModalOpen(false)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitCollection} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                <div className="bg-slate-50 dark:bg-[#1e293b] p-3.5 rounded-xl border border-[#cbd5e1] dark:border-[#334155] grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">কাস্টমার:</span>
                    <strong className="font-bold text-slate-800 dark:text-white">
                      {selectedCustomer.customer_name} ({selectedCustomer.mobile})
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">বর্তমান বকেয়া:</span>
                    <strong className="font-bold text-rose-600">
                      {formatBdCurrency(selectedCustomer.previous_due_amount)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">আইডি:</span>
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {selectedCustomer.customer_id}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">অবশিষ্ট বকেয়া:</span>
                    <strong className="font-black text-[#1e3a5f] dark:text-sky-400">
                      {formatBdCurrency(
                        Math.max(
                          0,
                          selectedCustomer.previous_due_amount -
                            (parseFloat(collectionData.paid_amount || "0") || 0) -
                            (parseFloat(collectionData.discount_amount || "0") || 0)
                        )
                      )}
                    </strong>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      আদায়কৃত টাকা (৳) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="any"
                      value={collectionData.paid_amount}
                      onChange={(e) => setCollectionData({ ...collectionData, paid_amount: e.target.value })}
                      className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl font-black text-[#1e3a5f] dark:text-sky-300 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      ছাড় / সমন্বয় (৳)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={collectionData.discount_amount}
                      onChange={(e) => setCollectionData({ ...collectionData, discount_amount: e.target.value })}
                      className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      আদায়ের তারিখ
                    </label>
                    <CustomDatePicker
                      value={collectionData.due_collection_date}
                      onChange={(d) => setCollectionData({ ...collectionData, due_collection_date: d })}
                      placement="auto"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      পেমেন্ট পদ্ধতি
                    </label>
                    <CustomSelect
                      value={collectionData.payment_method}
                      onChange={(val) => setCollectionData({ ...collectionData, payment_method: val })}
                      options={[
                        { value: "Cash", label: "Cash (নগদ)" },
                        { value: "bKash", label: "bKash (বিকাশ)" },
                        { value: "Nagad", label: "Nagad (নগদ MFS)" },
                        { value: "Rocket", label: "Rocket" },
                        { value: "Bank", label: "Bank Transfer (ব্যাংক)" },
                        { value: "Card", label: "Card" },
                      ]}
                      placeholder="পেমেন্ট পদ্ধতি নির্বাচন করুন"
                      searchThreshold={5}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      ট্রানজেকশন আইডি / রেফারেন্স
                    </label>
                    <input
                      type="text"
                      placeholder="ঐচ্ছিক রেফারেন্স"
                      value={collectionData.transaction_id}
                      onChange={(e) => setCollectionData({ ...collectionData, transaction_id: e.target.value })}
                      className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      নোট / মন্তব্য
                    </label>
                    <input
                      type="text"
                      placeholder="ঐচ্ছিক মন্তব্য"
                      value={collectionData.note}
                      onChange={(e) => setCollectionData({ ...collectionData, note: e.target.value })}
                      className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
                    />
                  </div>
                </div>
              </div>

              <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 z-10">
                <button
                  type="button"
                  onClick={() => setIsCollectModalOpen(false)}
                  disabled={saving}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>বকেয়া আদায় নিশ্চিত করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
