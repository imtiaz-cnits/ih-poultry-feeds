"use client";
import { BrandPrintLogo } from "@/components/brand-print-logo";

import { useEffect, useState } from "react";
import {
  FileSpreadsheet,
  Search,
  Calendar,
  Printer,
  Download,
  Loader2,
  TrendingUp,
  CreditCard,
  AlertCircle,
  DollarSign,
  ArrowUpRight,
  Filter,
} from "lucide-react";
import { exportReportToPdf } from "@/lib/pdf-export";
import { formatBdCurrency } from "@/lib/utils";
import { CustomDatePicker } from "@/components/ui/date-picker";
import { Pagination , PageSkeleton } from "@/components/ui";

interface SalesOrder {
  id: number;
  order_no: string;
  customer_id: number | null;
  customer_name: string;
  customer_mobile: string;
  items_count: number;
  sub_total: number;
  discount_amount: number;
  delivery_charge: number;
  net_amount: number;
  cost_amount: number;
  profit_amount: number;
  paid_amount: number;
  due_amount: number;
  return_amount: number;
  date: string;
}

interface Summary {
  total_orders: number;
  total_sales_amount: number;
  total_cost_amount: number;
  total_gross_profit: number;
  total_paid_amount: number;
  total_due_amount: number;
  total_discount_amount: number;
  total_return_amount: number;
}

