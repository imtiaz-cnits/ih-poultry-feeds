"use client";
import { BrandPrintLogo } from "@/components/brand-print-logo";

import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import { Printer, ArrowLeft, Loader2, Truck, MapPin, Users, User } from "lucide-react";
import { numberToBanglaWords, formatBdCurrency } from "@/lib/utils";
import { formatUnitBangla } from "@/lib/tiles-calculator";
import { formatEggsTrayPcs } from "@/lib/unit-calculator";
import { SharePrintButton } from "@/components/share-print-button";
import { BRAND } from "@/lib/brand";

interface InvoiceDetail {
  id: number;
  product_name: string;
  is_public_item?: boolean;
  qty_label?: string | null;
  grade?: string | null;
  category?: string | null;
  unit?: string | null;
  quantity: number;
  pieces_total?: number | null;
  selling_price: number;
  line_total: number;
}

interface InvoiceTrip {
  id: number;
  trip_no: string;
  vehicle_no: string;
  vehicle_name: string;
  driver_name: string;
  driver_mobile: string;
  loader_names: string;
  destination: string;
  delivery_charge: number;
  charge_paid_by: string;
  loading_cost: number;
}

interface InvoiceData {
  id: number;
  order_no: string;
  invoice_date: string | null;
  created_at: string;
  sub_total: number;
  delivery_charge: number;
  delivery_charge_payer?: "CUSTOMER" | "OFFICE" | string;
  office_delivery_charge?: number;
  discount_amount: number;
  return_adjustment_amount: number;
  net_payable: number;
  paid_amount: number;
  due_amount: number;
  previous_due_amount: number;
  order_note?: string | null;
  cashier: string;
  payments?: Array<{
    paid_amount: number;
    payment_method: string;
    transaction_id?: string | null;
  }>;
  vehicle_trip?: InvoiceTrip | null;
  vehicle_trips?: InvoiceTrip[];
  customer?: {
    id: number;
    customer_id?: string;
    customer_name: string;
    mobile: string;
    address_details?: string | null;
    previous_due_amount?: number;
  } | null;
  details: InvoiceDetail[];
}

