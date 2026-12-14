"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { isDevUser } from "@/lib/roles";
import { BRAND } from "@/lib/brand";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  Truck,
  Users,
  Receipt,
  Wallet,
  FileSpreadsheet,
  Settings,
  ChevronRight,
  ChevronLeft,
  X,
  User,
  Egg,
  Scale,
  Activity,
  History,
  ArrowRightLeft,
  BookOpenCheck,
  ShoppingBag,
  Wheat,
} from "lucide-react";
import { useState, useEffect, useRef, useMemo } from "react";

interface NavSubItem {
  label: string;
  href: string;
  icon: any;
}

interface NavItem {
  id: string;
  label: string;
  href?: string;
  icon: any;
  children?: NavSubItem[];
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: "dashboard",
    label: "ড্যাশবোর্ড",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    id: "sales-portal",
    label: "বিক্রয় পোর্টাল",
    href: "/sales-portal",
    icon: ShoppingCart,
  },
  {
    id: "daily_collection",
    label: "ডেইলি কালেকশন",
    href: "/daily-collection",
    icon: BookOpenCheck,
  },
  {
    id: "feed_egg_exchange",
    label: "বিনিময়",
    href: "/feed-egg-exchange",
    icon: ArrowRightLeft,
  },
  {
    id: "stock_feed",
    label: "ফিডের স্টক",
    href: "/feed",
    icon: Boxes,
  },
  {
    id: "stock_corn",
    label: "ভুট্টার স্টক",
    href: "/corn",
    icon: Wheat,
  },
  {
    id: "poultry",
    label: "বাচ্চা ও মুরগি",
    href: "/chicken",
    icon: Package,
  },
  {
    id: "stock_eggs",
    label: "ডিমের স্টক",
    href: "/stock/eggs",
    icon: Egg,
  },
  {
    id: "products",
    label: "পণ্য ও স্টক তালিকা",
    href: "/products",
    icon: Package,
  },
  {
    id: "medications",
    label: "ঔষধ ও ভ্যাকসিন",
    href: "/medications",
    icon: Activity,
  },
  {
    id: "vehicles",
    label: "গাড়ি ও পরিবহন",
    href: "/vehicles",
    icon: Truck,
  },
  {
    id: "purchases",
    label: "ক্রয়",
    href: "/purchases",
    icon: ShoppingBag,
  },
  {
    id: "customers",
    label: "কাস্টমার",
    href: "/customers",
    icon: Users,
  },
  {
    id: "suppliers",
    label: "সরবরাহকারী",
    href: "/suppliers",
    icon: Users,
  },
  {
    id: "memo",
    label: "ক্যাশ মেমো",
    href: "/invoices",
    icon: Receipt,
  },
  {
    id: "expenses",
    label: "খরচসমূহ",
    href: "/expenses",
    icon: Wallet,
  },
  {
    id: "reports",
    label: "রিপোর্ট",
    icon: FileSpreadsheet,
    children: [
      { label: "আয় ও ব্যয়", href: "/reports/income-expense", icon: Wallet },
      { label: "বিক্রয় রিপোর্ট", href: "/reports/sales", icon: FileSpreadsheet },
      { label: "দৈনিক লেজার", href: "/reports/daily-ledger", icon: Scale },
    ],
  },
  {
    id: "settings",
    label: "সেটিংস",
    icon: Settings,
    children: [
      { label: "ইউজার ও রোল", href: "/users", icon: Users },
      { label: "প্রোফাইল", href: "/profile", icon: User },
      { label: "ইউজার লগ", href: "/user-logs", icon: History },
    ],
  },
];

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function Sidebar({
  isOpen,
  onClose,
  isCollapsed = false,
}: SidebarProps) {
  const pathname = usePathname();

  const [userRole, setUserRole] = useState<string>("admin");
  const [userEmail, setUserEmail] = useState<string>("");
  const [userPermissions, setUserPermissions] = useState<Record<string, boolean> | null>(null);

  useEffect(() => {
    const loadUser = () => {
      try {
        const stored = localStorage.getItem("user");
        if (stored) {
          const u = JSON.parse(stored);
          if (u.role) setUserRole(u.role);
          if (u.email) setUserEmail(u.email);
          if (u.permissions) setUserPermissions(u.permissions);
        }
      } catch {}
    };
    loadUser();
    window.addEventListener("user-updated", loadUser);
    window.addEventListener("storage", loadUser);
    return () => {
      window.removeEventListener("user-updated", loadUser);
      window.removeEventListener("storage", loadUser);
    };
  }, []);

  const activeParentId = useMemo(() => {
    for (const item of NAV_ITEMS) {
      if (item.children) {
        if (
          item.children.some(
            (c) => pathname === c.href || pathname.startsWith(c.href + "/")
          )
        ) {
          return item.id;
        }
      }
    }
    return null;
  }, [pathname]);

  const [drilledParent, setDrilledParent] = useState<string | null>(null);

  useEffect(() => {
    if (activeParentId) {
      setDrilledParent(activeParentId);
    } else {
      setDrilledParent(null);
    }
  }, [pathname, activeParentId]);

  const [hoveredFlyoutId, setHoveredFlyoutId] = useState<string | null>(null);
  const [pinnedFlyoutId, setPinnedFlyoutId] = useState<string | null>(null);
  const [flyoutTop, setFlyoutTop] = useState<number>(0);
  const hoverTimerRef = useRef<NodeJS.Timeout | null>(null);
  const triggerRefs = useRef<{ [key: string]: HTMLElement | null }>({});

  const hasAccess = (item: NavItem) => {
    if (userRole === "admin" || userRole === "super_admin") return true;
    if (!userPermissions) return true;
    const permKeyMap: Record<string, string> = {
      dashboard: "dashboard",
      "sales-portal": "sales-portal",
      daily_collection: "daily_collection",
      pos: "sales-portal",
      poultry: "poultry",
      vehicles: "vehicles",
      stock_eggs: "stock_eggs",
      stock_feed: "stock_feed",
      stock_corn: "stock_corn",
      feed_egg_exchange: "feed_egg_exchange",
      memo: "memo",
      suppliers: "suppliers",
      purchases: "purchases",
      products: "products",
      customers: "customers",
      medications: "medications",
      expenses: "expenses",
      reports: "reports",
      settings: "settings",
    };
    const key = permKeyMap[item.id] || item.id;
    if (userPermissions[key] === false) return false;
    return true;
  };

  const hasSubAccess = (childHref: string) => {
    const isDev = isDevUser(userEmail) || userEmail === "dev@ihpoultryfeeds.com";
    if (childHref === "/users" || childHref === "/user-logs") {
      return isDev || userRole === "super_admin";
    }
    if (userRole === "admin" || userRole === "super_admin") return true;
    if (!userPermissions) return true;
    const hrefMap: Record<string, string> = {
      "/stock/eggs": "stock_eggs",
      "/feed": "stock_feed",
      "/corn": "stock_corn",
      "/products": "products",
      "/stock/chicken": "poultry",
      "/reports/income-expense": "reports_income_expense",
      "/reports/sales": "reports_sales",
      "/reports/daily-ledger": "reports_ledger",
      "/users": "settings_users",
      "/profile": "settings_profile",
      "/user-logs": "settings_logs",
    };
    const key = hrefMap[childHref];
    if (key && userPermissions[key] === false) return false;
    return true;
  };

  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-flyout-container]")) {
        setPinnedFlyoutId(null);
        setHoveredFlyoutId(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPinnedFlyoutId(null);
        setHoveredFlyoutId(null);
      }
    };

    document.addEventListener("click", handleGlobalClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("click", handleGlobalClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleTriggerHover = (id: string) => {
    if (!isCollapsed) return;
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);

    const el = triggerRefs.current[id];
    if (el) {
      const rect = el.getBoundingClientRect();
      const parentItem = NAV_ITEMS.find((n) => n.id === id);
      const isSingle = !parentItem?.children || parentItem.children.length === 0;
      const childCount = parentItem?.children ? parentItem.children.length : 0;
      const flyoutHeight = isSingle ? 48 : childCount * 36 + 60;
      let top = rect.top;

      if (top + flyoutHeight > window.innerHeight - 15) {
        top = Math.max(10, window.innerHeight - flyoutHeight - 15);
      }
      setFlyoutTop(top);
    }
    setHoveredFlyoutId(id);
  };

  const handleTriggerLeave = (id: string) => {
    if (!isCollapsed) return;
    hoverTimerRef.current = setTimeout(() => {
      setHoveredFlyoutId((cur) => (cur === id ? null : cur));
    }, 160);
  };

  const handleFlyoutEnter = () => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
  };

  const handleFlyoutLeave = (id: string) => {
    hoverTimerRef.current = setTimeout(() => {
      setHoveredFlyoutId((cur) => (cur === id ? null : cur));
    }, 160);
  };

  const handleTriggerClick = (id: string) => {
    if (isCollapsed) {
      setPinnedFlyoutId((cur) => (cur === id ? null : id));
      handleTriggerHover(id);
    } else {
      setDrilledParent(id);
    }
  };

  const isActive = (path?: string) => path && (pathname === path || pathname.startsWith(path + "/"));

  const activeFlyoutMenuId = pinnedFlyoutId || hoveredFlyoutId;
  const activeFlyoutItem = NAV_ITEMS.find((n) => n.id === activeFlyoutMenuId);

  const scrollableItems = useMemo(() => {
    return NAV_ITEMS.filter((item) => item.id !== "settings" && hasAccess(item));
  }, [userRole, userPermissions]);

  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          data-sidebar-backdrop="true"
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-40 lg:hidden"
        />
      )}

      {/* Main Sidebar Container — Royal Grain Navy with Golden Harvest Accent */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 bg-gradient-to-b from-[#0f1f38] via-[#1b365d] to-[#132642] text-white flex flex-col transition-all duration-300 ease-in-out border-r border-amber-500/20 shadow-2xl select-none overflow-x-hidden ${
          isCollapsed
            ? "w-[70px] -translate-x-full invisible pointer-events-none lg:visible lg:pointer-events-auto lg:translate-x-0"
            : "w-[198px] " +
              (isOpen
                ? "translate-x-0 visible pointer-events-auto"
                : "-translate-x-full invisible pointer-events-none lg:visible lg:pointer-events-auto lg:translate-x-0")
        }`}
      >
        {/* Brand Header */}
        <div className="h-[60px] px-3 flex items-center justify-between gap-1.5 border-b border-amber-400/20 shrink-0 overflow-hidden bg-[#0c1a2e]/50">
          <Link
            href="/dashboard"
            className={`flex items-center gap-2 min-w-0 flex-1 overflow-hidden ${
              isCollapsed ? "justify-center w-full" : ""
            }`}
          >
            <div className="w-8 h-8 rounded-lg bg-white/10 ring-1 ring-amber-400/40 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
              <img
                src={BRAND.FAVICON}
                alt={BRAND.NAME_EN}
                className="w-full h-full object-cover rounded-md"
              />
            </div>
            {!isCollapsed && (
              <div className="min-w-0 pr-1">
                <h1 className="text-[11px] font-black tracking-wider text-white leading-none truncate">
                  {BRAND.NAME_EN}
                </h1>
                <p className="text-[9.5px] text-amber-300/95 tracking-tight mt-1 font-semibold truncate">
                  {BRAND.NAME_BN}
                </p>
              </div>
            )}
          </Link>
          {!isCollapsed && isOpen && (
            <button
              onClick={onClose}
              className="lg:hidden w-7 h-7 rounded-lg bg-red-600 hover:bg-red-700 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors shadow-xs"
              title="মেনু বন্ধ করুন"
            >
              <X className="w-4 h-4 text-white stroke-[2.5]" />
            </button>
          )}
        </div>

        {/* EXPANDED VIEW */}
        {!isCollapsed && (
          <div className="relative flex-1 overflow-hidden w-full">
            <div
              className={`absolute inset-0 w-full h-full overflow-y-auto px-2 py-2 space-y-1 text-[13px] transition-transform duration-300 ease-in-out sidebar-scrollbar ${
                drilledParent !== null
                  ? "-translate-x-full pointer-events-none"
                  : "translate-x-0 pointer-events-auto"
              }`}
            >
              {scrollableItems.map((item) => {
                const Icon = item.icon;
                const isSingleActive = isActive(item.href);
                const isParentActive = activeParentId === item.id;

                if (item.children && item.children.length > 0) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleTriggerClick(item.id)}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-[15px] font-semibold transition-all duration-200 cursor-pointer group text-start ${
                        isParentActive
                          ? "bg-amber-500/20 text-white font-bold border-l-[3px] border-amber-400 shadow-xs"
                          : "text-slate-200 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon className="w-4 h-4 shrink-0 text-amber-300/90 group-hover:scale-110 transition-transform" />
                        <span className="truncate">{item.label}</span>
                      </div>
                      <span className="shrink-0 w-4.5 h-4.5 rounded-md bg-white/10 flex items-center justify-center text-amber-200 group-hover:text-white group-hover:bg-white/20 transition-all">
                        <ChevronRight className="w-3 h-3" />
                      </span>
                    </button>
                  );
                }

                return (
                  <Link
                    key={item.id}
                    href={item.href || "#"}
                    onClick={() => {
                      if (isOpen) onClose();
                    }}
                    className={`flex items-center justify-between px-2.5 py-2 rounded-xl text-[15px] font-semibold transition-all ${
                      isSingleActive
                        ? "bg-gradient-to-r from-amber-500 to-amber-400 text-[#0f1f38] shadow-md font-bold"
                        : "text-slate-200 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isSingleActive ? "text-[#0f1f38]" : "text-amber-300/90"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                  </Link>
                );
              })}
            </div>

            {/* Submenu Drilldown Panels */}
            {NAV_ITEMS.filter((item) => item.children).map((parent) => (
              <div
                key={parent.id}
                className={`absolute inset-0 w-full h-full overflow-y-auto px-2 py-2.5 space-y-1 text-xs transition-transform duration-300 ease-in-out sidebar-scrollbar ${
                  drilledParent === parent.id
                    ? "translate-x-0 pointer-events-auto"
                    : "translate-x-full pointer-events-none"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setDrilledParent(null)}
                  className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-amber-200 bg-white/10 hover:bg-white/20 border border-amber-400/20 font-bold text-[15px] transition-all shadow-xs mb-2 cursor-pointer group"
                >
                  <ChevronLeft className="w-4 h-4 text-amber-300 group-hover:text-white transition-transform group-hover:-translate-x-0.5" />
                  <span className="truncate">{parent.label}</span>
                </button>

                <div className="space-y-1 pt-0.5">
                  {parent.children
                    ?.filter((child) => hasSubAccess(child.href))
                    .map((child) => {
                      const ChildIcon = child.icon;
                      const isChildActive = isActive(child.href);
                      return (
                        <Link
                          key={child.href}
                          href={child.href}
                          onClick={() => {
                            if (isOpen) onClose();
                          }}
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-[15px] transition-all ${
                            isChildActive
                              ? "bg-gradient-to-r from-amber-500 to-amber-400 text-[#0f1f38] font-bold shadow-md"
                              : "text-slate-200 hover:text-white hover:bg-white/10"
                          }`}
                        >
                          <ChildIcon className="w-3.5 h-3.5 shrink-0 opacity-85" />
                          <span className="truncate">{child.label}</span>
                        </Link>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* COLLAPSED VIEW */}
        {isCollapsed && (
          <div
            className="flex-1 overflow-y-auto px-2 py-3 space-y-2 scrollbar-none"
            data-flyout-container
          >
            {scrollableItems.map((item) => {
              const Icon = item.icon;
              const hasSubmenu = Boolean(item.children && item.children.length > 0);
              const isParentActive = activeParentId === item.id;
              const isSingleActive = isActive(item.href);
              const isFlyoutOpen = activeFlyoutMenuId === item.id;

              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    triggerRefs.current[item.id] = el;
                  }}
                  onMouseEnter={() => handleTriggerHover(item.id)}
                  onMouseLeave={() => handleTriggerLeave(item.id)}
                  className="relative flex justify-center"
                >
                  {hasSubmenu ? (
                    <button
                      type="button"
                      onClick={() => handleTriggerClick(item.id)}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                        isFlyoutOpen || isParentActive
                          ? "bg-amber-400 text-[#0f1f38] shadow-md font-bold"
                          : "text-slate-200 hover:bg-white/15 hover:text-amber-300"
                      }`}
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                    </button>
                  ) : (
                    <Link
                      href={item.href || "#"}
                      onClick={() => {
                        if (isOpen) onClose();
                      }}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                        isSingleActive
                          ? "bg-amber-400 text-[#0f1f38] shadow-md font-bold"
                          : "text-slate-200 hover:bg-white/15 hover:text-amber-300"
                      }`}
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* SIDEBAR FOOTER: Settings */}
        <div
          data-flyout-container
          className="p-2 border-t border-amber-400/20 shrink-0"
        >
          <div
            ref={(el) => {
              triggerRefs.current["settings"] = el;
            }}
            onMouseEnter={() => handleTriggerHover("settings")}
            onMouseLeave={() => handleTriggerLeave("settings")}
            className="relative"
          >
            <button
              type="button"
              onClick={() => handleTriggerClick("settings")}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl font-semibold transition-all text-xs cursor-pointer ${
                activeParentId === "settings" ||
                pathname === "/users" ||
                pathname === "/profile" ||
                pathname === "/user-logs"
                  ? "bg-amber-500/20 text-white font-bold border-l-[3px] border-amber-400 shadow-xs"
                  : "text-slate-200 hover:bg-white/10 hover:text-white"
              } ${isCollapsed ? "justify-center w-10 h-10 mx-auto px-0" : "w-full text-start"}`}
            >
              <Settings className={`shrink-0 text-amber-300 ${isCollapsed ? "w-5 h-5" : "w-4 h-4"}`} />
              {!isCollapsed && <span className="truncate">সেটিংস</span>}
              {!isCollapsed && (
                <span className="ml-auto w-5 h-5 rounded-md bg-white/10 flex items-center justify-center text-amber-200">
                  <ChevronRight className="w-3 h-3" />
                </span>
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* FLOATING FLYOUT (For Collapsed) */}
      {isCollapsed && activeFlyoutItem && (
        <div
          data-flyout-container
          style={{ top: flyoutTop }}
          onMouseEnter={handleFlyoutEnter}
          onMouseLeave={() => handleFlyoutLeave(activeFlyoutItem.id)}
          className={`fixed left-[72px] z-[99999] p-2 rounded-2xl bg-gradient-to-b from-[#0f1f38] via-[#1b365d] to-[#132642] border border-amber-400/35 shadow-2xl shadow-black/60 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150 ${
            activeFlyoutItem.children && activeFlyoutItem.children.length > 0
              ? "w-56"
              : "min-w-[150px] w-auto max-w-[210px]"
          }`}
        >
          <div className="absolute -left-3 top-0 bottom-0 w-3.5 pointer-events-auto" />
          <div className="absolute -left-1.5 top-3.5 w-3 h-3 bg-[#0f1f38] border-l border-b border-amber-400/35 rotate-45 pointer-events-none" />

          {activeFlyoutItem.children && activeFlyoutItem.children.length > 0 ? (
            <>
              <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-amber-400/25 mb-1.5">
                <span className="text-[10px] font-bold tracking-wider text-amber-300 uppercase flex items-center gap-1.5 truncate">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shadow-[0_0_6px_#f59e0b] shrink-0" />
                  {activeFlyoutItem.label}
                </span>
                <span className="text-[9px] font-semibold text-amber-200/80 bg-amber-500/20 px-1.5 py-0.5 rounded border border-amber-400/30 shrink-0">
                  Menu
                </span>
              </div>

              <ul className="space-y-0.5">
                {activeFlyoutItem.children
                  .filter((child) => hasSubAccess(child.href))
                  .map((child) => {
                    const ChildIcon = child.icon;
                    const isChildActive = isActive(child.href);
                    return (
                      <li key={child.href}>
                        <Link
                          href={child.href}
                          onClick={() => {
                            setPinnedFlyoutId(null);
                            setHoveredFlyoutId(null);
                            if (isOpen) onClose();
                          }}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                            isChildActive
                              ? "bg-amber-400 text-[#0f1f38] font-bold"
                              : "text-slate-200 hover:text-white hover:bg-white/10"
                          }`}
                        >
                          <ChildIcon className="w-3.5 h-3.5 shrink-0 opacity-85" />
                          <span className="truncate">{child.label}</span>
                        </Link>
                      </li>
                    );
                  })}
              </ul>
            </>
          ) : (
            <Link
              href={activeFlyoutItem.href || "#"}
              onClick={() => {
                setPinnedFlyoutId(null);
                setHoveredFlyoutId(null);
                if (isOpen) onClose();
              }}
              className={`flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                isActive(activeFlyoutItem.href)
                  ? "bg-amber-400 text-[#0f1f38] shadow-md font-bold"
                  : "text-slate-100 hover:text-white hover:bg-white/15"
              }`}
            >
              <activeFlyoutItem.icon className="w-4 h-4 shrink-0 text-amber-300" />
              <span className="whitespace-nowrap">{activeFlyoutItem.label}</span>
            </Link>
          )}
        </div>
      )}
    </>
  );
}
