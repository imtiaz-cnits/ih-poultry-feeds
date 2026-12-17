"use client";
import { BrandPrintLogo } from "@/components/brand-print-logo";

import { useEffect, useState } from "react";
import {
  PackageX,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Search,
  Printer,
  Download,
  Loader2,
  Plus,
  Flame,
  Layers,
  ArrowRight,
} from "lucide-react";
import Link from "next/link";
import { exportReportToPdf } from "@/lib/pdf-export";
import { formatBdCurrency } from "@/lib/utils";
import { Pagination , PageSkeleton } from "@/components/ui";
import { SharePrintButton } from "@/components/share-print-button";

interface ProductItem {
  id: number;
  product_name: string;
  product_code: string | null;
  category: string;
  brand: string;
  unit: string;
  stock: number;
  product_cost: number;
  price: number;
  status: "out_of_stock" | "low_stock" | "healthy";
}

interface FastMover {
  id: number;
  name: string;
  total_sold_qty: number;
  total_revenue: number;
  current_stock: number;
}

interface Summary {
  total_products: number;
  out_of_stock_count: number;
  low_stock_count: number;
  healthy_stock_count: number;
  estimated_restock_cost: number;
}

export default function StockOutReportPage() {
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  async function handleDownloadPdf() {
    setDownloadingPdf(true);
    try {
      await exportReportToPdf(".print-only", {
        filename: "stock-out-inventory-report-" + new Date().toISOString().slice(0, 10),
      });
    } catch (err) {
      console.error("PDF download failed:", err);
    } finally {
      setDownloadingPdf(false);
    }
  }

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [fastMovers, setFastMovers] = useState<FastMover[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);

  // Filters
  const [activeTab, setActiveTab] = useState<"critical" | "out_of_stock" | "low_stock" | "all">("critical");
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const loadData = async (silent?: boolean | unknown) => {
    try {
      if (silent !== true) setLoading(true);
      const url = `/api/reports/stock-out?filter=${activeTab}&search=${encodeURIComponent(search)}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.status === "success") {
        setProducts(data.data);
        setFastMovers(data.fast_movers);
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
    const timer = setTimeout(() => {
      loadData(hasLoaded);
    }, hasLoaded ? 250 : 0);
    return () => clearTimeout(timer);
  }, [activeTab, search]);

  const startIndex = (currentPage - 1) * pageSize;
  const displayedProducts = products.slice(startIndex, startIndex + pageSize);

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
            display: block !important;
            padding: 10px !important;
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
      {/* 1. Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/50 dark:text-sky-400 border border-sky-100 dark:border-rose-900/50 flex items-center justify-center shrink-0">
            <PackageX className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white m-0 leading-tight">
              Stock-Out & Low Inventory Warning Center
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              Immediate restocking alerts, depleted inventory lists, and fast-moving demand
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Link
            href="/purchases"
            className="h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Create Purchase Order</span>
          </Link>

          <SharePrintButton
            title="স্টক আউট / নিম্ন স্টক রিপোর্ট — মেসার্স ইমাম হাসমী"
            text={`মেসার্স ইমাম হাসমী (IH Poultry Feeds)\nস্টক আউট রিপোর্ট\nস্টক শূন্য পণ্য: ${summary?.out_of_stock_count || 0} টি`}
            label="শেয়ার"
            variant="outline"
            size="md"
          />

          <button
            onClick={() => window.print()}
            className="h-[38px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer border border-[#cbd5e1] dark:border-[#334155]"
          >
            <Printer className="w-4 h-4" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* 2. Four KPI Warning Cards */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-rose-200 dark:border-rose-900/50 shadow-xs">
            <div className="flex items-center justify-between text-rose-600 text-xs font-bold">
              <span>Out of Stock (Zero Stock)</span>
              <PackageX className="w-4 h-4" />
            </div>
            <div className="text-xl font-black text-rose-600 mt-1">
              {summary.out_of_stock_count} Items
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Completely depleted</div>
          </div>

          <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-amber-200 dark:border-amber-900/50 shadow-xs">
            <div className="flex items-center justify-between text-amber-600 text-xs font-bold">
              <span>স্বল্প স্টক সতর্কতা (≤ ৫ টি)</span>
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="text-xl font-black text-amber-600 mt-1">
              {summary.low_stock_count} Items
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">পুনরায় অর্ডার সুপারিশকৃত</div>
          </div>

          <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
              <span>পর্যাপ্ত স্টক মজুদ</span>
              <CheckCircle2 className="w-4 h-4 text-[#1e3a5f]" />
            </div>
            <div className="text-xl font-black text-[#1e3a5f] mt-1">
              {summary.healthy_stock_count} Items
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">পর্যাপ্ত মজুদ রয়েছে</div>
          </div>

          <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
              <span>সম্ভাব্য পুনঃমজুদ খরচ</span>
              <TrendingUp className="w-4 h-4 text-[#1e3a5f]" />
            </div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
              {formatBdCurrency(summary.estimated_restock_cost)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">জরুরি পণ্য মজুদের জন্য</div>
          </div>
        </div>
      )}

      {/* 3. Fast Movers Showcase Bar */}
      {fastMovers.length > 0 && (
        <div className="bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center gap-2 mb-3 text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
            <Flame className="w-4 h-4 text-amber-500" />
            <span>সর্বাধিক বিক্রিত দ্রুতগামী পণ্য (গ্রাহক চাহিদা র‍্যাংকিং)</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {fastMovers.slice(0, 5).map((fm, idx) => (
              <div
                key={fm.id}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="whitespace-nowrap inline-flex items-center shrink-0 w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-400 flex items-center justify-center font-black text-[10px]">
                    #{idx + 1}
                  </span>
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                      fm.current_stock <= 0
                        ? "bg-rose-100 text-rose-700"
                        : fm.current_stock <= 5
                        ? "bg-amber-100 text-amber-700"
                        : "bg-sky-100 text-[#1e3a5f]"
                    }`}
                  >
                    Stock: {fm.current_stock}
                  </span>
                </div>
                <div className="font-bold text-slate-800 dark:text-slate-100 truncate" title={fm.name}>
                  {fm.name}
                </div>
                <div className="text-[11px] text-slate-400">
                  Sold: <strong className="text-slate-700 dark:text-slate-200">{fm.total_sold_qty}</strong> pcs
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Filter Tabs & Search Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-3 rounded-2xl border border-[#cbd5e1] dark:border-[#334155]">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setActiveTab("critical")}
            className={`h-[38px] px-3.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === "critical"
                ? "bg-rose-600 text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            }`}
          >
            সকল ঝুঁকিপূর্ণ (≤ ৫)
          </button>
          <button
            onClick={() => setActiveTab("out_of_stock")}
            className={`h-[38px] px-3.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === "out_of_stock"
                ? "bg-rose-600 text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            }`}
          >
            স্টক শেষ (০)
          </button>
          <button
            onClick={() => setActiveTab("low_stock")}
            className={`h-[38px] px-3.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === "low_stock"
                ? "bg-amber-600 text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            }`}
          >
            স্বল্প স্টক (১-৫)
          </button>
          <button
            onClick={() => setActiveTab("all")}
            className={`h-[38px] px-3.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === "all"
                ? "bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            }`}
          >
            সকল পণ্য
          </button>
        </div>

        <div className="relative flex-1 max-w-xs">
          <input
            type="text"
            placeholder="পণ্যের নাম বা ক্যাটাগরি দিয়ে খুঁজুন..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-[38px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] font-medium"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>
      </div>

      {/* 5. Desktop Critical Inventory Table (Strict Marss Corp Rule: Solid Emerald Header #274c77) */}
      <div className="hidden md:block bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="table-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold whitespace-nowrap">
              <th className="w-12 text-center p-[10px]">SL</th>
              <th className="p-[10px]">পণ্যের নাম</th>
              <th className="p-[10px]">ক্যাটাগরি ও ব্র্যান্ড</th>
              <th className="text-right p-[10px]">ক্রয় মূল্য (৳)</th>
              <th className="text-right p-[10px]">বিক্রয় মূল্য (৳)</th>
              <th className="text-center p-[10px]">বর্তমান স্টক</th>
              <th className="text-center w-28 p-[10px]">স্ট্যাটাস</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={7} className="text-center text-slate-400 p-[10px]">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-rose-600" />
                  <span>Loading inventory items...</span>
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center text-slate-400 font-bold p-[10px]">
                  No products found under this filter criteria.
                </td>
              </tr>
            ) : (
              displayedProducts.map((p, idx) => (
                <tr
                  key={p.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td className="text-center text-slate-400 font-mono p-[10px]">
                    {startIndex + idx + 1}
                  </td>
                  <td className="font-bold text-slate-800 dark:text-slate-100 p-[10px]">
                    <div>{p.product_name}</div>
                    {p.product_code && (
                      <div className="text-[10px] text-slate-400 font-mono">
                        Code: {p.product_code}
                      </div>
                    )}
                  </td>
                  <td className="p-[10px]">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {p.category}
                    </span>
                    <span className="text-[11px] text-slate-400 block">{p.brand}</span>
                  </td>
                  <td className="text-right font-medium text-slate-600 dark:text-slate-400 p-[10px]">
                    {formatBdCurrency(p.product_cost)}
                  </td>
                  <td className="text-right font-black text-slate-900 dark:text-white p-[10px]">
                    {formatBdCurrency(p.price)}
                  </td>
                  <td className="text-center font-black text-sm p-[10px]">
                    <span
                      className={
                        p.stock <= 0
                          ? "text-rose-600"
                          : p.stock <= 5
                          ? "text-amber-600"
                          : "text-[#1e3a5f]"
                      }
                    >
                      {p.stock} {p.unit}
                    </span>
                  </td>
                  <td className="text-center p-[10px]">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        p.status === "out_of_stock"
                          ? "bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800"
                          : p.status === "low_stock"
                          ? "bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800"
                          : "bg-sky-100 dark:bg-sky-950/80 text-[#1e3a5f] dark:text-sky-300 border border-sky-300 dark:border-[#1e3a5f]"
                      }`}
                    >
                      {p.status === "out_of_stock"
                        ? "Out of Stock"
                        : p.status === "low_stock"
                        ? "Low Stock"
                        : "Healthy"}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Desktop Pagination */}
        <Pagination
          currentPage={currentPage}
          totalItems={products.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[20, 50, 100, 200, 500]}
        />
      </div>

      {/* 6. Mobile Cards View */}
      <div className="block md:hidden space-y-2.5">
        {displayedProducts.map((p) => (
          <div
            key={p.id}
            className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs space-y-2"
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="font-bold text-xs text-slate-800 dark:text-white">
                  {p.product_name}
                </span>
                <p className="text-[11px] text-slate-500">
                  {p.category} &bull; {p.brand}
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase ${
                  p.status === "out_of_stock"
                    ? "bg-rose-100 text-rose-700"
                    : p.status === "low_stock"
                    ? "bg-amber-100 text-amber-700"
                    : "bg-sky-100 text-[#1e3a5f]"
                }`}
              >
                {p.status.replace("_", " ")}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs py-1 border-t border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">
                Stock:{" "}
                <strong
                  className={
                    p.stock <= 0
                      ? "text-rose-600 font-black"
                      : p.stock <= 5
                      ? "text-amber-600 font-black"
                      : "text-[#1e3a5f] font-black"
                  }
                >
                  {p.stock} {p.unit}
                </strong>
              </span>
              <span className="font-bold text-slate-900 dark:text-white">
                Price: {formatBdCurrency(p.price)}
              </span>
            </div>
          </div>
        ))}

        {/* Mobile Pagination */}
        <Pagination
          currentPage={currentPage}
          totalItems={products.length}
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
            Stock-Out &amp; Low Inventory Warning Report
          </h2>
          <div className="flex justify-center gap-4 text-[10px] text-slate-600">
            <span suppressHydrationWarning>
              Printed: {new Date().toLocaleDateString("en-GB")} {new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
            </span>
            <span>Filter: <strong className="text-slate-900">{activeTab === "all" ? "All Warnings" : activeTab === "out_of_stock" ? "Out of Stock" : "Low Stock"}</strong></span>
            <span>Items Listed: <strong className="text-slate-900">{products.length}</strong></span>
          </div>
        </div>

        {/* Printable Table */}
        <table className="print-table mb-4">
          <thead>
            <tr className="bg-slate-100 font-bold text-left">
              <th className="text-center w-8">SL</th>
              <th>পণ্যের নাম</th>
              <th>Category</th>
              <th>Brand</th>
              <th className="text-center">বর্তমান স্টক</th>
              <th className="text-center">স্ট্যাটাস</th>
              <th className="text-right">ক্রয় মূল্য (৳)</th>
              <th className="text-right">Sell Price (৳)</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p, idx) => (
              <tr key={p.id}>
                <td className="text-center font-bold">{idx + 1}</td>
                <td className="font-bold">{p.product_name}</td>
                <td>{p.category}</td>
                <td>{p.brand}</td>
                <td className="text-center font-black">
                  {p.stock} {p.unit}
                </td>
                <td className="text-center font-bold">
                  {p.stock <= 0 ? "Out of Stock" : "Low Stock"}
                </td>
                <td className="text-right font-medium">{formatBdCurrency(p.product_cost)}</td>
                <td className="text-right font-bold">{formatBdCurrency(p.price)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold border-t-2 border-slate-900">
              <td colSpan={4} className="text-right font-bold p-[10px]">
                Total Listed Depleted Items:
              </td>
              <td colSpan={4} className="text-left font-black p-[10px]">
                {products.length} SKUs requiring restocking
              </td>
            </tr>
          </tfoot>
        </table>
        </div>

        {/* Signatures */}
        <div className="flex justify-between items-end mt-auto pt-8 break-inside-avoid text-[10px] text-slate-600">
          <div className="text-center">
            <div className="w-36 border-t border-slate-400 mb-1"></div>
            <span>Prepared By</span>
          </div>
          <div className="text-center">
            <div className="w-36 border-t border-slate-400 mb-1"></div>
            <span>Inventory Officer</span>
          </div>
          <div className="text-center">
            <div className="w-36 border-t border-slate-400 mb-1"></div>
            <span>Authorized Signature</span>
          </div>
        </div>
      </div>
    </div>
  );
}
