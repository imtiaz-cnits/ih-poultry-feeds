"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Share2,
  Copy,
  Check,
  MessageCircle,
  Printer,
  Link2,
  FileDown,
  Send,
  Loader2,
  ChevronDown,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { BRAND } from "@/lib/brand";
import { generatePrintPdf } from "@/lib/pdf-export";

interface SharePrintButtonProps {
  title: string;
  text?: string;
  url?: string;
  /** Optional explicit CSS selector for the printable table/sheet (auto-detected if omitted) */
  targetSelector?: string;
  /** Optional filename prefix for the downloaded/shared PDF */
  pdfFilename?: string;
  /** Compact icon+label styling */
  compact?: boolean;
  className?: string;
  /** Visible button label (default: শেয়ার) */
  label?: string;
  variant?: "outline" | "ghost" | "solid";
  size?: "sm" | "md";
}

/**
 * Universal Redesigned Share & Print-Exact PDF Button (Req 2 & 4).
 * - Generates a true A4 PDF matching the exact print view (with logo, Royal Navy header & table design)
 * - Downloads the PDF file AND shares the actual `.pdf` file via OS Web Share (`navigator.share({ files })`)
 * - Also offers direct PDF Download, WhatsApp Share, Copy Summary, Copy Link, and Browser Print.
 */
