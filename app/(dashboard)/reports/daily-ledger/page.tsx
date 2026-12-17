"use client";
import { BrandPrintLogo } from "@/components/brand-print-logo";

import { useEffect, useState } from "react";
import {
  BookOpen,
  Calendar,
  Printer,
  Download,
  Loader2,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Coins,
  Search,
} from "lucide-react";
import { exportReportToPdf } from "@/lib/pdf-export";
import { formatBdCurrency } from "@/lib/utils";
import { CustomDateRangePicker, Pagination , PageSkeleton } from "@/components/ui";
import { SharePrintButton } from "@/components/share-print-button";

interface LedgerItem {
  id: string;
  timestamp: string;
  date_formatted: string;
  particulars: string;
  party_name: string;
  type: "inflow" | "outflow";
  category: string;
  inflow: number;
  outflow: number;
  ref_no: string;
  payment_method: string;
  running_balance: number;
}

interface Summary {
  opening_balance: number;
  total_inflow: number;
  total_outflow: number;
  net_balance: number;
  total_count: number;
  start_date: string;
  end_date: string;
}

export default function DailyLedgerPage() {
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  async function handleDownloadPdf() {
    setDownloadingPdf(true);
    try {
      await exportReportToPdf(".print-only", {
        filename: "daily-cashbook-ledger-" + new Date().toISOString().slice(0, 10),
      });
    } catch (err) {
      console.error("PDF download failed:", err);
    } finally {
      setDownloadingPdf(false);
    }
  }

  const [ledger, setLedger] = useState<LedgerItem[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);

  const todayStr = new Date().toISOString().split("T")[0];
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const loadData = async () => {
    try {
      setLoading(true);
      const url = `/api/reports/daily-ledger?start_date=${startDate}&end_date=${endDate}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.status === "success") {
        setLedger(data.data);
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
    setCurrentPage(1);
    loadData();
  }, [startDate, endDate]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search]);

  const setPreset = (preset: "today" | "yesterday" | "7days" | "month") => {
    const now = new Date();
    const tStr = now.toISOString().split("T")[0];

    if (preset === "today") {
      setStartDate(tStr);
      setEndDate(tStr);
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
      setEndDate(tStr);
    } else if (preset === "month") {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1)
        .toISOString()
        .split("T")[0];
      setStartDate(firstDay);
      setEndDate(tStr);
    }
  };

  const filteredLedger = ledger.filter(
    (item) =>
      item.particulars.toLowerCase().includes(search.toLowerCase()) ||
      item.party_name.toLowerCase().includes(search.toLowerCase()) ||
      item.ref_no.toLowerCase().includes(search.toLowerCase())
  );

  const startIndex = (currentPage - 1) * pageSize;
  const displayedLedger = filteredLedger.slice(startIndex, startIndex + pageSize);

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
      {/* 1. Header & Quick Print */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/50 dark:text-sky-400 border border-sky-100 dark:border-slate-800 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white m-0 leading-tight">
              দৈনিক জমা-খরচ খাতা (Daily Cashbook Ledger)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              তারিখভিত্তিক নগদ জমা ও খরচের পূর্ণাঙ্গ খতিয়ান এবং রিয়েল-টাইম ব্যালেন্স
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <SharePrintButton
            title={`দৈনিক জমা-খরচ খাতা (${startDate} — ${endDate})`}
            text={`মেসার্স ইমাম হাসমী (IH Poultry Feeds)\nদৈনিক জমা-খরচ খাতা (${startDate} হতে ${endDate})\nমোট জমা: ${formatBdCurrency(summary?.total_inflow || 0)}\nমোট খরচ: ${formatBdCurrency(summary?.total_outflow || 0)}\nসমাপনী ব্যালেন্স: ${formatBdCurrency(summary?.net_balance || 0)}`}
            label="শেয়ার"
            variant="outline"
            size="md"
          />
          <button
            onClick={() => window.print()}
            className="h-[38px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer border border-[#cbd5e1] dark:border-[#334155]"
          >
            <Printer className="w-4 h-4" />
            <span>ক্যাশবুক প্রিন্ট করুন</span>
          </button>
        </div>
      </div>

      {/* 2. Four Ledger Financial KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>প্রারম্ভিক ক্যাশ ব্যালেন্স (Opening Float)</span>
            <Coins className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1">
            {formatBdCurrency(summary?.opening_balance || 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Starting drawer float</div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>মোট নগদ জমা (Cash Inflow)</span>
            <ArrowDownLeft className="w-4 h-4 text-[#1e3a5f]" />
          </div>
          <div className="text-xl font-black text-[#1e3a5f] dark:text-sky-400 mt-1">
            +{formatBdCurrency(summary?.total_inflow || 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Sales & due collections
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>মোট নগদ খরচ (Cash Outflow)</span>
            <ArrowUpRight className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1">
            -{formatBdCurrency(summary?.total_outflow || 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Expenses & supplier pay
          </div>
        </div>

        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>Closing / Net Balance</span>
            <Wallet className="w-4 h-4 text-[#1e3a5f]" />
          </div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
            {formatBdCurrency(summary?.net_balance || 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Remaining drawer cash
          </div>
        </div>
      </div>

      {/* 3. Filters Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-3 rounded-2xl border border-[#cbd5e1] dark:border-[#334155]">
        <div className="relative flex-1 max-w-sm">
          <input
            type="text"
            placeholder="Search particulars, voucher, or party..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-[38px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] font-medium"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <CustomDateRangePicker
            startDate={startDate}
            endDate={endDate}
            onChange={(start, end) => {
              setStartDate(start);
              setEndDate(end);
            }}
            placeholder="তারিখ রেঞ্জ বাছুন"
          />

          <div className="flex items-center gap-1">
            <button
              onClick={() => setPreset("today")}
              className={`h-[38px] px-2.5 rounded-xl text-xs font-bold ${
                startDate === todayStr && endDate === todayStr
                  ? "bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              }`}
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
          </div>
        </div>
      </div>

      {/* 4. Desktop Cashbook Table (Strict Marss Corp Emerald Header #274c77) */}
      <div className="hidden md:block bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="table-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold whitespace-nowrap">
              <th className="text-center w-[50px] p-[10px]">SL</th>
              <th className="w-36 p-[10px]">তারিখ ও সময়</th>
              <th className="p-[10px]">বিবরণ</th>
              <th className="p-[10px]">পার্টি / ক্যাটাগরি</th>
              <th className="p-[10px]">ভাউচার নং</th>
              <th className="text-right p-[10px]">জমা (৳)</th>
              <th className="text-right p-[10px]">খরচ (৳)</th>
              <th className="text-right p-[10px]">ব্যালেন্স (৳)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={8} className="text-center text-slate-400 p-[10px]">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1e3a5f]" />
                  <span>Loading daily ledger transactions...</span>
                </td>
              </tr>
            ) : filteredLedger.length === 0 ? (
              <tr>
                <td colSpan={8} className="text-center text-slate-400 font-bold p-[10px]">
                  No cashbook transactions found for the selected date range.
                </td>
              </tr>
            ) : (
              displayedLedger.map((tx, idx) => (
                <tr
                  key={tx.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td className="text-center font-bold text-slate-500 p-[10px]">
                    {startIndex + idx + 1}
                  </td>
                  <td className="font-mono text-[11px] text-slate-500 whitespace-nowrap p-[10px]">
                    {tx.date_formatted}
                  </td>
                  <td className="font-bold text-slate-800 dark:text-slate-100 p-[10px]">
                    {tx.particulars}
                  </td>
                  <td className="font-medium text-slate-600 dark:text-slate-300 p-[10px]">
                    <span className="px-2 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800">
                      {tx.category}
                    </span>
                  </td>
                  <td className="font-mono text-[11px] text-slate-500 p-[10px]">
                    {tx.ref_no}
                  </td>
                  <td className="text-right font-black text-[#1e3a5f] dark:text-sky-400 p-[10px]">
                    {tx.inflow > 0 ? formatBdCurrency(tx.inflow) : "—"}
                  </td>
                  <td className="text-right font-black text-rose-600 dark:text-rose-400 p-[10px]">
                    {tx.outflow > 0 ? formatBdCurrency(tx.outflow) : "—"}
                  </td>
                  <td className="text-right font-black text-slate-900 dark:text-white p-[10px]">
                    {formatBdCurrency(tx.running_balance)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Desktop Pagination */}
        <Pagination
          currentPage={currentPage}
          totalItems={filteredLedger.length}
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
        {displayedLedger.map((tx) => (
          <div
            key={tx.id}
            className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs space-y-2"
          >
            <div className="flex items-start justify-between">
              <div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    tx.type === "inflow"
                      ? "bg-sky-100 text-[#1e3a5f] dark:bg-sky-950 dark:text-sky-300"
                      : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                  }`}
                >
                  {tx.category}
                </span>
                <p className="text-xs font-bold text-slate-800 dark:text-white mt-1">
                  {tx.particulars}
                </p>
              </div>
              <span
                className={`text-xs font-black ${
                  tx.type === "inflow" ? "text-[#1e3a5f]" : "text-rose-600"
                }`}
              >
                {tx.type === "inflow"
                  ? `+${formatBdCurrency(tx.inflow)}`
                  : `-${formatBdCurrency(tx.outflow)}`}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100 dark:border-slate-800 text-slate-400">
              <span>{tx.date_formatted}</span>
              <span className="font-bold text-slate-700 dark:text-slate-200">
                Balance: {formatBdCurrency(tx.running_balance)}
              </span>
            </div>
          </div>
        ))}

        {/* Mobile Pagination */}
        <Pagination
          currentPage={currentPage}
          totalItems={filteredLedger.length}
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

      {/* DEDICATED PRINT-ONLY LAYOUT (Strict 10px margin, heading details & tables only) */}
      <div className="print-only print-flex text-black bg-white">
        <div>
        <div className="border-b-2 border-[#1e3a5f] pb-2 mb-3 text-center space-y-0.5">
          <div className="flex justify-center">
            <BrandPrintLogo size="lg" />
          </div>
          <p className="text-[10.5px] text-slate-600 font-medium m-0">
            মেরিল রোড, সরদারপাড়া, পাবনা সদর, পাবনা • ০১৭৮৭-২২২৫৯৪, ০১৭২১-৭৯০০৮৮
          </p>
          <h2 className="text-xs font-bold text-slate-800 m-0 uppercase tracking-wider">
            দৈনিক জমা-খরচ খাতা
          </h2>
          <div className="flex justify-center gap-4 text-[10px] text-slate-600">
            <span suppressHydrationWarning>
              প্রিন্ট তারিখ: {new Date().toLocaleDateString("en-GB")} {new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
            </span>
            <span>সময়কাল: <strong className="text-slate-900">{startDate} to {endDate}</strong></span>
            <span>মোট এন্ট্রি: <strong className="text-slate-900">{filteredLedger.length}</strong></span>
          </div>
        </div>

        {/* Printable Cashbook Table */}
        <table className="print-table mb-4">
          <thead>
            <tr className="bg-slate-100 font-bold text-left">
              <th className="text-center w-8">SL</th>
              <th>তারিখ ও সময়</th>
              <th>Particulars / Description</th>
              <th>Category</th>
              <th className="text-right">জমা (৳)</th>
              <th className="text-right">খরচ (৳)</th>
              <th className="text-right">Balance / স্থিতি (৳)</th>
            </tr>
          </thead>
          <tbody>
            {filteredLedger.map((tx, idx) => (
              <tr key={tx.id}>
                <td className="text-center font-bold">{idx + 1}</td>
                <td>{tx.date_formatted}</td>
                <td>
                  <div className="font-bold">{tx.particulars}</div>
                  <div className="text-[9px] text-slate-500">{tx.ref_no}</div>
                </td>
                <td>{tx.category}</td>
                <td className="text-right font-bold text-[#1e3a5f]">
                  {tx.inflow > 0 ? `+${formatBdCurrency(tx.inflow)}` : "-"}
                </td>
                <td className="text-right font-bold text-red-700">
                  {tx.outflow > 0 ? `-${formatBdCurrency(tx.outflow)}` : "-"}
                </td>
                <td className="text-right font-black">
                  {formatBdCurrency(tx.running_balance)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold border-t-2 border-slate-900">
              <td colSpan={4} className="text-right font-bold p-[10px]">
                লেজার সর্বমোট:
              </td>
              <td className="text-right font-black text-[#1e3a5f] p-[10px]">
                +{formatBdCurrency(summary?.total_inflow || 0)}
              </td>
              <td className="text-right font-black text-red-700 p-[10px]">
                -{formatBdCurrency(summary?.total_outflow || 0)}
              </td>
              <td className="text-right font-black text-slate-900 p-[10px]">
                {formatBdCurrency(summary?.net_balance || 0)}
              </td>
            </tr>
          </tfoot>
        </table>
        </div>

        {/* Signatures & Universal Copyright */}
        <div className="mt-auto pt-6 text-[10px] text-slate-800 break-inside-avoid">
          <div className="flex justify-between items-end pb-3">
            <div className="text-center w-36">
              <div className="w-full border-t border-black mb-1"></div>
              <span className="font-bold">প্রস্তুতকারী</span>
            </div>
            <div className="text-center w-36">
              <div className="w-full border-t border-black mb-1"></div>
              <span className="font-bold">ক্যাশিয়ার</span>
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