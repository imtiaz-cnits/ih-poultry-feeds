"use client";
import { BrandPrintLogo } from "@/components/brand-print-logo";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Printer, X, Truck, MapPin, User, Phone } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { formatUnitBangla } from "@/lib/tiles-calculator";
import { SharePrintButton } from "@/components/share-print-button";

interface ChallanItem {
  id: number;
  product_name: string;
  product_code?: string;
  quantity: number;
  unit: string;
  tile_size?: string | null;
  sqft_per_box?: number | null;
  pcs_per_box?: number | null;
  grade?: string | null;
}

export interface ChallanPrintData {
  id: number;
  challan_no: string;
  order_no: string;
  challan_date: string;
  customer_name: string;
  customer_code?: string;
  customer_mobile: string;
  customer_address: string;
  delivery_address?: string;
  driver_name?: string;
  driver_phone?: string;
  vehicle_no?: string;
  loader_names?: string;
  status: string;
  note?: string;
  created_by?: string;
  items: ChallanItem[];
}

interface ChallanPrintProps {
  challan: ChallanPrintData;
  onClose: () => void;
}

export function ChallanPrintReceipt({ challan, onClose }: ChallanPrintProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    document.body.classList.add("has-modal-print");
    return () => {
      document.body.classList.remove("has-modal-print");
    };
  }, []);

  let totalQty = 0;
  challan.items.forEach((it) => {
    totalQty += Number(it.quantity || 0);
  });

  const uniqueUnits = Array.from(
    new Set(challan.items.map((it) => formatUnitBangla(it.unit)))
  );
  const formattedTotalDispatch =
    uniqueUnits.length === 1
      ? `${totalQty.toLocaleString()} ${uniqueUnits[0]}`
      : `${totalQty.toLocaleString()} একক`;

  const formattedDate = challan.challan_date
    ? new Date(challan.challan_date).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "";

  const challanSheetContent = (
    <div className="space-y-3.5 font-sans text-slate-900 bg-white flex flex-col justify-between w-full text-xs print:min-h-[calc(297mm-16mm)]">
      <div className="space-y-3">
        {/* Official IH Poultry Feeds Letterhead */}
        <div className="text-center border-b-2 border-[#1e3a5f] pb-2.5">
          <div className="flex justify-between text-[10px] font-bold text-[#1e3a5f] mb-1">
            <span>{BRAND.PHONE_HASAN}</span>
            <span>বিসমিল্লাহির রাহমানির রাহীম</span>
            <span>{BRAND.PHONE_WASIM}</span>
          </div>
          <div className="flex justify-center mb-1.5">
            <BrandPrintLogo size="lg" />
          </div>
          <p className="text-[10.5px] text-amber-800 font-bold">
            {BRAND.PROPRIETOR_BN} • {BRAND.DEALER_BN}
          </p>
          <p className="text-[10px] text-slate-600 mt-0.5">{BRAND.ADDRESS_BN}</p>
          <div className="mt-2 inline-block px-3.5 py-0.5 bg-[#1e3a5f] text-white font-bold text-[10px] tracking-wider uppercase">
            DELIVERY CHALLAN / ডেলিভারি চালান
          </div>
        </div>

        {/* Challan, Customer & Driver Info */}
        <div className="grid grid-cols-2 gap-3 p-2.5 border border-[#1e3a5f]/30 text-[11px]">
          <div className="space-y-1">
            <div className="font-bold text-slate-900 text-xs">{challan.customer_name}</div>
            {challan.customer_mobile && (
              <div className="flex items-center gap-1 text-slate-700">
                <Phone className="w-3 h-3 text-[#1e3a5f]" />
                <span>{challan.customer_mobile}</span>
              </div>
            )}
            <div className="flex items-start gap-1 text-slate-700">
              <MapPin className="w-3 h-3 text-[#1e3a5f] shrink-0 mt-0.5" />
              <span>{challan.delivery_address || challan.customer_address || "সরাসরি হস্তান্তর"}</span>
            </div>
          </div>

          <div className="space-y-1 text-right">
            <div>
              <span className="text-slate-500">চালান নং: </span>
              <span className="font-mono font-black text-[#1e3a5f]">{challan.challan_no}</span>
            </div>
            <div>
              <span className="text-slate-500">মেমো নং: </span>
              <span className="font-mono font-bold">{challan.order_no}</span>
            </div>
            <div>
              <span className="text-slate-500">তারিখ: </span>
              <span className="font-bold">{formattedDate}</span>
            </div>
          </div>

          {(challan.vehicle_no || challan.driver_name || challan.driver_phone || challan.loader_names) && (
            <div className="col-span-2 pt-1.5 border-t border-slate-200 flex flex-wrap justify-between gap-2 text-[11px]">
              <span className="font-bold text-[#1e3a5f] flex items-center gap-1">
                <Truck className="w-3.5 h-3.5" />
                গাড়ি নং: {challan.vehicle_no || "—"}
              </span>
              <span className="font-bold text-slate-800 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-[#1e3a5f]" />
                ড্রাইভার: {challan.driver_name || "—"}
                {challan.driver_phone ? ` (${challan.driver_phone})` : ""}
              </span>
              {challan.loader_names && (
                <span className="text-slate-700">
                  <strong>লোডার:</strong> {challan.loader_names}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Items Table */}
        <table className="w-full text-left border-collapse border border-[#1e3a5f] text-[11px]">
          <thead>
            <tr className="bg-[#1e3a5f] text-white font-bold text-[10.5px]">
              <th className="py-1.5 px-2 w-8 text-center border border-[#1e3a5f]">#</th>
              <th className="py-1.5 px-2 border border-[#1e3a5f]">পণ্যের বিবরণ</th>
              <th className="py-1.5 px-2 text-right border border-[#1e3a5f]">পরিমাণ</th>
              <th className="py-1.5 px-2 text-center border border-[#1e3a5f]">একক</th>
            </tr>
          </thead>
          <tbody>
            {challan.items.map((item, idx) => (
              <tr key={item.id || idx}>
                <td className="py-1.5 px-2 text-center text-slate-600 font-mono border border-slate-300">
                  {idx + 1}
                </td>
                <td className="py-1.5 px-2 font-semibold text-slate-900 border border-slate-300">
                  {item.product_name}
                </td>
                <td className="py-1.5 px-2 text-right font-bold font-mono text-slate-900 whitespace-nowrap border border-slate-300">
                  {item.quantity}
                </td>
                <td className="py-1.5 px-2 text-center text-slate-700 whitespace-nowrap border border-slate-300">
                  {formatUnitBangla(item.unit)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 border-t-2 border-[#1e3a5f] font-bold text-slate-900 text-[11px]">
              <td colSpan={2} className="py-1.5 px-2 text-right uppercase border border-slate-300">
                মোট ডেলিভারি (Total Dispatch):
              </td>
              <td colSpan={2} className="py-1.5 px-2 text-right font-mono font-black text-[#1e3a5f] whitespace-nowrap border border-slate-300">
                {formattedTotalDispatch}
              </td>
            </tr>
          </tfoot>
        </table>

        {/* Inspection Notice */}
        <div className="p-2 bg-sky-50/60 border border-[#1e3a5f]/30 text-[10.5px] text-slate-800">
          <span className="font-bold text-[#1e3a5f]">ঘোষণা:</span> পণ্য ও খাদ্যসামগ্রী বুঝিয়া পাইলাম। ডেলিভারি গ্রহণের পূর্বে ফিড, ডিম, বাচ্চা বা ভুট্টার পরিমাণ ও অবস্থা যাচাই করুন।
          {challan.note && (
            <p className="mt-0.5 text-slate-800 font-medium">
              <strong>নোট:</strong> {challan.note}
            </p>
          )}
        </div>
      </div>

      {/* Signatures & Footer */}
      <div className="mt-8 print:mt-auto pt-6 space-y-2.5 break-inside-avoid">
        <div className="grid grid-cols-3 gap-3 text-center text-[10px] font-bold text-[#1e3a5f]">
          <div className="border-t border-slate-500 pt-1">
            ড্রাইভার / ডেলিভারিম্যান
          </div>
          <div className="border-t border-slate-500 pt-1">
            গ্রহণকারীর স্বাক্ষর
          </div>
          <div className="border-t border-slate-500 pt-1">
            অনুমোদনকারীর স্বাক্ষর
          </div>
        </div>
        <div className="pt-2 text-center text-[9.5px] text-slate-500 border-t border-slate-200">
          © {new Date().getFullYear()} {BRAND.COPYRIGHT_OWNER} | Software By: {BRAND.SOFTWARE_BY}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="no-print fixed inset-0 z-[90] bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
        <div className="bg-white text-slate-900 rounded-2xl shadow-2xl max-w-xl w-full max-h-[95vh] flex flex-col overflow-hidden border border-slate-300">
          <div className="h-13 px-4 sm:px-5 bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white flex items-center justify-between shrink-0 shadow-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4 text-amber-300" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-xs tracking-wide leading-tight truncate">
                  ডেলিভারি চালান &bull; {challan.challan_no}
                </h3>
                <p className="text-[10px] text-amber-200 leading-none mt-0.5 truncate">
                  মেমো নং: {challan.order_no}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <SharePrintButton
                title={`ডেলিভারি চালান — ${challan.challan_no}`}
                text={`${BRAND.COMPANY_NAME_BN} (${BRAND.COMPANY_NAME_EN})\nডেলিভারি চালান: ${challan.challan_no}\nমেমো নং: ${challan.order_no}\nকাস্টমার: ${challan.customer_name || "নগদ/খুচরা কাস্টমার"}${challan.driver_name ? `\nড্রাইভার: ${challan.driver_name}` : ""}`}
                label="শেয়ার"
                variant="ghost"
                size="sm"
              />
              <button
                type="button"
                onClick={() => window.print()}
                className="h-8 px-3.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0f1f38] font-black text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>প্রিন্ট চালান</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 rounded-lg bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">{challanSheetContent}</div>
        </div>
      </div>

      {mounted &&
        createPortal(
          <div className="modal-print-portal">{challanSheetContent}</div>,
          document.body
        )}
    </>
  );
}