export function SharePrintButton({
  title,
  text,
  url,
  targetSelector,
  pdfFilename,
  compact = false,
  className = "",
  label = "শেয়ার",
  variant = "outline",
  size = "md",
}: SharePrintButtonProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const isCompact = compact || size === "sm";

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const btn = buttonRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuWidth = 256;
      const menuEstHeight = 310;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // Prefer aligning right edge with button; clamp cleanly inside viewport
      let left = rect.right - menuWidth;
      if (left < 10) left = 10;
      if (left + menuWidth > vw - 10) left = Math.max(10, vw - menuWidth - 10);

      // Prefer opening right below button; flip above only if clipped at bottom and enough room above
      let top = rect.bottom + 8;
      if (top + menuEstHeight > vh - 10 && rect.top - menuEstHeight - 8 > 10) {
        top = rect.top - menuEstHeight - 8;
      }
      setMenuPos({ top, left });
    };

    updatePosition();
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!containerRef.current?.contains(target) && !menuRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const resolvedUrl =
    url || (typeof window !== "undefined" ? window.location.href : "");
  const fullText = [
    `${BRAND.NAME_BN} (${BRAND.NAME_EN})`,
    title,
    text || "",
    resolvedUrl ? `লিংক: ${resolvedUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const resolvedPdfName = pdfFilename || title || "ih-poultry-feeds-document";

  const handleDownloadAndSharePdf = async (shareViaOs = true) => {
    try {
      setGeneratingPdf(true);
      setOpen(false);

      // Generate exact print-design PDF and ALWAYS download a copy cleanly
      const { file, filename } = await generatePrintPdf(targetSelector || null, {
        filename: resolvedPdfName,
        reportTitle: title,
        skipDownload: false,
      });

      if (shareViaOs && typeof navigator !== "undefined" && typeof navigator.share === "function") {
        const canShareFiles =
          typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });

        if (canShareFiles) {
          try {
            await navigator.share({
              title: `${BRAND.NAME_BN} — ${title}`,
              text: `${BRAND.NAME_BN} (${BRAND.NAME_EN}) — ${title}`,
              files: [file],
            });
            toast.success(`"${filename}" ডাউনলোড ও শেয়ার সম্পন্ন হয়েছে!`, "PDF শেয়ার সফল");
            return;
          } catch (err: any) {
            if (err?.name === "AbortError") {
              toast.success(`"${filename}" ডাউনলোড হয়েছে!`, "PDF ডাউনলোড");
              return;
            }
          }
        }
      }

      toast.success(
        shareViaOs
          ? `"${filename}" প্রিন্ট ডিজাইনে ডাউনলোড হয়েছে — এখন WhatsApp বা যেকোনো অ্যাপে ফাইলটি পাঠাতে পারবেন!`
          : `"${filename}" প্রিন্ট ডিজাইনে ডাউনলোড সম্পন্ন হয়েছে!`,
        "PDF তৈরি সম্পন্ন"
      );
    } catch (err: any) {
      console.error("Share PDF error:", err);
      toast.error(err?.message || "PDF তৈরি করতে সমস্যা হয়েছে", "ত্রুটি");
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleWhatsAppWithPdf = async () => {
    try {
      setGeneratingPdf(true);
      setOpen(false);
      const { filename } = await generatePrintPdf(targetSelector || null, {
        filename: resolvedPdfName,
        reportTitle: title,
        skipDownload: false,
      });
      toast.success(`"${filename}" ডাউনলোড হয়েছে! WhatsApp-এ অ্যাটাচ করুন।`, "PDF ডাউনলোড");
      const waUrl = `https://wa.me/?text=${encodeURIComponent(fullText)}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
    } catch {
      const waUrl = `https://wa.me/?text=${encodeURIComponent(fullText)}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      toast.success("শেয়ার তথ্য কপি করা হয়েছে!", "কপি সফল");
      setTimeout(() => setCopied(false), 1800);
      setOpen(false);
    } catch {
      toast.error("কপি করা যায়নি", "ত্রুটি");
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(resolvedUrl);
      toast.success("লিংক কপি করা হয়েছে!", "কপি সফল");
      setOpen(false);
    } catch {
      toast.error("লিংক কপি করা যায়নি", "ত্রুটি");
    }
  };

  const handlePrintNow = () => {
    setOpen(false);
    setTimeout(() => window.print(), 80);
  };

  const variantClass =
    variant === "ghost"
      ? "bg-white/15 hover:bg-white/25 text-white border border-white/35 backdrop-blur-xs shadow-xs"
      : variant === "solid"
      ? "bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:brightness-110 text-white border border-[#132642] shadow-sm"
      : "bg-white dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 text-[#1e3a5f] dark:text-sky-200 border-[1.5px] border-[#1e3a5f]/35 hover:border-[#1e3a5f] shadow-2xs";

  const iconColorClass =
    variant === "outline" ? "text-[#1e3a5f] dark:text-amber-300" : "text-amber-300";

  const baseSizeClass = isCompact
    ? "h-[34px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-60 whitespace-nowrap shrink-0"
    : "h-[38px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-60 whitespace-nowrap shrink-0";

  return (
    <div ref={containerRef} className="relative inline-flex items-center no-print print:hidden shrink-0">
      <button
        ref={buttonRef}
        type="button"
        disabled={generatingPdf}
        onClick={() => setOpen((o) => !o)}
        title="প্রিন্ট ডিজাইন PDF ডাউনলোড ও শেয়ার করুন"
        className={`${baseSizeClass} ${variantClass} ${className}`.trim()}
      >
        {generatingPdf ? (
          <Loader2 className={`w-3.5 h-3.5 animate-spin ${iconColorClass} shrink-0`} />
        ) : (
          <Share2 className={`w-3.5 h-3.5 ${iconColorClass} shrink-0`} />
        )}
        <span className="leading-none">{generatingPdf ? "PDF তৈরি হচ্ছে..." : label}</span>
        {!generatingPdf && (
          <ChevronDown
            className={`w-3.5 h-3.5 opacity-75 shrink-0 transition-transform duration-150 ${
              open ? "rotate-180" : ""
            }`}
          />
        )}
      </button>

      {open &&
        mounted &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: menuPos.top, left: menuPos.left }}
            className="no-print print:hidden fixed w-64 bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-2xl z-[9999] overflow-hidden text-xs animate-in fade-in zoom-in-95 duration-150"
          >
          {/* Sleek Royal Navy Header */}
          <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white">
            <div className="font-black text-[11.5px] flex items-center gap-1.5">
              <FileDown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>PDF ডাউনলোড ও শেয়ার</span>
            </div>
            <p className="text-[10px] text-sky-100/90 mt-0.5 m-0 truncate">
              হুবহু প্রিন্ট ডিজাইনে PDF তৈরি ও শেয়ার করুন
            </p>
          </div>

          <div className="p-1.5 space-y-0.5">
            {/* Primary: Download & Share PDF File */}
            <button
              type="button"
              onClick={() => handleDownloadAndSharePdf(true)}
              className="w-full px-3 py-2.5 rounded-xl bg-sky-50/80 hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-950/70 text-[#1e3a5f] dark:text-sky-200 font-black flex items-center gap-2.5 cursor-pointer text-left transition-colors border border-sky-200/80 dark:border-sky-800/60"
            >
              <span className="w-7 h-7 rounded-lg bg-[#1e3a5f] text-amber-300 flex items-center justify-center shrink-0 shadow-2xs">
                <Send className="w-3.5 h-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block leading-tight">PDF ডাউনলোড ও শেয়ার</span>
                <span className="block text-[9.5px] font-semibold text-slate-500 dark:text-slate-400">
                  প্রিন্ট ডিজাইন PDF ফাইল পাঠান
                </span>
              </span>
            </button>

            {/* Download PDF Directly */}
            <button
              type="button"
              onClick={() => handleDownloadAndSharePdf(false)}
              className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold flex items-center gap-2.5 cursor-pointer text-left transition-colors"
            >
              <span className="w-6 h-6 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <FileDown className="w-3.5 h-3.5" />
              </span>
              <span>শুধু PDF ডাউনলোড করুন</span>
            </button>

            {/* WhatsApp Share with PDF */}
            <button
              type="button"
              onClick={handleWhatsAppWithPdf}
              className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold flex items-center gap-2.5 cursor-pointer text-left transition-colors"
            >
              <span className="w-6 h-6 rounded-lg bg-sky-100 dark:bg-sky-950/60 text-[#1e3a5f] dark:text-sky-300 flex items-center justify-center shrink-0">
                <MessageCircle className="w-3.5 h-3.5" />
              </span>
              <span>WhatsApp + PDF ডাউনলোড</span>
            </button>

            <div className="border-t border-slate-100 dark:border-slate-800 my-1" />

            {/* Copy Summary & Link */}
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={handleCopyText}
                className="px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors border border-slate-200/70 dark:border-slate-800"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[#1e3a5f]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-amber-600" />
                )}
                <span>টেক্সট কপি</span>
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors border border-slate-200/70 dark:border-slate-800"
              >
                <Link2 className="w-3.5 h-3.5 text-[#1e3a5f] dark:text-sky-300" />
                <span>লিংক কপি</span>
              </button>
            </div>

            {/* Direct Print */}
            <button
              type="button"
              onClick={handlePrintNow}
              className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold flex items-center gap-2.5 cursor-pointer text-left transition-colors"
            >
              <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#1e3a5f] dark:text-amber-300 flex items-center justify-center shrink-0">
                <Printer className="w-3.5 h-3.5" />
              </span>
              <span>সরাসরি প্রিন্ট করুন</span>
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
