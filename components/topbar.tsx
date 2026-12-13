"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  Menu,
  Moon,
  Sun,
  Maximize,
  Minimize,
  LogOut,
  User as UserIcon,
  ShoppingCart,
  ChevronDown,
  Calendar,
  Truck,
  BookOpenCheck,
} from "lucide-react";
import { getInitialTheme, applyTheme } from "@/lib/theme";
import { NotificationDropdown } from "@/components/notification-dropdown";
import { BRAND } from "@/lib/brand";

interface TopbarProps {
  onToggleSidebar: () => void;
}

export function Topbar({ onToggleSidebar }: TopbarProps) {
  const [isDark, setIsDark] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [userDropdown, setUserDropdown] = useState(false);
  const [userName, setUserName] = useState("Admin");
  const [userRole, setUserRole] = useState("admin");
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  const [currentDateTime, setCurrentDateTime] = useState("");

  useEffect(() => {
    setIsDark(getInitialTheme());

    const handleThemeChange = (e: Event) => {
      const custom = e as CustomEvent<{ isDark: boolean }>;
      if (custom.detail !== undefined) {
        setIsDark(custom.detail.isDark);
      }
    };
    window.addEventListener("theme-change", handleThemeChange);

    const loadUserData = () => {
      try {
        const storedUser = localStorage.getItem("user");
        if (storedUser) {
          const parsed = JSON.parse(storedUser);
          if (parsed.name) setUserName(parsed.name);
          if (parsed.role) setUserRole(parsed.role);
          setUserAvatar(parsed.img_url || null);
        }
      } catch {}
    };

    loadUserData();

    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    fetch("/api/users/profile", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => res.json())
      .then((data) => {
        if (data?.status === "success" && data.data) {
          if (data.data.name) setUserName(data.data.name);
          if (data.data.role) setUserRole(data.data.role);
          setUserAvatar(data.data.img_url || null);
          try {
            const cur = JSON.parse(localStorage.getItem("user") || "{}");
            localStorage.setItem("user", JSON.stringify({ ...cur, ...data.data }));
          } catch {}
        }
      })
      .catch(() => {});

    window.addEventListener("user-updated", loadUserData);
    window.addEventListener("storage", loadUserData);

    const updateClock = () => {
      const now = new Date();
      const banglaDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
      const toBanglaNum = (num: number | string) =>
        String(num)
          .split("")
          .map((d) => banglaDigits[Number(d)] ?? d)
          .join("");

      const months = [
        "জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন",
        "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর",
      ];

      const day = toBanglaNum(String(now.getDate()).padStart(2, "0"));
      const month = months[now.getMonth()];
      const year = toBanglaNum(now.getFullYear());

      let hours = now.getHours();
      const minutes = toBanglaNum(String(now.getMinutes()).padStart(2, "0"));
      const ampm = hours >= 12 ? "PM" : "AM";
      hours = hours % 12 || 12;
      const hourStr = toBanglaNum(String(hours).padStart(2, "0"));

      setCurrentDateTime(`${day} ${month}, ${year} • ${hourStr}:${minutes} ${ampm}`);
    };

    updateClock();
    const interval = setInterval(updateClock, 10000);

    return () => {
      window.removeEventListener("theme-change", handleThemeChange);
      window.removeEventListener("user-updated", loadUserData);
      window.removeEventListener("storage", loadUserData);
      clearInterval(interval);
    };
  }, []);

  function toggleDarkMode() {
    const next = !isDark;
    setIsDark(next);
    applyTheme(next);
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      setIsFullscreen(false);
    }
  }

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      localStorage.removeItem("role");
      window.location.replace("/login");
    } catch {
      window.location.replace("/login");
    }
  }

  const pathname = usePathname();
  const isSalesPortal =
    pathname === "/sales-portal" ||
    pathname?.startsWith("/sales-portal/") ||
    pathname === "/pos" ||
    pathname?.startsWith("/pos/");

  return (
    <header className="sticky top-0 z-30 h-[60px] bg-white/95 dark:bg-[#0d1424]/95 backdrop-blur-md border-b border-[#d6d0c4] dark:border-[#263449] px-4 sm:px-6 flex items-center justify-between transition-colors">
      {/* Left: Sidebar Toggle & Brand / Sales Portal Heading */}
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleSidebar}
          aria-label="Toggle Sidebar"
          className="w-[38px] h-[38px] rounded-xl border border-[#1e3a5f] dark:border-amber-500/70 hover:border-[#d97706] bg-white dark:bg-slate-900 text-[#1e3a5f] dark:text-amber-400 hover:bg-amber-50/70 dark:hover:bg-slate-800 flex items-center justify-center transition-all cursor-pointer shadow-xs hover:scale-105 shrink-0"
        >
          <Menu className="w-5 h-5 stroke-[2]" />
        </button>

        {isSalesPortal ? (
          <div className="hidden sm:block">
            <h1 className="text-xs sm:text-sm font-black text-[#1e3a5f] dark:text-white uppercase tracking-tight leading-tight">
              {BRAND.NAME_EN} — বিক্রয় পোর্টাল
            </h1>
            <p className="text-[10px] sm:text-[11px] text-amber-700 dark:text-amber-400 font-semibold leading-none">
              {BRAND.NAME_BN} • ফিড, ডিম, বাচ্চা ও ঔষধের সমন্বিত বিক্রয়
            </p>
          </div>
        ) : (
          <div className="hidden md:flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[11px] font-bold text-amber-800 dark:text-amber-300">
              {BRAND.DEALER_BN}
            </span>
          </div>
        )}
      </div>

      {/* Right: Quick Launch, Date, Notifications, Fullscreen, Theme, User */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-[#faf7f2] dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 text-xs font-semibold shadow-2xs">
          <Calendar className="w-3.5 h-3.5 text-[#d97706] dark:text-amber-400" />
          <span>{currentDateTime || "১২ ডিসেম্বর, ২০২৬"}</span>
        </div>

        {/* Quick Daily Collection Shortcut */}
        {pathname !== "/daily-collection" && (
          <Link
            href="/daily-collection"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition-all"
          >
            <BookOpenCheck className="w-3.5 h-3.5" />
            <span>ডেইলি কালেকশন</span>
          </Link>
        )}

        {/* Quick Vehicle Dispatch Shortcut */}
        {pathname !== "/vehicles" && (
          <Link
            href="/vehicles"
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white text-xs font-bold shadow-xs transition-all"
          >
            <Truck className="w-3.5 h-3.5 text-amber-300" />
            <span>গাড়ি হিসাব</span>
          </Link>
        )}

        {/* Quick Launch Sales Portal Button */}
        {!isSalesPortal && (
          <Link
            href="/sales-portal"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white text-xs font-bold shadow-xs hover:shadow-sm transition-all"
          >
            <ShoppingCart className="w-3.5 h-3.5 text-amber-300" />
            <span>বিক্রয় পোর্টাল</span>
          </Link>
        )}

        <NotificationDropdown />

        <button
          onClick={toggleFullscreen}
          aria-label="Toggle Fullscreen"
          className="w-[38px] h-[38px] rounded-xl border-[1.5px] border-[#d6d0c4] dark:border-[#263449] bg-[#faf7f2] dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-[#1e3a5f] flex items-center justify-center transition-colors cursor-pointer hidden sm:flex"
        >
          {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
        </button>

        <button
          onClick={toggleDarkMode}
          aria-label="Toggle Dark Mode"
          className="w-[38px] h-[38px] rounded-xl border-[1.5px] border-[#d6d0c4] dark:border-[#263449] bg-[#faf7f2] dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-[#d97706] flex items-center justify-center transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* User Dropdown */}
        <div className="relative">
          <button
            onClick={() => setUserDropdown(!userDropdown)}
            className="flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-xl border-[1.5px] border-[#d6d0c4] dark:border-[#263449] bg-[#faf7f2] dark:bg-slate-800/80 hover:border-[#1e3a5f] transition-all cursor-pointer"
          >
            <div className="w-7 h-7 rounded-lg overflow-hidden bg-gradient-to-br from-[#1e3a5f] to-[#d97706] text-white flex items-center justify-center font-bold text-xs shadow-2xs shrink-0">
              {userAvatar && userAvatar.trim() !== "" ? (
                <Image
                  src={userAvatar}
                  alt={userName}
                  width={28}
                  height={28}
                  unoptimized
                  onError={() => setUserAvatar(null)}
                  className="w-full h-full object-cover"
                />
              ) : (
                userName.charAt(0).toUpperCase()
              )}
            </div>
            <div className="hidden md:block text-left text-xs">
              <p className="font-bold text-slate-800 dark:text-white leading-none truncate max-w-[120px]">
                {userName}
              </p>
              <p className="text-[10px] text-slate-400 capitalize mt-0.5">{userRole}</p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {userDropdown && (
            <div
              onClick={() => setUserDropdown(false)}
              className="absolute right-0 mt-2 w-48 rounded-xl bg-white dark:bg-slate-900 border-[1.5px] border-[#d6d0c4] dark:border-[#263449] shadow-xl py-1.5 z-50 animate-in fade-in slide-in-from-top-1"
            >
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg overflow-hidden bg-gradient-to-br from-[#1e3a5f] to-[#d97706] text-white flex items-center justify-center font-bold text-xs shadow-2xs shrink-0">
                  {userAvatar && userAvatar.trim() !== "" ? (
                    <Image
                      src={userAvatar}
                      alt={userName}
                      width={32}
                      height={32}
                      unoptimized
                      onError={() => setUserAvatar(null)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    userName.charAt(0).toUpperCase()
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-800 dark:text-white truncate">{userName}</p>
                  <p className="text-[11px] text-slate-400 capitalize">{userRole}</p>
                </div>
              </div>

              <Link
                href="/profile"
                className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-800 hover:text-[#1e3a5f] transition-colors"
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>আমার প্রোফাইল</span>
              </Link>

              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-left cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>লগ আউট</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
