"use client";
import { BrandPrintLogo } from "@/components/brand-print-logo";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { formatBdCurrency } from "@/lib/utils";
import { formatUnitBangla } from "@/lib/tiles-calculator";
import { formatEggsTrayPcs } from "@/lib/unit-calculator";
import { SharePrintButton } from "@/components/share-print-button";
import { Printer, X, Phone, MapPin, FileText, Truck, Users, User } from "lucide-react";
import { BRAND } from "@/lib/brand";

interface ReceiptTrip {
  trip_no: string;
  vehicle_no: string;
  vehicle_name?: string;
  driver_name: string;
  driver_mobile?: string;
  loader_names: string;
  destination: string;
  delivery_charge: number;
  charge_paid_by: string;
}

interface ReceiptProps {
  receiptData: {
    id?: number;
    order_no: string;
    invoice_date: string;
    customer: {
      customer_name: string;
      mobile: string;
      address_details?: string;
    };
    cashier?: string;
    sub_total: number;
    discount_amount: number;
    delivery_charge: number;
    delivery_charge_payer?: "CUSTOMER" | "OFFICE" | string;
    office_delivery_charge?: number;
    return_adjustment_amount: number;
    paid_amount: number;
    due_amount: number;
    previous_due_amount: number;
    payment_method: string;
    transaction_id?: string | null;
    order_note?: string | null;
    vehicle_trip?: ReceiptTrip | null;
    vehicle_trips?: ReceiptTrip[];
    details: Array<{
      product_name: string;
      is_public_item?: boolean;
      qty_label?: string | null;
      quantity: number;
      price: number;
      total: number;
      pieces_total?: number | null;
      category?: string | null;
      unit?: string | null;
    }>;
  };
  onClose: () => void;
  onOpenChallan?: (orderId: number) => void;
}

