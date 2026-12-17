"use client";
import { BrandPrintLogo } from "@/components/brand-print-logo";
import { PageSkeleton } from "@/components/ui/table-skeleton";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Printer, ArrowLeft, Loader2 } from "lucide-react";
import { numberToBanglaWords } from "@/lib/utils";
import { formatUnitBangla } from "@/lib/tiles-calculator";
import { SharePrintButton } from "@/components/share-print-button";

interface PurchaseDetail {
  id: number;
  product_name: string;
  tile_size?: string | null;
  sqft_per_box?: string | null;
  pcs_per_box?: string | null;
  grade?: string | null;
  category?: string | null;
  unit?: string | null;
  quantity: number;
  cost_price: number;
  subtotal: number;
}

interface PurchaseData {
  id: number;
  purchase_id: string;
  referance_no?: string | null;
  date: string | null;
  grand_subtotal: number;
  delivery_charge: number;
  paid_amount: number;
  due_amount: number;
  purchase_payable_amount: number;
  creator: string;
  supplier?: {
    id: number;
    supplier_id?: string;
    name: string;
    company: string;
    mobile: string;
    address?: string | null;
    payable_amount?: number;
  } | null;
  details: PurchaseDetail[];
}

export default function PurchaseBillPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [purchase, setPurchase] = useState<PurchaseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadPurchase() {
      try {
        setLoading(true);
        const res = await fetch(`/api/purchases/${id}`);
        const data = await res.json();
        if (res.ok && data.status === "success") {
          setPurchase(data.data);
        } else {
          setError(data.message || "Failed to load purchase bill");
        }
      } catch (err: any) {
        setError(err?.message || "Communication error loading purchase");
      } finally {
        setLoading(false);
      }
    }
    loadPurchase();
  }, [id]);

  const handlePrint = () => {
    window.print();
  };

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return "N/A";
    const d = new Date(dateStr);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
  };

  // Convert number to Bangladeshi Taka words
  const numberToWords = (num: number): string => {
    const a = [
      "", "One ", "Two ", "Three ", "Four ", "Five ", "Six ", "Seven ", "Eight ", "Nine ",
      "Ten ", "Eleven ", "Twelve ", "Thirteen ", "Fourteen ", "Fifteen ", "Sixteen ",
      "Seventeen ", "Eighteen ", "Nineteen "
    ];
    const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

    const inWords = (n: number): string => {
      let str = "";
      if (n > 9999999) {
        str += inWords(Math.floor(n / 10000000)) + "Crore ";
        n %= 10000000;
      }
      if (n > 99999) {
        str += inWords(Math.floor(n / 100000)) + "Lakh ";
        n %= 100000;
      }
      if (n > 999) {
        str += inWords(Math.floor(n / 1000)) + "Thousand ";
        n %= 1000;
      }
      if (n > 99) {
        str += inWords(Math.floor(n / 100)) + "Hundred ";
        n %= 100;
      }
      if (n > 19) {
        str += b[Math.floor(n / 10)] + " " + a[n % 10];
      } else {
        str += a[n];
      }
      return str;
    };

    const whole = Math.floor(Math.abs(num));
    if (whole === 0) return "Zero";
    return inWords(whole).trim();
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-rose-600 mb-2" />
        <p className="text-sm font-semibold">Loading purchase bill details...</p>
      </div>
    );
  }

  if (error || !purchase) {
    return (
      <div className="max-w-xl mx-auto my-12 p-6 bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 text-center">
        <h2 className="text-lg font-bold text-rose-600 mb-2">Purchase Not Found</h2>
        <p className="text-xs text-slate-500 mb-4">{error || "Unable to display this purchase bill."}</p>
        <button
          onClick={() => router.back()}
          className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold hover:bg-slate-700 transition-colors"
        >
          Go Back
        </button>
      </div>
    );
  }

  const totalBill = purchase.grand_subtotal;
  const netAmount = purchase.grand_subtotal + purchase.delivery_charge;
  const paidAmount = purchase.paid_amount;
  const todayDue = purchase.due_amount;
  const totalPayable =
    purchase.supplier?.payable_amount !== undefined
      ? purchase.supplier.payable_amount
      : purchase.purchase_payable_amount;

  if (loading && !purchase) {

    return <PageSkeleton />;

  }

  return (
    <div className=" font-sans">
      {/* 1. TOP ACTION BAR (Hidden when printing) */}
      <div className="no-print mb-4 flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => router.back()}
          className="px-3 sm:px-5 py-2 sm:py-2.5 rounded-lg bg-[#475569] hover:bg-[#334155] text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 shadow-sm transition-all cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Purchase List</span>
        </button>

        <div className="flex items-center gap-2">
          <SharePrintButton
            title={`ক্রয় মেমো #${purchase.purchase_id}`}
            text={`মেসার্স ইমাম হাসমী (IH Poultry Feeds)\nক্রয় ভাউচার: #${purchase.purchase_id}\nসরবরাহকারী: ${purchase.supplier?.name || "N/A"} (${purchase.supplier?.company || ""})\nমোট বিল: ৳ ${netAmount.toFixed(2)}\nপরিশোধিত: ৳ ${paidAmount.toFixed(2)}\nবকেয়া: ৳ ${todayDue.toFixed(2)}`}
            label="শেয়ার করুন"
            variant="outline"
            size="md"
          />
          <button
            type="button"
            onClick={handlePrint}
            className="px-3 sm:px-5 py-2 sm:py-2.5 rounded-lg bg-[#274c77] hover:bg-[#1e3a5f] text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 shadow-sm transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Bill</span>
          </button>
        </div>
      </div>

      {/* 2. INVOICE SHEET PAPER (Full width) */}
      <div
        id="purchasePrintSheet"
        className="invoice-paper bg-white text-black p-4 sm:p-8 border border-slate-300 w-full min-h-[297mm] shadow-md relative flex flex-col justify-between overflow-hidden print:overflow-visible print:border-none print:shadow-none"
        style={{
          fontFamily: "'Valley Sans', Arial, sans-serif",
          boxSizing: "border-box",
        }}
      >
        <div className="sheet-top-content">
          {/* Centered Official Letterhead */}
          <div className="text-center pb-2.5 border-b border-slate-200 space-y-1">
            <div className="flex justify-center">
              <BrandPrintLogo size="lg" />
            </div>
            <p className="text-[11px] text-slate-700 m-0">
              মেরিল রোড, সরদারপাড়া, পাবনা সদর, পাবনা • মোবাইল: ০১৭৮৭-২২২৫৯৪ (ওয়াসিম), ০১৭২১-৭৯০০৮৮ (হাসান)
            </p>
            <div className="pt-1 flex justify-center">
              <span className="px-4 py-0.5 rounded bg-[#1e3a5f] text-white font-serif font-black text-sm tracking-wider">
                ক্রয় মেমো
              </span>
            </div>
          </div>

          {/* Form Metadata Rows (Two-Column Dotted Grid) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-x-6 gap-y-1.5 sm:gap-y-1 print:gap-y-1 my-3 text-[12px] text-black">
            <div className="flex items-end">
              <span className="font-semibold whitespace-nowrap mr-1">ক্রয় ভাউচার নং:</span>
              <span className="flex-1 border-b border-dotted border-black font-bold font-mono pl-1">
                #{purchase.purchase_id}
              </span>
            </div>

            <div className="flex items-end">
              <span className="font-semibold whitespace-nowrap mr-1">বিল তারিখ:</span>
              <span className="flex-1 border-b border-dotted border-black font-semibold pl-1">
                {formatDate(purchase.date)}
              </span>
            </div>

            <div className="flex items-end">
              <span className="font-semibold whitespace-nowrap mr-1">রেফারেন্স / চালান নং:</span>
              <span className="flex-1 border-b border-dotted border-black font-semibold pl-1">
                {purchase.referance_no || "সরাসরি ইনওয়ার্ড"}
              </span>
            </div>

            <div className="flex items-end">
              <span className="font-semibold whitespace-nowrap mr-1">ক্রেতা / পরিচালনাকারী:</span>
              <span className="flex-1 border-b border-dotted border-black font-semibold pl-1">
                {purchase.creator}
              </span>
            </div>

            <div className="flex items-end">
              <span className="font-semibold whitespace-nowrap mr-1">সরবরাহকারীর নাম:</span>
              <span className="flex-1 border-b border-dotted border-black font-bold pl-1 truncate">
                {purchase.supplier?.name} ({purchase.supplier?.company})
              </span>
            </div>

            <div className="flex items-end">
              <span className="font-semibold whitespace-nowrap mr-1">মোবাইল:</span>
              <span className="flex-1 border-b border-dotted border-black font-bold font-mono pl-1">
                {purchase.supplier?.mobile || "N/A"}
              </span>
            </div>

            <div className="col-span-1 sm:col-span-2 print:col-span-2 flex items-end">
              <span className="font-semibold whitespace-nowrap mr-1">ঠিকানা:</span>
              <span className="flex-1 border-b border-dotted border-black pl-1 truncate">
                {purchase.supplier?.address || "N/A"}
              </span>
            </div>
          </div>

          {/* Items Table */}
          <div className="mt-2 mb-2 overflow-x-auto">
            <table className="w-full text-left border-collapse border border-black text-[12px] min-w-[500px] sm:min-w-0 print:min-w-0">
              <thead>
                <tr className="bg-slate-50 text-black font-bold text-center border-b border-black">
                  <th className="border border-black py-1 px-2 w-[50px]">ক্রমিক</th>
                  <th className="border border-black py-1 px-3 text-left">পণ্যের বিবরণ</th>
                  <th className="border border-black py-1 px-2 w-[110px] text-right">দর (৳)</th>
                  <th className="border border-black py-1 px-2 w-[80px] text-center">পরিমাণ</th>
                  <th className="border border-black py-1 px-3 w-[120px] text-right">মোট টাকা (৳)</th>
                </tr>
              </thead>
              <tbody>
                {purchase.details.map((item, idx) => (
                  <tr key={item.id || idx} className="border-b border-black">
                    <td className="border border-black py-1 px-2 text-center font-medium">
                      {idx + 1}
                    </td>
                    <td className="border border-black py-1 px-3 font-semibold">
                      {item.product_name}
                      {item.unit && (
                        <span className="text-[10px] text-slate-600 block">
                          একক: {formatUnitBangla(item.unit)}
                        </span>
                      )}
                    </td>
                    <td className="border border-black py-1 px-2 text-right font-mono">
                      {item.cost_price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="border border-black py-1 px-2 text-center font-bold whitespace-nowrap">
                      {item.quantity} {formatUnitBangla(item.unit)}
                    </td>
                    <td className="border border-black py-1 px-3 text-right font-mono font-bold">
                      {item.subtotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals Table directly beneath items table */}
          <div className="flex justify-end mt-1 mb-2">
            <div className="w-full sm:w-[42%] print:w-[42%]">
              <table className="w-full border-collapse border border-black text-[12px]">
                <tbody>
                  <tr className="border-b border-black">
                    <td className="border border-black py-1 px-2 font-bold bg-slate-50 w-1/2">
                      মোট বিল:
                    </td>
                    <td className="border border-black py-1 px-2 text-right font-mono font-bold w-1/2">
                      {totalBill.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                  <tr className="border-b border-black">
                    <td className="border border-black py-1 px-2 font-bold bg-slate-50">
                      পরিবহন / ডেলিভারি খরচ:
                    </td>
                    <td className="border border-black py-1 px-2 text-right font-mono font-bold">
                      {purchase.delivery_charge.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                  <tr className="border-b border-black">
                    <td className="border border-black py-1 px-2 font-bold bg-slate-50">
                      পরিশোধিত টাকা:
                    </td>
                    <td className="border border-black py-1 px-2 text-right font-mono font-bold text-[#1e3a5f]">
                      {paidAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                  <tr className="border-b border-black">
                    <td className="border border-black py-1 px-2 font-bold bg-slate-50">
                      আজকের বকেয়া:
                    </td>
                    <td className="border border-black py-1 px-2 text-right font-mono font-bold text-rose-700">
                      {todayDue.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-black py-1 px-2 font-black bg-slate-100">
                      মোট প্রদেয় টাকা:
                    </td>
                    <td className="border border-black py-1 px-2 text-right font-mono font-black text-rose-800 text-[13px]">
                      {totalPayable.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* 3. BOTTOM SUMMARY SECTION */}
        <div className="sheet-bottom-content mt-auto pt-4 print:mt-auto break-inside-avoid">
          {/* In Words */}
          <div className="w-full text-[12px] mb-4">
            <div className="flex items-end">
              <span className="font-semibold whitespace-nowrap mr-1">কথায়:</span>
              <span className="flex-1 border-b border-dotted border-black font-bold pl-1 italic">
                {numberToBanglaWords(netAmount)} টাকা মাত্র
              </span>
            </div>
          </div>

          {/* Signatures */}
          <div className="flex justify-between items-end pt-8 pb-3 text-[11px] font-semibold text-black gap-4">
            <div className="w-32 sm:w-36 print:w-36 text-center border-t border-dotted border-black pt-1">
              প্রস্তুতকারীর স্বাক্ষর
              
            </div>
            <div className="w-32 sm:w-36 print:w-36 text-center border-t border-dotted border-black pt-1">
              গ্রহণকারীর স্বাক্ষর
              
            </div>
            <div className="w-32 sm:w-36 print:w-36 text-center border-t border-dotted border-black pt-1">
              অনুমোদনকারীর স্বাক্ষর
              
            </div>
          </div>

          {/* Bottom Dual Color Accent Bar */}
          <div className="flex h-2.5 w-[calc(100%+2rem)] sm:w-[calc(100%+4rem)] -mx-4 sm:-mx-8 -mb-4 sm:-mb-8 print:w-full print:mx-0 print:mb-1 mt-3">
            <div className="w-1/2 bg-[#dc2626]"></div>
            <div className="w-1/2 bg-[#274c77]"></div>
          </div>

          {/* Copyright Footer */}
          <div className="text-center text-[9px] text-slate-500 pt-1 -mb-2 sm:-mb-6 print:mb-0">
            © 2026 IH POULTRY FEEDS (মেসার্স ইমাম হাসমী) | Software By: CodeNext IT
          </div>
        </div>
      </div>

      {/* PRINT-SPECIFIC CSS */}
      <style jsx global>{`
        @media print {
          body {
            background-color: #ffffff !important;
            color: #000000 !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          header,
          aside,
          nav,
          .no-print,
          footer,
          .dashboard-header,
          [data-sidebar] {
            display: none !important;
          }
          #purchasePrintSheet {
            border: none !important;
            box-shadow: none !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            min-height: calc(297mm - 20mm) !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
          }
          #purchasePrintSheet table {
            width: 100% !important;
            border-collapse: collapse !important;
          }
          #purchasePrintSheet thead {
            display: table-header-group !important;
          }
          #purchasePrintSheet tr {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          @page {
            size: A4 portrait;
            margin: 10px !important;
          }
        }
      `}</style>
    </div>
  );
}
