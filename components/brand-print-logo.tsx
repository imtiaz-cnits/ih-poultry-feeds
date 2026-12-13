"use client";

import { BRAND } from "@/lib/brand";

interface BrandPrintLogoProps {
  /** Compact icon+text lockup matching the Sidebar header */
  size?: "sm" | "md" | "lg";
  /** Show only the crisp sidebar emblem square when the full letterhead title is already right beside/below it */
  iconOnly?: boolean;
  className?: string;
}

/**
 * Unified Sidebar Brand Logo for all print headers, Cash Memos, Challans,
 * Statements, Reports, and Daily Collection Khata.
 */
export function BrandPrintLogo({
  size = "md",
  iconOnly = false,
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
      ? "text-lg"
      : "text-sm";

  const bnText =
    size === "sm"
      ? "text-[10px]"
      : size === "lg"
      ? "text-xs"
      : "text-[11px]";

  if (iconOnly) {
    return (
      <div
        className={`inline-flex items-center justify-center bg-[#132642] ring-2 ring-amber-500/70 overflow-hidden shadow-xs shrink-0 ${iconBox} ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={BRAND.FAVICON}
          alt={BRAND.NAME_EN}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#132642] text-white border border-amber-500/60 shadow-xs ${className}`}
      style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
    >
      <div
        className={`${iconBox} bg-white/10 ring-1 ring-amber-400/60 flex items-center justify-center shrink-0 overflow-hidden`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={BRAND.FAVICON}
          alt={BRAND.NAME_EN}
          className="w-full h-full object-cover rounded-md"
        />
      </div>
      <div className="text-left leading-tight">
        <div className={`${enText} font-black tracking-wider text-white leading-none`}>
          {BRAND.NAME_EN}
        </div>
        <div className={`${bnText} font-bold text-amber-300 mt-0.5 leading-none`}>
          {BRAND.NAME_BN}
        </div>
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