export default function InvoiceBillPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadInvoice() {
      try {
        setLoading(true);
        const res = await fetch(`/api/invoices/${id}`);
        const data = await res.json();
        if (res.ok && data.status === "success") {
          setInvoice(data.data);
        } else {
          setError(data.message || "মেমো লোড করা যায়নি");
        }
      } catch (err: any) {
        setError(err?.message || "সার্ভার সংযোগে সমস্যা হয়েছে");
      } finally {
        setLoading(false);
      }
    }
    loadInvoice();
  }, [id]);

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return "N/A";
    const d = new Date(dateStr);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-[#1e3a5f] mb-2" />
        <p className="text-sm font-semibold">ক্যাশ মেমো লোড হচ্ছে...</p>
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="max-w-xl mx-auto my-12 p-6 bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 text-center">
        <h2 className="text-lg font-bold text-rose-600 mb-2">মেমো পাওয়া যায়নি</h2>
        <p className="text-xs text-slate-500 mb-4">{error || "এই ক্যাশ মেমোটি প্রদর্শন করা সম্ভব হচ্ছে না।"}</p>
        <button
          onClick={() => router.back()}
          className="px-4 py-2 rounded-xl bg-[#1e3a5f] text-white text-xs font-bold cursor-pointer"
        >
          ফিরে যান
        </button>
      </div>
    );
  }

  const prevDue = Number(invoice.previous_due_amount || 0);
  const currentSubtotal = Number(invoice.sub_total || 0);
  const customerDelivery = Number(invoice.delivery_charge || 0);
  const officeDelivery = Number(invoice.office_delivery_charge || 0);
  const isOfficeDelivery = invoice.delivery_charge_payer === "OFFICE" && officeDelivery > 0;
  const discountAmt = Number(invoice.discount_amount || 0);
  const returnAdj = Number(invoice.return_adjustment_amount || 0);
  const currentNetBill = Number(invoice.net_payable || 0);
  const grandTotalWithPrev = Number((prevDue + currentNetBill).toFixed(2));
  const paidAmount = Number(invoice.paid_amount || 0);
  const finalPayableDue = Number(Math.max(0, grandTotalWithPrev - paidAmount).toFixed(2));
  const paymentMethod = invoice.payments?.[0]?.payment_method || "Cash";
  const tripsList: InvoiceTrip[] =
    Array.isArray(invoice.vehicle_trips) && invoice.vehicle_trips.length > 0
      ? invoice.vehicle_trips
      : invoice.vehicle_trip
      ? [invoice.vehicle_trip]
      : [];

  const shareSummaryText = [
    `${BRAND.FIRM_NAME_BN} (${BRAND.ENGLISH_NAME}) — ক্যাশ মেমো`,
    `মেমো নং: ${invoice.order_no} | তারিখ: ${formatDate(invoice.invoice_date || invoice.created_at)}`,
    `কাস্টমার: ${invoice.customer?.customer_name || "নগদ কাস্টমার"}${invoice.customer?.mobile ? ` (${invoice.customer.mobile})` : ""}`,
    ...invoice.details.map(
      (d, i) =>
        `${i + 1}. ${d.product_name}: ${d.qty_label || `${d.quantity} ${formatUnitBangla(d.unit)}`} = ${formatBdCurrency(d.line_total)}`
    ),
    `বর্তমান বিল: ${formatBdCurrency(currentNetBill)} | পূর্বের জের: ${formatBdCurrency(prevDue)}`,
    `মোট: ${formatBdCurrency(grandTotalWithPrev)} | জমা: ${formatBdCurrency(paidAmount)} | পাওনা (বাকি): ${formatBdCurrency(finalPayableDue)}`,
    tripsList.length > 0
      ? `পরিবহন: ${tripsList.map((t) => `${t.vehicle_no} (ড্রাইভার: ${t.driver_name}, লোডার: ${t.loader_names})`).join(" | ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div className="font-sans">
      {/* Top Action Bar */}
      <div className="no-print mb-4 flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => router.back()}
          className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>মেমো তালিকায় ফিরুন</span>
        </button>
        <div className="flex items-center gap-2">
          <SharePrintButton
            title={`ক্যাশ মেমো ${invoice.order_no} — ${BRAND.FIRM_NAME_BN}`}
            pdfFilename={`IH-Cash-Memo-${invoice.order_no}`}
            text={shareSummaryText}
            label="শেয়ার করুন"
            variant="outline"
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="px-5 py-2 rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Printer className="w-4 h-4 text-amber-300" />
            <span>ক্যাশ মেমো প্রিন্ট করুন</span>
          </button>
        </div>
      </div>

      {/* Official Cash Memo Paper (Modeled after M/S Imam Hasmi Cash Memo) */}
      <div
        id="invoicePrintSheet"
        className="invoice-paper bg-white text-black p-5 sm:p-8 border-2 border-[#1e3a5f] w-full min-h-[275mm] shadow-md relative flex flex-col justify-between overflow-hidden print:overflow-visible print:border-none print:shadow-none"
        style={{ fontFamily: "'Valley Sans', 'Baloo Da 2', sans-serif", boxSizing: "border-box" }}
      >
        <div>
          {/* 1. Top Bismillah & Contact Phones Row (No divider bar below Bismillah) */}
          <div className="flex items-center justify-between text-[11px] font-bold text-[#1e3a5f] mb-1.5">
            <span>মোবাইল: {BRAND.PHONE_HASAN}</span>
            <span className="text-[11px] text-slate-700 font-semibold text-center">
              বিসমিল্লাহির রাহমানির রাহীম
            </span>
            <span>মোবাইল: {BRAND.PHONE_WASIM}</span>
          </div>

          {/* 2. Centered Business Letterhead (Boxless Logo + Tag below special note) */}
          <div className="flex flex-col items-center text-center pb-2.5 border-b-2 border-[#1e3a5f]">
            <div className="flex justify-center mb-1">
              <BrandPrintLogo size="lg" />
            </div>
            <div className="inline-block mt-1 px-4 py-0.5 rounded-full bg-[#1e3a5f] text-white text-[11px] font-bold">
              {BRAND.PROPRIETOR_BN}
            </div>
            <p className="text-xs font-black text-amber-800 mt-1">{BRAND.DEALER_BN}</p>
            <p className="text-[10.5px] text-slate-700 leading-tight mt-0.5">{BRAND.DESC_BN}</p>
            <p className="text-[10px] text-slate-600 font-semibold">{BRAND.SPECIAL_NOTE_BN}</p>
            <div className="mt-1.5 flex justify-center">
              <span className="inline-block px-4 py-0.5 rounded-full bg-[#1e3a5f] text-white text-xs font-black tracking-wider">
                ক্যাশ মেমো
              </span>
            </div>
          </div>

          {/* 3. Address Bar */}
          <div className="bg-[#faf7f2] border border-[#d6d0c4] rounded-lg py-1 px-3 text-center text-[11px] font-bold text-[#1e3a5f] my-2">
            📍 {BRAND.ADDRESS_BN}
          </div>

          {/* 4. Memo Metadata Grid */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 my-2.5 text-[12px] text-black">
            <div className="flex items-end">
              <span className="font-bold whitespace-nowrap mr-1.5 text-[#1e3a5f]">ক্রমিক / মেমো নং:</span>
              <span className="flex-1 border-b border-dotted border-black font-black font-mono pl-1">
                {invoice.order_no}
              </span>
            </div>
            <div className="flex items-end">
              <span className="font-bold whitespace-nowrap mr-1.5 text-[#1e3a5f]">তারিখ:</span>
              <span className="flex-1 border-b border-dotted border-black font-bold pl-1">
                {formatDate(invoice.invoice_date || invoice.created_at)}
              </span>
            </div>
            <div className="flex items-end">
              <span className="font-bold whitespace-nowrap mr-1.5 text-[#1e3a5f]">নাম:</span>
              <span className="flex-1 border-b border-dotted border-black font-black pl-1">
                {invoice.customer?.customer_name || "নগদ কাস্টমার"}
              </span>
            </div>
            <div className="flex items-end">
              <span className="font-bold whitespace-nowrap mr-1.5 text-[#1e3a5f]">মোবাইল:</span>
              <span className="flex-1 border-b border-dotted border-black font-bold font-mono pl-1">
                {invoice.customer?.mobile || "—"}
              </span>
            </div>
            <div className="col-span-2 flex items-end">
              <span className="font-bold whitespace-nowrap mr-1.5 text-[#1e3a5f]">ঠিকানা:</span>
              <span className="flex-1 border-b border-dotted border-black pl-1">
                {invoice.customer?.address_details || "—"}
              </span>
            </div>
          </div>

          {/* 5. Multi-Vehicle, Multi-Driver & Multi-Loader Strip (Req 2) */}
          {(tripsList.length > 0 || customerDelivery > 0 || isOfficeDelivery) && (
            <div className="my-2 p-2.5 rounded-lg bg-amber-50/70 border border-amber-300 text-[11px] text-slate-900 space-y-1.5">
              {tripsList.length > 0 ? (
                tripsList.map((tr, tIdx) => (
                  <div
                    key={tr.id || tIdx}
                    className={`flex flex-wrap items-center justify-between gap-2 ${
                      tIdx > 0 ? "pt-1.5 border-t border-amber-200/80" : ""
                    }`}
                  >
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="inline-flex items-center gap-1 font-bold text-[#1e3a5f]">
                        <Truck className="w-3.5 h-3.5 text-amber-700" />
                        {tripsList.length > 1 ? `গাড়ি #${tIdx + 1}: ` : "গাড়ি: "}
                        {tr.vehicle_no}
                        {tr.vehicle_name && tr.vehicle_name !== "—" ? ` (${tr.vehicle_name})` : ""}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3 h-3 text-[#1e3a5f]" />
                        <strong>ড্রাইভার:</strong> {tr.driver_name}
                        {tr.driver_mobile ? ` (${tr.driver_mobile})` : ""}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-amber-700" />
                        <strong>লোডার:</strong> {tr.loader_names || "—"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-rose-600" />
                        <strong>গন্তব্য:</strong> {tr.destination}
                      </span>
                    </div>
                    {tIdx === 0 && (
                      <div className="font-black">
                        {isOfficeDelivery ? (
                          <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 border border-amber-400">
                            ডেলিভারি চার্জ: {formatBdCurrency(officeDelivery)} (অফিস হতে কর্তন — কাস্টমার বিল ৳০.০০)
                          </span>
                        ) : customerDelivery > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-sky-100 text-[#1e3a5f] border border-[#1e3a5f]/30">
                            ডেলিভারি চার্জ: {formatBdCurrency(customerDelivery)} (কাস্টমার প্রদেয়)
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="flex justify-end font-black">
                  {isOfficeDelivery ? (
                    <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 border border-amber-400">
                      ডেলিভারি চার্জ: {formatBdCurrency(officeDelivery)} (অফিস হতে কর্তন — কাস্টমার বিল ৳০.০০)
                    </span>
                  ) : customerDelivery > 0 ? (
                    <span className="px-2 py-0.5 rounded bg-sky-100 text-[#1e3a5f] border border-[#1e3a5f]/30">
                      ডেলিভারি চার্জ: {formatBdCurrency(customerDelivery)} (কাস্টমার প্রদেয়)
                    </span>
                  ) : null}
                </div>
              )}
            </div>
          )}

          {/* 6. Line Items Table */}
          <div className="mt-2 mb-3">
            <table className="w-full text-left border-collapse border border-[#1e3a5f] text-[12px]">
              <thead>
                <tr className="bg-[#1e3a5f] text-white font-bold text-center">
                  <th className="border border-[#1e3a5f] py-1.5 px-2 w-[45px]">সংখ্যা</th>
                  <th className="border border-[#1e3a5f] py-1.5 px-3 text-left">বিবরণ</th>
                  <th className="border border-[#1e3a5f] py-1.5 px-2 w-[125px] text-center">পরিমাণ</th>
                  <th className="border border-[#1e3a5f] py-1.5 px-2 w-[105px] text-right">দর (৳)</th>
                  <th className="border border-[#1e3a5f] py-1.5 px-3 w-[125px] text-right">টাকা (৳)</th>
                </tr>
              </thead>
              <tbody>
                {invoice.details.map((item, idx) => (
                  <tr key={item.id || idx} className="border-b border-[#1e3a5f]/40">
                    <td className="border border-[#1e3a5f]/40 py-1.5 px-2 text-center font-bold">
                      {idx + 1}.
                    </td>
                    <td className="border border-[#1e3a5f]/40 py-1.5 px-3 font-bold">
                      {item.product_name}
                      {item.is_public_item && (
                        <span className="text-[10px] text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded ml-1.5 font-bold">
                          খুচরা
                        </span>
                      )}
                      {item.pieces_total && item.pieces_total > 0 && !item.qty_label && formatUnitBangla(item.unit) !== "পিস" && (
                        <span className="text-[10.5px] text-slate-600 font-semibold ml-1.5">
                          ({formatEggsTrayPcs(item.pieces_total)} = {item.pieces_total.toLocaleString("en-US")} পিস)
                        </span>
                      )}
                    </td>
                    <td className="border border-[#1e3a5f]/40 py-1.5 px-2 text-center font-bold whitespace-nowrap">
                      {item.qty_label ||
                        (item.pieces_total && item.pieces_total > 0
                          ? formatEggsTrayPcs(item.pieces_total)
                          : `${item.quantity} ${formatUnitBangla(item.unit)}`)}
                    </td>
                    <td className="border border-[#1e3a5f]/40 py-1.5 px-2 text-right font-mono font-semibold">
                      {item.selling_price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="border border-[#1e3a5f]/40 py-1.5 px-3 text-right font-mono font-black">
                      {item.line_total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 7. Bottom Financial Summary Box (Matching Image 3: পূর্বের জের / মোট / জমা / পাওনা) */}
          <div className="flex flex-col sm:flex-row print:flex-row justify-between items-start gap-4 mt-2">
            <div className="flex-1 text-[11.5px] space-y-1.5">
              <div>
                <span className="font-bold text-[#1e3a5f]">কথায় (বর্তমান বিল): </span>
                <span className="font-bold italic border-b border-dotted border-black">
                  {numberToBanglaWords(currentNetBill)} টাকা মাত্র
                </span>
              </div>
              <div>
                <span className="font-bold text-[#1e3a5f]">পরিশোধ মাধ্যম: </span>
                <span className="font-bold uppercase">{paymentMethod}</span>
                {invoice.payments?.[0]?.transaction_id && (
                  <span className="ml-2 font-mono text-[10.5px]">TrxID: {invoice.payments[0].transaction_id}</span>
                )}
              </div>
              {invoice.order_note && (
                <div className="text-[11px] text-slate-700">
                  <strong>বিশেষ নোট:</strong> {invoice.order_note}
                </div>
              )}
              <div className="pt-2 text-[11px] font-bold text-rose-700">
                {BRAND.MEMO_RETURN_NOTE}
              </div>
            </div>

            <div className="w-full sm:w-[46%] print:w-[46%]">
              <table className="w-full border-collapse border border-[#1e3a5f] text-[12px]">
                <tbody>
                  <tr className="border-b border-[#1e3a5f]/40">
                    <td className="border border-[#1e3a5f]/40 py-1 px-2.5 font-bold bg-[#faf7f2]">বর্তমান পণ্যের বিল:</td>
                    <td className="border border-[#1e3a5f]/40 py-1 px-2.5 text-right font-mono font-bold">
                      {formatBdCurrency(currentSubtotal)}
                    </td>
                  </tr>

                  {(customerDelivery > 0 || isOfficeDelivery) && (
                    <tr className="border-b border-[#1e3a5f]/40">
                      <td className="border border-[#1e3a5f]/40 py-1 px-2.5 font-bold bg-[#faf7f2]">
                        {isOfficeDelivery ? (
                          <span>
                            ডেলিভারি চার্জ{" "}
                            <span className="text-[10px] text-amber-800 block font-semibold">
                              (অফিস হতে কর্তন: {formatBdCurrency(officeDelivery)})
                            </span>
                          </span>
                        ) : (
                          "ডেলিভারি / গাড়ি ভাড়া (+):"
                        )}
                      </td>
                      <td className="border border-[#1e3a5f]/40 py-1 px-2.5 text-right font-mono font-bold">
                        {isOfficeDelivery ? (
                          <span className="text-amber-700">৳ 0.00 (অফিস)</span>
                        ) : (
                          formatBdCurrency(customerDelivery)
                        )}
                      </td>
                    </tr>
                  )}

                  {discountAmt > 0 && (
                    <tr className="border-b border-[#1e3a5f]/40">
                      <td className="border border-[#1e3a5f]/40 py-1 px-2.5 font-bold bg-[#faf7f2]">ছাড় / ডিসকাউন্ট (−):</td>
                      <td className="border border-[#1e3a5f]/40 py-1 px-2.5 text-right font-mono font-bold text-rose-600">
                        -{formatBdCurrency(discountAmt)}
                      </td>
                    </tr>
                  )}

                  {returnAdj > 0 && (
                    <tr className="border-b border-[#1e3a5f]/40">
                      <td className="border border-[#1e3a5f]/40 py-1 px-2.5 font-bold bg-[#faf7f2]">ডিম / বিনিময় সমন্বয় (−):</td>
                      <td className="border border-[#1e3a5f]/40 py-1 px-2.5 text-right font-mono font-bold text-teal-700">
                        -{formatBdCurrency(returnAdj)}
                      </td>
                    </tr>
                  )}

                  <tr className="border-b border-[#1e3a5f]/40">
                    <td className="border border-[#1e3a5f]/40 py-1 px-2.5 font-bold bg-[#faf7f2]">পূর্বের জের:</td>
                    <td className="border border-[#1e3a5f]/40 py-1 px-2.5 text-right font-mono font-bold">
                      {formatBdCurrency(prevDue)}
                    </td>
                  </tr>

                  <tr className="border-b border-[#1e3a5f]/40 bg-slate-100">
                    <td className="border border-[#1e3a5f]/40 py-1.5 px-2.5 font-black text-[#1e3a5f]">মোট:</td>
                    <td className="border border-[#1e3a5f]/40 py-1.5 px-2.5 text-right font-mono font-black text-[#1e3a5f]">
                      {formatBdCurrency(grandTotalWithPrev)}
                    </td>
                  </tr>

                  <tr className="border-b border-[#1e3a5f]/40">
                    <td className="border border-[#1e3a5f]/40 py-1 px-2.5 font-bold bg-[#faf7f2]">জমা ({paymentMethod}):</td>
                    <td className="border border-[#1e3a5f]/40 py-1 px-2.5 text-right font-mono font-black text-[#1e3a5f]">
                      {formatBdCurrency(paidAmount)}
                    </td>
                  </tr>

                  <tr className="bg-amber-50">
                    <td className="border border-[#1e3a5f] py-1.5 px-2.5 font-black text-[#1e3a5f] text-[13px]">পাওনা (বাকি):</td>
                    <td className="border border-[#1e3a5f] py-1.5 px-2.5 text-right font-mono font-black text-rose-700 text-[13.5px]">
                      {formatBdCurrency(finalPayableDue)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* 8. Bottom Signatures & Dual Brand Bar */}
        <div className="mt-auto pt-8 break-inside-avoid">
          <div className="text-center text-xs font-bold text-[#1e3a5f] mb-6 italic">
            ধন্যবাদ আবার আসবেন
          </div>

          <div className="flex justify-between items-end pb-3 text-[11.5px] font-bold text-[#1e3a5f] gap-4">
            <div className="w-36 text-center border-t border-dotted border-black pt-1">
              ক্রেতার স্বাক্ষর
            </div>
            {invoice.vehicle_trip && (
              <div className="w-36 text-center border-t border-dotted border-black pt-1">
                ড্রাইভারের স্বাক্ষর
              </div>
            )}
            <div className="w-36 text-center border-t border-dotted border-black pt-1">
              বিক্রেতার স্বাক্ষর
            </div>
          </div>

          <div className="flex h-2.5 w-[calc(100%+2.5rem)] sm:w-[calc(100%+4rem)] -mx-5 sm:-mx-8 -mb-5 sm:-mb-8 print:w-full print:mx-0 print:mb-1 mt-2">
            <div className="w-1/2 bg-[#1e3a5f]"></div>
            <div className="w-1/2 bg-[#d97706]"></div>
          </div>

          <div className="text-center text-[9px] text-slate-500 pt-2 -mb-3 sm:-mb-6 print:mb-0">
            © {new Date().getFullYear()} {BRAND.COPYRIGHT_OWNER} | Software By: {BRAND.SOFTWARE_BY}
          </div>
        </div>
      </div>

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
          footer {
            display: none !important;
          }
          #invoicePrintSheet {
            border: none !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            margin: 0 !important;
            padding: 6px !important;
            width: 100% !important;
            max-width: 100% !important;
            min-height: calc(297mm - 16mm) !important;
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