export default function SalesReportPage() {
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  async function handleDownloadPdf() {
    setDownloadingPdf(true);
    try {
      await exportReportToPdf(".print-only", {
        filename: "comprehensive-sales-report-" + new Date().toISOString().slice(0, 10),
      });
    } catch (err) {
      console.error("PDF download failed:", err);
    } finally {
      setDownloadingPdf(false);
    }
  }

  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [userRole, setUserRole] = useState("admin");

  useEffect(() => {
    try {
      const raw = localStorage.getItem("user");
      if (raw) {
        const u = JSON.parse(raw);
        if (u.role) setUserRole(u.role);
      }
    } catch {}
  }, []);

  const canSeeProfit = userRole === "admin" || userRole === "super_admin";

  const loadData = async (silent?: boolean | unknown) => {
    try {
      if (silent !== true) setLoading(true);
      let url = `/api/reports/sales?search=${encodeURIComponent(search)}`;
      if (startDate) url += `&start_date=${startDate}`;
      if (endDate) url += `&end_date=${endDate}`;

      const res = await fetch(url);
      const data = await res.json();
      if (data.status === "success") {
        setOrders(data.data);
        setSummary(data.summary);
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
      loadData(hasLoaded);
    }, hasLoaded ? 250 : 0);
    return () => clearTimeout(timer);
  }, [search, startDate, endDate]);

  const setPreset = (preset: "today" | "yesterday" | "7days" | "month" | "all") => {
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];

    if (preset === "today") {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === "yesterday") {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const yStr = y.toISOString().split("T")[0];
      setStartDate(yStr);
      setEndDate(yStr);
    } else if (preset === "7days") {
      const past = new Date();
      past.setDate(past.getDate() - 7);
      setStartDate(past.toISOString().split("T")[0]);
      setEndDate(todayStr);
    } else if (preset === "month") {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1)
        .toISOString()
        .split("T")[0];
      setStartDate(firstDay);
      setEndDate(todayStr);
    } else if (preset === "all") {
      setStartDate("");
      setEndDate("");
    }
    setCurrentPage(1);
  };

  const startIndex = (currentPage - 1) * pageSize;
  const displayedOrders = orders.slice(startIndex, startIndex + pageSize);

  if (loading && !hasLoaded) {

    return <PageSkeleton />;

  }

  return (
    <div>
      {/* Print-Only Styles and Dedicated Report Template */}
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10px !important;
          }
          body {
            background: #ffffff !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          aside,
          header,
          nav,
          footer,
          .no-print {
            display: none !important;
          }
          .print-only {
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            min-height: calc(297mm - 22mm) !important;
            box-sizing: border-box !important;
            padding: 4px !important;
            margin: 0 !important;
          }
          .print-table {
            width: 100% !important;
            border-collapse: collapse !important;
            font-size: 10px !important;
          }
          .print-table th,
          .print-table td {
            border: 1px solid #94a3b8 !important;
            padding: 4px 6px !important;
          }
          .print-table tr {
            page-break-inside: avoid !important;
          }
        }
        @media screen {
          .print-only {
            display: none !important;
          }
        }
      `}</style>
      <div className="no-print space-y-4">
      {/* 1. Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/50 dark:text-sky-400 border border-sky-100 dark:border-slate-800 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white m-0 leading-tight">
              বিক্রয় ও লাভ-ক্ষতি রিপোর্ট (Sales & Gross Profit Report)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              Detailed breakdown of revenue, COGS, profit margin, cash collected, and dues
            </p>
          </div>
        </div>

        <button
          onClick={() => window.print()}
          className="h-[38px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto border border-[#cbd5e1] dark:border-[#334155]"
        >
          <Printer className="w-4 h-4" />
          <span>রিপোর্ট প্রিন্ট করুন</span>
        </button>
      </div>

      {/* 2. Financial Summary Cards */}
      <div className={`grid grid-cols-2 ${canSeeProfit ? "lg:grid-cols-4" : "lg:grid-cols-3"} gap-2.5 sm:gap-3`}>
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>মোট বিক্রয় আয় (Total Sales)</span>
            <DollarSign className="w-4 h-4 text-[#1e3a5f]" />
          </div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
            {formatBdCurrency(summary?.total_sales_amount || 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {summary?.total_orders || 0} invoices generated
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>ক্যাশ আদায় (Cash Collected)</span>
            <CreditCard className="w-4 h-4 text-[#1e3a5f]" />
          </div>
          <div className="text-xl font-black text-[#1e3a5f] dark:text-sky-400 mt-1">
            {formatBdCurrency(summary?.total_paid_amount || 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Paid at counter / POS
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>কাস্টমার বকেয়া (Customer Due)</span>
            <AlertCircle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1">
            {formatBdCurrency(summary?.total_due_amount || 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Pending customer dues
          </div>
        </div>

        {canSeeProfit && (
          <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
              <span>সম্ভাব্য মোট লাভ (Gross Profit)</span>
              <TrendingUp className="w-4 h-4 text-[#1e3a5f]" />
            </div>
            <div className="text-xl font-black text-[#1e3a5f] dark:text-sky-300 mt-1">
              {formatBdCurrency(summary?.total_gross_profit || 0)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Sales less buying cost & returns
            </div>
          </div>
        )}
      </div>

      {/* 3. Date Filters & Presets */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-3 rounded-2xl border border-[#cbd5e1] dark:border-[#334155]">
        <div className="relative flex-1 max-w-sm">
          <input
            type="text"
            placeholder="Search invoice or customer..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full h-[38px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] font-medium"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <div className="w-[135px]">
              <CustomDatePicker
                value={startDate}
                onChange={(d) => {
                  setStartDate(d);
                  setCurrentPage(1);
                }}
                placeholder="From Date"
              />
            </div>
            <span className="text-xs text-slate-400">to</span>
            <div className="w-[135px]">
              <CustomDatePicker
                value={endDate}
                onChange={(d) => {
                  setEndDate(d);
                  setCurrentPage(1);
                }}
                placeholder="To Date"
              />
            </div>
          </div>

          {/* Quick presets */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPreset("today")}
              className="h-[38px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold"
            >
              Today
            </button>
            <button
              onClick={() => setPreset("yesterday")}
              className="h-[38px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold"
            >
              Yesterday
            </button>
            <button
              onClick={() => setPreset("7days")}
              className="h-[38px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold"
            >
              7 Days
            </button>
            <button
              onClick={() => setPreset("month")}
              className="h-[38px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold"
            >
              This Month
            </button>
            {(startDate || endDate) && (
              <button
                onClick={() => setPreset("all")}
                className="h-[38px] px-2.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-bold"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4. Desktop Table (Rule 5.3 & 5.4: Solid Emerald Header #274c77) */}
      <div className="hidden md:block bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="table-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold whitespace-nowrap">
                <th className="text-center w-[50px] p-[10px]">ক্র: নং</th>
                <th className="p-[10px]">ইনভয়েস ও তারিখ</th>
                <th className="p-[10px]">কাস্টমার</th>
                <th className="text-center p-[10px]">আইটেম</th>
                <th className="text-right p-[10px]">ক্রয় খরচ</th>
                <th className="text-right p-[10px]">বিক্রয় মূল্য (Total ৳)</th>
                <th className="text-right p-[10px]">পরিশোধ (Paid ৳)</th>
                <th className="text-right p-[10px]">বকেয়া (Due ৳)</th>
                {canSeeProfit && <th className="text-right p-[10px]">নিট লাভ</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={canSeeProfit ? 9 : 8} className="text-center text-slate-400 p-[10px]">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1e3a5f]" />
                    <span>Loading sales report...</span>
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={canSeeProfit ? 9 : 8} className="text-center text-slate-400 font-bold p-[10px]">
                    No sales invoices found for the specified period.
                  </td>
                </tr>
              ) : (
                displayedOrders.map((o, idx) => (
                  <tr
                    key={o.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="text-center font-bold text-slate-500 p-[10px]">
                      {startIndex + idx + 1}
                    </td>
                    <td className="p-[10px]">
                      <div className="font-bold text-slate-800 dark:text-slate-100">
                        {o.order_no}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        {o.date}
                      </div>
                    </td>
                    <td className="p-[10px]">
                      <div className="font-bold text-slate-800 dark:text-slate-100">
                        {o.customer_name}
                      </div>
                      {o.customer_mobile && (
                        <div className="text-[10px] text-slate-400">
                          {o.customer_mobile}
                        </div>
                      )}
                    </td>
                    <td className="text-center font-bold text-slate-700 dark:text-slate-300 p-[10px]">
                      {o.items_count}
                    </td>
                    <td className="text-right font-medium text-slate-600 dark:text-slate-400 p-[10px]">
                      {formatBdCurrency(o.cost_amount)}
                    </td>
                    <td className="text-right font-black text-slate-900 dark:text-white p-[10px]">
                      {formatBdCurrency(o.net_amount)}
                    </td>
                    <td className="text-right font-bold text-[#1e3a5f] dark:text-sky-400 p-[10px]">
                      {formatBdCurrency(o.paid_amount)}
                    </td>
                    <td className="text-right font-bold text-rose-600 dark:text-rose-400 p-[10px]">
                      {formatBdCurrency(o.due_amount)}
                    </td>
                    {canSeeProfit && (
                      <td className="text-right font-black text-[#1e3a5f] dark:text-sky-300 p-[10px]">
                        {formatBdCurrency(o.profit_amount)}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Desktop Pagination */}
        <Pagination
          currentPage={currentPage}
          totalItems={orders.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[20, 50, 100, 200, 500]}
        />
      </div>

      {/* 5. Mobile Cards View */}
      <div className="block md:hidden space-y-2.5">
        {displayedOrders.map((o) => (
          <div
            key={o.id}
            className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs space-y-2"
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="font-bold text-xs text-slate-800 dark:text-white">
                  {o.order_no}
                </span>
                <p className="text-[11px] text-slate-500">{o.customer_name}</p>
              </div>
              <span className="font-black text-xs text-slate-900 dark:text-white">
                {formatBdCurrency(o.net_amount)}
              </span>
            </div>

            <div className={`grid ${canSeeProfit ? "grid-cols-3" : "grid-cols-2"} gap-2 text-center text-xs py-1.5 border-y border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 rounded-xl`}>
              <div>
                <div className="text-[10px] text-slate-400">Paid</div>
                <div className="font-bold text-[#1e3a5f]">{formatBdCurrency(o.paid_amount)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Due</div>
                <div className="font-bold text-rose-600">{formatBdCurrency(o.due_amount)}</div>
              </div>
              {canSeeProfit && (
                <div>
                  <div className="text-[10px] text-slate-400">Profit</div>
                  <div className="font-bold text-[#1e3a5f]">{formatBdCurrency(o.profit_amount)}</div>
                </div>
              )}
            </div>

            <div className="text-[10px] text-slate-400 text-right">
              Date: {o.date} &bull; {o.items_count} items
            </div>
          </div>
        ))}

        {/* Mobile Pagination */}
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] overflow-hidden">
          <Pagination
            currentPage={currentPage}
            totalItems={orders.length}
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
      </div>

      {/* DEDICATED PRINT-ONLY LAYOUT (Strict 10px margin, heading details & tables only) */}
      <div className="print-only text-black bg-white">
        <div className="border-b-2 border-[#1e3a5f] pb-2 mb-3">
          <div className="flex justify-between items-start gap-3">
            <div className="flex items-center gap-3">
              <BrandPrintLogo size="md" />
              <div>
                <h1 className="text-lg font-black tracking-tight text-[#1e3a5f] m-0">
                  IH POULTRY FEEDS (মেসার্স ইমাম হাসমী)
                </h1>
                <p className="text-[10.5px] text-slate-600 font-medium m-0">
                  মেরিল রোড, সরদারপাড়া, পাবনা সদর, পাবনা • ০১৭৮৭-২২২৫৯৪, ০১৭২১-৭৯০০৮৮
                </p>
                <h2 className="text-xs font-bold text-slate-800 mt-1 uppercase tracking-wider">
                  Commercial Sales & Gross Profit Statement (বিক্রয় ও লাভ বিবরণী)
                </h2>
              </div>
            </div>
            <div className="text-right text-[10px] text-slate-600">
              <p suppressHydrationWarning>
                Printed: {new Date().toLocaleDateString("en-GB")} {new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
              </p>
              <p>Period: <strong className="text-slate-900">{startDate} to {endDate}</strong></p>
              <p>Invoices: <strong className="text-slate-900">{orders.length}</strong></p>
            </div>
          </div>
        </div>

        {/* Printable Table */}
        <table className="print-table mb-4">
          <thead>
            <tr className="bg-slate-100 font-bold text-left">
              <th className="text-center w-8">ক্র: নং</th>
              <th>তারিখ</th>
              <th>ইনভয়েস নং</th>
              <th>কাস্টমার</th>
              <th className="text-center">আইটেম</th>
              <th className="text-right">বিক্রয় মোট (৳)</th>
              <th className="text-right">পরিশোধিত (৳)</th>
              <th className="text-right">বকেয়া দেনা (৳)</th>
              {canSeeProfit && <th className="text-right">মোট লাভ (৳)</th>}
            </tr>
          </thead>
          <tbody>
            {orders.map((o, idx) => (
              <tr key={o.id}>
                <td className="text-center font-bold">{idx + 1}</td>
                <td>{o.date}</td>
                <td className="font-bold">{o.order_no}</td>
                <td>{o.customer_name}</td>
                <td className="text-center">{o.items_count}</td>
                <td className="text-right font-black">{formatBdCurrency(o.net_amount)}</td>
                <td className="text-right text-[#1e3a5f] font-bold">{formatBdCurrency(o.paid_amount)}</td>
                <td className="text-right text-red-700 font-bold">{formatBdCurrency(o.due_amount)}</td>
                {canSeeProfit && (
                  <td className="text-right font-black text-[#132642]">{formatBdCurrency(o.profit_amount)}</td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold border-t-2 border-slate-900">
              <td colSpan={4} className="text-right font-bold p-[10px]">
                সর্বমোট বিবরণী সামারি:
              </td>
              <td className="text-center p-[10px]">
                {orders.reduce((a, b) => a + b.items_count, 0)} Items
              </td>
              <td className="text-right font-black p-[10px]">
                {formatBdCurrency(summary?.total_sales_amount || 0)}
              </td>
              <td className="text-right font-bold text-[#1e3a5f] p-[10px]">
                {formatBdCurrency(summary?.total_paid_amount || 0)}
              </td>
              <td className="text-right font-bold text-red-700 p-[10px]">
                {formatBdCurrency(summary?.total_due_amount || 0)}
              </td>
              {canSeeProfit && (
                <td className="text-right font-black text-[#132642] p-[10px]">
                  {formatBdCurrency(summary?.total_gross_profit || 0)}
                </td>
              )}
            </tr>
          </tfoot>
        </table>

        {/* Signatures & Universal Copyright */}
        <div className="mt-auto pt-6 text-[10px] text-slate-800 break-inside-avoid">
          <div className="flex justify-between items-end pb-3">
            <div className="text-center w-36">
              <div className="w-full border-t border-black mb-1"></div>
              <span className="font-bold">প্রস্তুতকারী</span>
            </div>
            <div className="text-center w-36">
              <div className="w-full border-t border-black mb-1"></div>
              <span className="font-bold">বিক্রয় ম্যানেজার</span>
            </div>
            <div className="text-center w-36">
              <div className="w-full border-t border-black mb-1"></div>
              <span className="font-bold">অনুমোদনকারী</span>
            </div>
          </div>
          <div className="text-center text-[9px] text-slate-500 pt-2 border-t border-slate-300 mt-2">
            © 2026 IH POULTRY FEEDS (মেসার্স ইমাম হাসমী) | Software By: CodeNext IT
          </div>
        </div>
      </div>
    </div>
  );
}