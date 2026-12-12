"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BRAND } from "@/lib/brand";

export function Footer() {
  const pathname = usePathname();
  const [year, setYear] = useState<number>(2026);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  // Strict Rule: Sales Portal screen fills 100vh without bottom copyright footer; all other pages show footer.
  if (
    pathname === "/sales-portal" ||
    pathname?.startsWith("/sales-portal/") ||
    pathname === "/pos" ||
    pathname?.startsWith("/pos/")
  ) {
    return null;
  }

  return (
    <footer className="mt-auto py-3 text-center text-xs text-slate-600 dark:text-slate-400 border-t border-[#d6d0c4] dark:border-[#263449] bg-white/85 dark:bg-[#0d1424]/85 backdrop-blur-sm shrink-0 print:hidden">
      &copy; {year} {BRAND.COPYRIGHT_OWNER} | Software By:{" "}
      <a
        href="https://www.codenextit.com"
        target="_blank"
        rel="noreferrer"
        className="text-[#1e3a5f] hover:text-[#d97706] dark:text-amber-400 font-bold hover:underline transition-colors"
      >
        {BRAND.SOFTWARE_BY}
      </a>
    </footer>
  );
}