export function ThermalReceiptModal({ receiptData, onClose }: ReceiptProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    document.body.classList.add("has-modal-print");
    return () => {
      document.body.classList.remove("has-modal-print");
    };
  }, []);

  const isOfficeDelivery =
    receiptData.delivery_charge_payer === "OFFICE" && Number(receiptData.office_delivery_charge || 0) > 0;
  const currentNetBill = Math.max(
    0,
    receiptData.sub_total +
      receiptData.delivery_charge -
      (receiptData.discount_amount + receiptData.return_adjustment_amount)
  );
  const grandTotalWithPrev = receiptData.previous_due_amount + currentNetBill;
  const finalDue = Math.max(0, grandTotalWithPrev - receiptData.paid_amount);
  const tripsList: ReceiptTrip[] =
    Array.isArray(receiptData.vehicle_trips) && receiptData.vehicle_trips.length > 0
      ? receiptData.vehicle_trips
      : receiptData.vehicle_trip
      ? [receiptData.vehicle_trip]
      : [];

  const shareSummaryText = [
    `${BRAND.FIRM_NAME_BN} — ক্যাশ মেমো #${receiptData.order_no}`,
    `তারিখ: ${receiptData.invoice_date} | কাস্টমার: ${receiptData.customer.customer_name}`,
    ...receiptData.details.map(
      (it, i) =>
        `${i + 1}. ${it.product_name}: ${it.qty_label || `${it.quantity} ${formatUnitBangla(it.unit)}`} = ৳${it.total.toFixed(2)}`
    ),
    `মোট: ${formatBdCurrency(grandTotalWithPrev)} | জমা: ${formatBdCurrency(receiptData.paid_amount)} | বাকি: ${formatBdCurrency(finalDue)}`,
  ].join("\n");

  const memoSheetContent = (
    <div className="bg-white text-slate-900 font-sans text-xs flex flex-col justify-between w-full print:min-h-[calc(297mm-16mm)]">
      <div>
        {/* Official IH Poultry Feeds Letterhead */}
        <div className="text-center pb-3 border-b-2 border-[#1e3a5f]">
          <div className="flex justify-between text-[10.5px] font-bold text-[#1e3a5f] mb-1.5">
            <span>{BRAND.PHONE_HASAN}</span>
            <span>বিসমিল্লাহির রাহমানির রাহীম</span>
            <span>{BRAND.PHONE_WASIM}</span>
          </div>
          <div className="flex justify-center mb-1.5">
            <BrandPrintLogo size="lg" />
          </div>
          <p className="text-[11px] font-bold text-amber-800 mt-0.5">
            {BRAND.PROPRIETOR_BN} • {BRAND.DEALER_BN}
          </p>
          <p className="text-[10.5px] text-slate-600 mt-0.5">{BRAND.ADDRESS_BN}</p>
        </div>

        {/* Customer & Memo Metadata */}
        <div className="grid grid-cols-2 gap-4 py-2.5 border-b border-slate-300 text-xs">
          <div className="space-y-0.5">
            <p className="font-black text-sm text-slate-900">{receiptData.customer.customer_name}</p>
            {receiptData.customer.mobile && (
              <div className="flex items-center gap-1 text-slate-700">
                <Phone className="w-3 h-3 text-[#1e3a5f]" />
                <span>{receiptData.customer.mobile}</span>
              </div>
            )}
            {receiptData.customer.address_details && (
              <div className="flex items-start gap-1 text-slate-700">
                <MapPin className="w-3 h-3 mt-0.5 shrink-0 text-[#1e3a5f]" />
                <span>{receiptData.customer.address_details}</span>
              </div>
            )}
          </div>
          <div className="space-y-0.5 text-right">
            <div>
              <span className="text-slate-500">মেমো নং: </span>
              <strong className="font-mono text-[#1e3a5f]">{receiptData.order_no}</strong>
            </div>
            <div>
              <span className="text-slate-500">তারিখ: </span>
              <span className="font-bold">{receiptData.invoice_date}</span>
            </div>
            <div>
              <span className="text-slate-500">মাধ্যম: </span>
              <span className="font-bold uppercase text-[#1e3a5f]">{receiptData.payment_method}</span>
            </div>
          </div>
        </div>

        {/* Multi-Vehicle, Multi-Driver & Multi-Loader Strip */}
        {tripsList.length > 0 && (
          <div className="mt-2.5 p-2.5 border border-[#1e3a5f]/30 bg-sky-50/50 text-[11px] space-y-2">
            {tripsList.map((tr, tIdx) => (
              <div key={tr.trip_no || tIdx} className={tIdx > 0 ? "pt-1.5 border-t border-slate-300 space-y-1" : "space-y-1"}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-[#1e3a5f] flex items-center gap-1">
                    <Truck className="w-3.5 h-3.5 text-[#1e3a5f]" />
                    {tripsList.length > 1 ? `গাড়ি #${tIdx + 1}: ` : "গাড়ি: "}
                    {tr.vehicle_no}
                    {tr.vehicle_name && tr.vehicle_name !== "—" ? ` (${tr.vehicle_name})` : ""}
                  </span>
                  <span className="font-bold text-slate-800 flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-[#1e3a5f]" />
                    ড্রাইভার: {tr.driver_name}
                    {tr.driver_mobile ? ` (${tr.driver_mobile})` : ""}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-700 border-t border-slate-200 pt-1">
                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-amber-700" />
                    <strong>লোডার:</strong> {tr.loader_names || "—"}
                  </span>
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-rose-600" />
                    <strong>গন্তব্য:</strong> {tr.destination || "—"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Items Table */}
        <div className="py-2.5">
          <table className="w-full text-left border-collapse border border-[#1e3a5f] text-xs">
            <thead>
              <tr className="bg-[#1e3a5f] text-white font-bold text-[11px]">
                <th className="py-1.5 px-2 text-center w-8 border border-[#1e3a5f]">#</th>
                <th className="py-1.5 px-2 border border-[#1e3a5f]">বিবরণ</th>
                <th className="py-1.5 px-2 text-center border border-[#1e3a5f]">পরিমাণ</th>
                <th className="py-1.5 px-2 text-right border border-[#1e3a5f]">দর (৳)</th>
                <th className="py-1.5 px-2 text-right border border-[#1e3a5f]">টাকা (৳)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {receiptData.details.map((item, idx) => (
                <tr key={idx}>
                  <td className="py-1.5 px-2 text-center font-semibold border border-slate-300">{idx + 1}</td>
                  <td className="py-1.5 px-2 font-bold border border-slate-300">
                    {item.product_name}
                    {item.is_public_item && (
                      <span className="text-[9.5px] text-amber-800 bg-amber-100 px-1 py-0.5 rounded ml-1">খুচরা</span>
                    )}
                    {item.pieces_total && !item.qty_label && formatUnitBangla(item.unit) !== "পিস" && (
                      <span className="text-[10px] text-slate-600 ml-1">({item.pieces_total} পিস)</span>
                    )}
                  </td>
                  <td className="py-1.5 px-2 text-center font-bold whitespace-nowrap border border-slate-300">
                    {item.qty_label ||
                      (item.pieces_total && item.pieces_total > 0
                        ? formatEggsTrayPcs(item.pieces_total)
                        : `${item.quantity} ${formatUnitBangla(item.unit)}`)}
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono border border-slate-300">{item.price.toFixed(2)}</td>
                  <td className="py-1.5 px-2 text-right font-mono font-bold border border-slate-300">{item.total.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals Summary */}
        <div className="flex justify-end">
          <div className="w-full sm:w-72 space-y-1 text-xs border border-[#1e3a5f] p-3 bg-white">
            <div className="flex justify-between">
              <span>বর্তমান বিল:</span>
              <strong className="font-mono">{formatBdCurrency(receiptData.sub_total)}</strong>
            </div>
            {(receiptData.delivery_charge > 0 || isOfficeDelivery) && (
              <div className="flex justify-between">
                <span>ডেলিভারি চার্জ:</span>
                {isOfficeDelivery ? (
                  <strong className="text-amber-800 text-[11px]">
                    ৳০ (অফিস হতে কর্তন: {formatBdCurrency(receiptData.office_delivery_charge || 0)})
                  </strong>
                ) : (
                  <strong className="font-mono">{formatBdCurrency(receiptData.delivery_charge)}</strong>
                )}
              </div>
            )}
            {receiptData.discount_amount > 0 && (
              <div className="flex justify-between text-rose-600">
                <span>ছাড়:</span>
                <strong className="font-mono">-{formatBdCurrency(receiptData.discount_amount)}</strong>
              </div>
            )}
            <div className="flex justify-between">
              <span>পূর্বের জের:</span>
              <strong className="font-mono">{formatBdCurrency(receiptData.previous_due_amount)}</strong>
            </div>
            <div className="flex justify-between border-t border-[#1e3a5f]/40 pt-1 font-black text-[#1e3a5f]">
              <span>মোট:</span>
              <span className="font-mono">{formatBdCurrency(grandTotalWithPrev)}</span>
            </div>
            <div className="flex justify-between text-[#1e3a5f] font-bold">
              <span>জমা ({receiptData.payment_method}):</span>
              <span className="font-mono">{formatBdCurrency(receiptData.paid_amount)}</span>
            </div>
            <div className="flex justify-between border-t border-[#1e3a5f] pt-1 text-rose-700 font-black text-sm">
              <span>পাওনা (বাকি):</span>
              <span className="font-mono">{formatBdCurrency(finalDue)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Signatures & Footer */}
      <div className="mt-8 print:mt-auto pt-3 border-t border-slate-300 text-center space-y-2.5 break-inside-avoid">
        <div className="flex justify-between text-[11px] font-bold text-[#1e3a5f] pt-5">
          <span className="border-t border-dotted border-slate-700 px-6 pt-1">ক্রেতার স্বাক্ষর</span>
          {receiptData.vehicle_trip && (
            <span className="border-t border-dotted border-slate-700 px-6 pt-1">ড্রাইভারের স্বাক্ষর</span>
          )}
          <span className="border-t border-dotted border-slate-700 px-6 pt-1">বিক্রেতার স্বাক্ষর</span>
        </div>
        <p className="text-[10px] font-bold text-rose-700">{BRAND.MEMO_RETURN_NOTE}</p>
        <p className="text-[9.5px] text-slate-500">
          © {new Date().getFullYear()} {BRAND.COPYRIGHT_OWNER} | Software By: {BRAND.SOFTWARE_BY}
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Screen-only Interactive Modal Preview (completely hidden in print!) */}
      <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
        <div className="w-full max-w-2xl bg-white text-slate-900 rounded-2xl shadow-2xl overflow-hidden max-h-[95vh] flex flex-col border border-[#d6d0c4]">
          {/* Controls Header */}
          <div className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center">
                <FileText className="w-4 h-4 text-amber-300" />
              </div>
              <div>
                <h3 className="text-sm font-bold m-0 leading-tight">ক্যাশ মেমো রসিদ</h3>
                <p className="text-[11px] text-amber-200 leading-none mt-0.5">
                  মেমো নং: {receiptData.order_no}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <SharePrintButton
                title={`ক্যাশ মেমো ${receiptData.order_no}`}
                pdfFilename={`IH-Cash-Memo-${receiptData.order_no}`}
                text={shareSummaryText}
                url={
                  receiptData.id && typeof window !== "undefined"
                    ? `${window.location.origin}/invoices/${receiptData.id}`
                    : undefined
                }
                size="sm"
                variant="ghost"
              />
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0f1f38] text-xs font-black transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <Printer className="w-4 h-4" />
                <span>প্রিন্ট করুন</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">{memoSheetContent}</div>
        </div>
      </div>

      {/* Dedicated Clean Print-Only Portal (Zero Overlay, Zero Card, Zero Background Page!) */}
      {mounted &&
        createPortal(
          <div className="modal-print-portal">{memoSheetContent}</div>,
          document.body
        )}
    </>
  );
}
