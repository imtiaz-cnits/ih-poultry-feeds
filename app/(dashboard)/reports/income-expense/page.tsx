"use client";
import { BrandPrintLogo } from "@/components/brand-print-logo";
import { PageSkeleton } from "@/components/ui/table-skeleton";

import { useEffect, useState } from "react";
import {
  Scale,
  Calendar,
  Printer,
  Download,
  Loader2,
  Coins,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  TrendingUp,
  Tag,
  Truck,
} from "lucide-react";
import { exportReportToPdf } from "@/lib/pdf-export";
import { formatBdCurrency } from "@/lib/utils";
import { CustomDateRangePicker } from "@/components/ui";
import { SharePrintButton } from "@/components/share-print-button";

interface StatementSummary {
  opening_balance: number;
  sales_collection: number;
  due_collection: number;
  total_inflow: number;
  supplier_payments: number;
  total_expenses: number;
  total_outflow: number;
  net_cash_flow: number;
  closing_balance: number;
}

interface ExpenseBreakdown {
  type_name: string;
  count: number;
  total_amount: number;
}

interface SupplierBreakdown {
  name: string;
  total_paid: number;
}

export default function IncomeExpensePage() {
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  async function handleDownloadPdf() {
    setDownloadingPdf(true);
    try {
      await exportReportToPdf(".print-only", {
        filename: "income-expense-statement-" + new Date().toISOString().slice(0, 10),
      });
    } catch (err) {
      console.error("PDF download failed:", err);
    } finally {
      setDownloadingPdf(false);
    }
  }

  const [summary, setSummary] = useState<StatementSummary | null>(null);
  const [expenses, setExpenses] = useState<ExpenseBreakdown[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierBreakdown[]>([]);
  const [loading, setLoading] = useState(true);

  const now = new Date();
  const firstDayStr = new Date(now.getFullYear(), now.getMonth(), 1)
    .toISOString()
    .split("T")[0];
  const todayStr = now.toISOString().split("T")[0];

  const [startDate, setStartDate] = useState(firstDayStr);
  const [endDate, setEndDate] = useState(todayStr);

  const loadData = async () => {
    try {
      setLoading(true);
      const url = `/api/reports/income-expense?start_date=${startDate}&end_date=${endDate}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.status === "success") {
        setSummary(data.summary);
        setExpenses(data.expenses_breakdown);
        setSuppliers(data.supplier_payments_breakdown);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [startDate, endDate]);

  const setPreset = (preset: "today" | "month" | "last30") => {
    const tStr = new Date().toISOString().split("T")[0];
    if (preset === "today") {
      setStartDate(tStr);
      setEndDate(tStr);
    } else if (preset === "month") {
      setStartDate(firstDayStr);
      setEndDate(tStr);
    } else if (preset === "last30") {
      const past = new Date();
      past.setDate(past.getDate() - 30);
      setStartDate(past.toISOString().split("T")[0]);
      setEndDate(tStr);
    }
  };

  if (loading && !summary) {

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
            font-size: 11px !important;
          }
          .print-table th,
          .print-table td {
            border: 1px solid #94a3b8 !important;
            padding: 5px 8px !important;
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

      {/* Screen Layout */}
      <div className="no-print space-y-4">
        {/* 1. Header & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/50 dark:text-sky-400 border border-sky-100 dark:border-slate-800 flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white m-0 leading-tight">
              আয় ও ব্যয় বিবরণী (Income & Expense Statement)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              প্রাপ্তি ও পরিশোধ হিসাব এবং ক্যাটাগরিভিত্তিক ব্যয়ের পূর্ণাঙ্গ বিবরণী
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <SharePrintButton
            title={`আয় ও ব্যয় বিবরণী (${startDate} — ${endDate})`}
            text={`মেসার্স ইমাম হাসমী (IH Poultry Feeds)\nআয় ও ব্যয় বিবরণী (${startDate} হতে ${endDate})\nমোট জমা: ${formatBdCurrency(summary?.total_inflow || 0)}\nমোট খরচ: ${formatBdCurrency(summary?.total_outflow || 0)}\nসমাপনী ব্যালেন্স: ${formatBdCurrency(summary?.closing_balance || 0)}`}
            label="শেয়ার"
            variant="outline"
            size="md"
          />
          <button
            onClick={() => window.print()}
            className="h-[38px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer border border-[#cbd5e1] dark:border-[#334155]"
          >
            <Printer className="w-4 h-4" />
            <span>স্টেটমেন্ট প্রিন্ট করুন</span>
          </button>
        </div>
      </div>

      {/* 2. Top Summary KPI Row */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
              <span>প্রারম্ভিক ব্যালেন্স (Opening Balance)</span>
              <Coins className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1">
              {formatBdCurrency(summary.opening_balance)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Initial cash float</div>
          </div>

          <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
              <span>মোট জমা / প্রাপ্তি (Total Receipts)</span>
              <ArrowDownLeft className="w-4 h-4 text-[#1e3a5f]" />
            </div>
            <div className="text-xl font-black text-[#1e3a5f] dark:text-sky-400 mt-1">
              +{formatBdCurrency(summary.total_inflow)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Sales & customer dues</div>
          </div>

          <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
              <span>মোট খরচ / পরিশোধ (Total Payments)</span>
              <ArrowUpRight className="w-4 h-4 text-rose-600" />
            </div>
            <div className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1">
              -{formatBdCurrency(summary.total_outflow)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Overheads & suppliers</div>
          </div>

          <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
              <span>Closing Balance</span>
              <Wallet className="w-4 h-4 text-[#1e3a5f]" />
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
              {formatBdCurrency(summary.closing_balance)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Net: {formatBdCurrency(summary.net_cash_flow)}
            </div>
          </div>
        </div>
      )}

      {/* 3. Date Range Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-3 rounded-2xl border border-[#cbd5e1] dark:border-[#334155]">
        <CustomDateRangePicker
          startDate={startDate}
          endDate={endDate}
          onChange={(start, end) => {
            setStartDate(start);
            setEndDate(end);
          }}
          placeholder="তারিখ রেঞ্জ বাছুন"
        />

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setPreset("today")}
            className="h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold"
          >
            Today
          </button>
          <button
            onClick={() => setPreset("month")}
            className="h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold"
          >
            This Month
          </button>
          <button
            onClick={() => setPreset("last30")}
            className="h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold"
          >
            Last 30 Days
          </button>
        </div>
      </div>

      {/* 4. Two-Column Dual Financial Ledger (Receipts vs Payments) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Left Card: Cash Receipts / Inflow */}
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
          <div className="modal-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-4 py-3 flex items-center justify-between text-white font-bold text-xs uppercase tracking-wider">
            <div className="flex items-center gap-2">
              <ArrowDownLeft className="w-4 h-4 text-sky-200" />
              <span>Cash Receipts / মোট প্রাপ্তি (জমা)</span>
            </div>
            <span>{formatBdCurrency(summary?.total_inflow || 0)}</span>
          </div>

          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  Sales Cash Collections
                </div>
                <div className="text-[11px] text-slate-400">Counter and POS invoices</div>
              </div>
              <span className="font-black text-[#1e3a5f] dark:text-sky-400">
                {formatBdCurrency(summary?.sales_collection || 0)}
              </span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  Customer Due Collections
                </div>
                <div className="text-[11px] text-slate-400">Past arrears recovered</div>
              </div>
              <span className="font-black text-[#1e3a5f] dark:text-sky-400">
                {formatBdCurrency(summary?.due_collection || 0)}
              </span>
            </div>

            <div className="flex items-center justify-between pt-2 text-xs font-bold text-slate-800 dark:text-slate-200">
              <span>Total Revenue Receipts</span>
              <span className="text-[#1e3a5f] dark:text-sky-300 text-sm font-black">
                {formatBdCurrency(summary?.total_inflow || 0)}
              </span>
            </div>
          </div>
        </div>

        {/* Right Card: Cash Payments / Outflow */}
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
          <div className="bg-rose-700 px-4 py-3 flex items-center justify-between text-white font-bold text-xs uppercase tracking-wider">
            <div className="flex items-center gap-2">
              <ArrowUpRight className="w-4 h-4 text-rose-200" />
              <span>Cash Payments / মোট পরিশোধ (খরচ)</span>
            </div>
            <span>{formatBdCurrency(summary?.total_outflow || 0)}</span>
          </div>

          <div className="p-4 space-y-4">
            {/* Category wise expenses */}
            <div>
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5" />
                <span>Operating Overheads Breakdown</span>
              </div>
              {expenses.length === 0 ? (
                <div className="text-xs text-slate-400 py-2">No operating expenses</div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {expenses.map((exp, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800"
                    >
                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                        {exp.type_name} ({exp.count})
                      </span>
                      <span className="font-bold text-rose-600">
                        {formatBdCurrency(exp.total_amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Supplier Payments */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5" />
                <span>Supplier Due Payments</span>
              </div>
              {suppliers.length === 0 ? (
                <div className="text-xs text-slate-400 py-1">No supplier payments</div>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {suppliers.map((sup, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800"
                    >
                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                        {sup.name}
                      </span>
                      <span className="font-bold text-rose-600">
                        {formatBdCurrency(sup.total_paid)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200">
              <span>Total Expenditure Payments</span>
              <span className="text-rose-600 text-sm font-black">
                {formatBdCurrency(summary?.total_outflow || 0)}
              </span>
            </div>
          </div>
        </div>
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
            প্রাপ্তি ও পরিশোধ বিবরণী
          </h2>
          <div className="flex justify-center gap-4 text-[10px] text-slate-600">
            <span suppressHydrationWarning>
              প্রিন্ট তারিখ: {new Date().toLocaleDateString("en-GB")} {new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
            </span>
            <span>সময়কাল: <strong className="text-slate-900">{startDate} to {endDate}</strong></span>
            <span>মুদ্রা: <strong className="text-slate-900">BDT (৳)</strong></span>
          </div>
        </div>

        {/* Financial Summary Table */}
        <table className="print-table mb-4">
          <thead>
            <tr className="bg-slate-100 font-bold text-left">
              <th>খাত</th>
              <th className="text-right">পরিমাণ (৳)</th>
              <th>মন্তব্য</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>প্রারম্ভিক নগদ স্থিতি</td>
              <td className="text-right font-bold text-amber-700">{formatBdCurrency(summary?.opening_balance || 0)}</td>
              <td>Initial balance</td>
            </tr>
            <tr className="bg-sky-50">
              <td className="font-bold text-[#132642]">(+) বিক্রয় নগদ আদায়</td>
              <td className="text-right font-black text-[#132642]">{formatBdCurrency(summary?.sales_collection || 0)}</td>
              <td>Direct / POS sales collection</td>
            </tr>
            <tr className="bg-sky-50">
              <td className="font-bold text-[#132642]">(+) বকেয়া আদায়</td>
              <td className="text-right font-black text-[#132642]">{formatBdCurrency(summary?.due_collection || 0)}</td>
              <td>Customer arrears collected</td>
            </tr>
            <tr className="bg-slate-100 font-black">
              <td>মোট নগদ প্রাপ্তি</td>
              <td className="text-right font-black text-[#132642]">{formatBdCurrency(summary?.total_inflow || 0)}</td>
              <td>Total Cash Inflow</td>
            </tr>
            <tr>
              <td className="text-red-700">(-) পরিচালন ও খামার ব্যয়</td>
              <td className="text-right font-bold text-red-700">{formatBdCurrency(expenses.reduce((a, b) => a + b.total_amount, 0))}</td>
              <td>Expenses across categories</td>
            </tr>
            <tr>
              <td className="text-red-700">(-) সরবরাহকারী বকেয়া পরিশোধ</td>
              <td className="text-right font-bold text-red-700">{formatBdCurrency(suppliers.reduce((a, b) => a + b.total_paid, 0))}</td>
              <td>Payments to feed/flock suppliers</td>
            </tr>
            <tr className="bg-slate-100 font-black">
              <td>মোট নগদ পরিশোধ</td>
              <td className="text-right font-black text-red-700">{formatBdCurrency(summary?.total_outflow || 0)}</td>
              <td>Total Cash Outflow</td>
            </tr>
            <tr className="bg-slate-200 font-black text-xs">
              <td>সমাপনী নগদ স্থিতি</td>
              <td className="text-right font-black">{formatBdCurrency(summary?.closing_balance || 0)}</td>
              <td>Net: {formatBdCurrency(summary?.net_cash_flow || 0)}</td>
            </tr>
          </tbody>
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
              <span className="font-bold">স্টোর ম্যানেজার</span>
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