"use client";

import { BRAND } from "@/lib/brand";

interface BrandPrintLogoProps {
  /** Compact icon+text lockup matching the Sidebar header */
  size?: "sm" | "md" | "lg";
  /** Show only the crisp logo mark when the full title is already rendered beside it */
  iconOnly?: boolean;
  /** Adapt text colors when previewed on dark-mode cards on screen */
  adaptiveDark?: boolean;
  className?: string;
}

/**
 * Clean Boxless Brand Logo for all print headers, Cash Memos, Challans,
 * Statements, Reports, and Daily Collection Khata.
 */
export function BrandPrintLogo({
  size = "md",
  iconOnly = false,
  adaptiveDark = false,
  className = "",
}: BrandPrintLogoProps) {
  const iconBox =
    size === "sm"
      ? "w-8 h-8 rounded-lg"
      : size === "lg"
      ? "w-12 h-12 rounded-xl"
      : "w-10 h-10 rounded-xl";

  const enText =
    size === "sm"
      ? "text-xs"
      : size === "lg"
      ? "text-xl sm:text-2xl"
      : "text-base";

  const bnText =
    size === "sm"
      ? "text-[11px]"
      : size === "lg"
      ? "text-base sm:text-lg"
      : "text-[13px]";

  if (iconOnly) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={BRAND.FAVICON}
        alt={BRAND.NAME_EN}
        className={`${iconBox} object-contain shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      className={`inline-flex flex-col items-center justify-center text-center leading-tight bg-transparent ${className}`}
      style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
    >
      <div
        className={`${enText} font-black tracking-wide leading-none whitespace-nowrap ${
          adaptiveDark ? "text-[#1e3a5f] dark:text-white print:text-[#1e3a5f]" : "text-[#1e3a5f]"
        }`}
      >
        {BRAND.NAME_EN}
      </div>
      <div
        className={`${bnText} font-bold mt-1 leading-none whitespace-nowrap ${
          adaptiveDark ? "text-amber-700 dark:text-amber-300 print:text-amber-700" : "text-amber-700"
        }`}
      >
        {BRAND.NAME_BN}
      </div>
    </div>
  );
}

/**
 * Centered subtle Sidebar Logo watermark for printable registers (e.g. Daily Collection Khata).
 */
export function BrandWatermark({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden z-0 ${className}`}
    >
      <div className="flex flex-col items-center justify-center opacity-[0.07] dark:opacity-[0.06] print:opacity-[0.08]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={BRAND.FAVICON}
          alt=""
          className="w-44 h-44 sm:w-56 sm:h-56 object-contain rounded-3xl"
        />
        <span className="mt-2 text-lg sm:text-2xl font-black tracking-widest text-[#1e3a5f] dark:text-slate-300">
          {BRAND.NAME_EN}
        </span>
      </div>
    </div>
  );
}
