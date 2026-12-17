"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar as CalendarIcon, ChevronDown, X } from "lucide-react";

export interface DateRangeValue {
  startDate: string; // YYYY-MM-DD or ""
  endDate: string; // YYYY-MM-DD or ""
}

export interface CustomDateRangePickerProps {
  startDate: string;
  endDate: string;
  onChange: (startDate: string, endDate: string) => void;
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
  presets?: Array<{ label: string; startDate: string; endDate: string }>;
  allowClear?: boolean;
  disabled?: boolean;
}

const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const UPPER_MONTHS = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
];

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseIso(str: string): Date | null {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatPillDate(iso: string): string {
  const dt = parseIso(iso);
  if (!dt) return "তারিখ বাছুন";
  return `${SHORT_MONTHS[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;
}

function formatTriggerRange(start: string, end: string, placeholder: string): string {
  const s = parseIso(start);
  const e = parseIso(end);
  if (!s && !e) return placeholder;
  if (s && !e) return `${SHORT_MONTHS[s.getMonth()]} ${s.getDate()}, ${s.getFullYear()}`;
  if (!s && e) return `${SHORT_MONTHS[e.getMonth()]} ${e.getDate()}, ${e.getFullYear()}`;
  if (s && e) {
    if (s.getFullYear() === e.getFullYear()) {
      return `${SHORT_MONTHS[s.getMonth()]} ${s.getDate()} – ${SHORT_MONTHS[e.getMonth()]} ${e.getDate()}, ${e.getFullYear()}`;
    }
    return `${SHORT_MONTHS[s.getMonth()]} ${s.getDate()}, ${s.getFullYear()} – ${SHORT_MONTHS[e.getMonth()]} ${e.getDate()}, ${e.getFullYear()}`;
  }
  return placeholder;
}

function buildDefaultPresets(): Array<{ label: string; startDate: string; endDate: string }> {
  const now = new Date();
  const today = toIsoDate(now);
  const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const last7 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const last30 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
  const monthStart = toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1));
  const firstSevenEnd = toIsoDate(new Date(now.getFullYear(), now.getMonth(), 7));

  return [
    { label: "আজ", startDate: today, endDate: today },
    { label: "গতকাল", startDate: toIsoDate(y), endDate: toIsoDate(y) },
    { label: "গত ৭ দিন", startDate: toIsoDate(last7), endDate: today },
    { label: "১–৭ তারিখ", startDate: monthStart, endDate: firstSevenEnd },
    { label: "এই মাস", startDate: monthStart, endDate: today },
    { label: "গত ৩০ দিন", startDate: toIsoDate(last30), endDate: today },
  ];
}

export function CustomDateRangePicker({
  startDate,
  endDate,
  onChange,
  placeholder = "তারিখের রেঞ্জ নির্বাচন করুন",
  className = "",
  triggerClassName = "",
  presets,
  allowClear = true,
  disabled = false,
}: CustomDateRangePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);
  const [hoverIso, setHoverIso] = useState<string | null>(null);
  const [pickingStage, setPickingStage] = useState<"start" | "end">("start");

  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 320 });

  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const effectivePresets = useMemo(() => presets || buildDefaultPresets(), [presets]);

  // Generate 7 scrollable months centered around current/selected month (3 past, current, 3 future)
  const monthsList = useMemo(() => {
    const anchor = parseIso(draftEnd || draftStart || todayIso) || new Date();
    const list: Array<{ year: number; month: number }> = [];
    for (let offset = -3; offset <= 3; offset++) {
      const d = new Date(anchor.getFullYear(), anchor.getMonth() + offset, 1);
      list.push({ year: d.getFullYear(), month: d.getMonth() });
    }
    return list;
  }, [isOpen]);

  useEffect(() => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
  }, [startDate, endDate]);

  const computeCoords = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popWidth = Math.min(340, window.innerWidth - 16);
    const popHeight = 450;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= popHeight || spaceBelow >= rect.top
        ? Math.min(window.innerHeight - popHeight - 8, rect.bottom + 6)
        : Math.max(8, rect.top - popHeight - 6);
    let left = rect.left;
    if (left + popWidth > window.innerWidth - 8) {
      left = Math.max(8, rect.right - popWidth);
    }
    setCoords({ top: Math.max(8, top), left: Math.max(8, left), width: popWidth });
  };

  useEffect(() => {
    if (!isOpen) return;
    computeCoords();
    // Scroll calendar smoothly to current/anchor month (index 3)
    const timer = setTimeout(() => {
      const container = scrollContainerRef.current;
      if (container) {
        const anchorEl = container.querySelector('[data-anchor-month="true"]') as HTMLElement | null;
        if (anchorEl) {
          container.scrollTop = Math.max(0, anchorEl.offsetTop - 8);
        }
      }
    }, 30);

    const onOutside = (e: MouseEvent) => {
      if (
        triggerRef.current?.contains(e.target as Node) ||
        popoverRef.current?.contains(e.target as Node)
      ) {
        return;
      }
      setIsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    const onResize = () => computeCoords();

    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [isOpen]);

  const activePresetLabel = useMemo(() => {
    if (!startDate && !endDate) return "";
    const found = effectivePresets.find((p) => p.startDate === startDate && p.endDate === endDate);
    return found ? found.label : "কাস্টম রেঞ্জ";
  }, [startDate, endDate, effectivePresets]);

  const handleDayClick = (iso: string) => {
    if (pickingStage === "start" || !draftStart) {
      setDraftStart(iso);
      setDraftEnd("");
      setPickingStage("end");
    } else {
      if (iso < draftStart) {
        setDraftEnd(draftStart);
        setDraftStart(iso);
      } else {
        setDraftEnd(iso);
      }
      setPickingStage("start");
    }
  };

  const handleApply = () => {
    const finalStart = draftStart;
    const finalEnd = draftEnd || draftStart;
    onChange(finalStart, finalEnd);
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraftStart("");
    setDraftEnd("");
    onChange("", "");
    setIsOpen(false);
  };

  const previewStart =
    draftStart && !draftEnd && hoverIso && hoverIso < draftStart ? hoverIso : draftStart;
  const previewEnd =
    draftStart && !draftEnd && hoverIso
      ? hoverIso >= draftStart
        ? hoverIso
        : draftStart
      : draftEnd;

  return (
    <div ref={triggerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setDraftStart(startDate);
          setDraftEnd(endDate);
          setPickingStage("start");
          setIsOpen((o) => !o);
        }}
        className={`w-full min-h-[38px] px-3 rounded-xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1e293b] hover:border-[#1e3a5f] text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2 cursor-pointer transition-all shadow-2xs disabled:opacity-50 ${
          isOpen ? "border-[#1e3a5f] ring-2 ring-[#1e3a5f]/20" : ""
        } ${triggerClassName}`}
      >
        <span className="flex items-center gap-1.5 min-w-0 truncate">
          <CalendarIcon className="w-3.5 h-3.5 text-[#1e3a5f] dark:text-amber-400 shrink-0" />
          {activePresetLabel && (
            <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-slate-800 border border-sky-200 dark:border-slate-700 text-[10px] font-extrabold text-[#1e3a5f] dark:text-amber-300 shrink-0">
              {activePresetLabel}
            </span>
          )}
          <span className={`truncate ${!startDate && !endDate ? "text-slate-400 font-medium" : ""}`}>
            {formatTriggerRange(startDate, endDate, placeholder)}
          </span>
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {allowClear && (startDate || endDate) && (
            <span
              role="button"
              tabIndex={-1}
              onClick={handleClear}
              title="তারিখ ক্লিয়ার করুন"
              className="w-4 h-4 rounded-full hover:bg-rose-100 text-slate-400 hover:text-rose-600 flex items-center justify-center"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isOpen ? "rotate-180 text-[#1e3a5f]" : ""}`} />
        </span>
      </button>

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: coords.width,
            }}
            className="z-[9999] bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Top Start / End Pill Boxes (Matching Reference Image 2 in Royal Navy Brand Theme!) */}
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-[#faf7f2] dark:bg-slate-900/90 space-y-2">
              <div className="grid grid-cols-11 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPickingStage("start")}
                  className={`col-span-5 text-left px-2.5 py-1.5 rounded-xl border-2 bg-white dark:bg-slate-800 transition-all cursor-pointer ${
                    pickingStage === "start"
                      ? "border-[#1e3a5f] shadow-xs"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <span className="block text-[9.5px] font-bold text-[#1e3a5f] dark:text-amber-300 leading-none">
                    Start date
                  </span>
                  <span className="block text-xs font-black text-slate-900 dark:text-white mt-0.5 truncate">
                    {formatPillDate(draftStart)}
                  </span>
                </button>
                <div className="col-span-1 text-center text-slate-400 font-black">–</div>
                <button
                  type="button"
                  onClick={() => setPickingStage("end")}
                  className={`col-span-5 text-left px-2.5 py-1.5 rounded-xl border-2 bg-white dark:bg-slate-800 transition-all cursor-pointer ${
                    pickingStage === "end"
                      ? "border-[#1e3a5f] shadow-xs"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <span className="block text-[9.5px] font-bold text-slate-500 dark:text-slate-400 leading-none">
                    End date
                  </span>
                  <span className="block text-xs font-black text-slate-900 dark:text-white mt-0.5 truncate">
                    {formatPillDate(draftEnd || draftStart)}
                  </span>
                </button>
              </div>

              {/* Quick Presets Row */}
              <div className="flex flex-wrap gap-1">
                {effectivePresets.map((p) => {
                  const active = draftStart === p.startDate && draftEnd === p.endDate;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setDraftStart(p.startDate);
                        setDraftEnd(p.endDate);
                        setPickingStage("start");
                      }}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                        active
                          ? "bg-[#1e3a5f] text-white"
                          : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#1e3a5f]"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sticky Weekday Header */}
            <div className="grid grid-cols-7 px-3 py-1.5 text-center text-[10.5px] font-extrabold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-[#0f172a]">
              {WEEKDAYS.map((w, idx) => (
                <span key={idx}>{w}</span>
              ))}
            </div>

            {/* Scrollable Multi-Month Calendar Body */}
            <div
              ref={scrollContainerRef}
              onMouseLeave={() => setHoverIso(null)}
              className="max-h-[250px] overflow-y-auto px-3 py-2 space-y-4 custom-scrollbar"
            >
              {monthsList.map((mObj, idx) => {
                const firstDayOfWeek = new Date(mObj.year, mObj.month, 1).getDay();
                const daysInMonth = new Date(mObj.year, mObj.month + 1, 0).getDate();
                const cells: Array<number | null> = [
                  ...Array.from({ length: firstDayOfWeek }, () => null),
                  ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
                ];

                return (
                  <div
                    key={`${mObj.year}-${mObj.month}`}
                    data-anchor-month={idx === 3 ? "true" : undefined}
                  >
                    <div className="text-[11px] font-black tracking-wider text-slate-600 dark:text-slate-300 mb-1.5 px-1">
                      {UPPER_MONTHS[mObj.month]} {mObj.year}
                    </div>
                    <div className="grid grid-cols-7 gap-y-1 text-center">
                      {cells.map((day, cIdx) => {
                        if (!day) return <span key={`e-${cIdx}`} className="h-8" />;
                        const iso = `${mObj.year}-${String(mObj.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                        const isStart = Boolean(previewStart && iso === previewStart);
                        const isEnd = Boolean(previewEnd && iso === previewEnd);
                        const inRange = Boolean(
                          previewStart && previewEnd && iso > previewStart && iso < previewEnd
                        );
                        const isToday = iso === todayIso;

                        return (
                          <div
                            key={iso}
                            className={`h-8 flex items-center justify-center ${
                              inRange
                                ? "bg-sky-100 dark:bg-sky-900/40"
                                : isStart && previewEnd && previewStart !== previewEnd
                                ? "bg-gradient-to-r from-transparent via-sky-100/80 to-sky-100 dark:via-sky-900/40 dark:to-sky-900/40"
                                : isEnd && previewStart && previewStart !== previewEnd
                                ? "bg-gradient-to-l from-transparent via-sky-100/80 to-sky-100 dark:via-sky-900/40 dark:to-sky-900/40"
                                : ""
                            }`}
                          >
                            <button
                              type="button"
                              onMouseEnter={() => {
                                if (pickingStage === "end") setHoverIso(iso);
                              }}
                              onClick={() => handleDayClick(iso)}
                              className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center cursor-pointer transition-all ${
                                isStart || isEnd
                                  ? "bg-[#1e3a5f] text-white shadow-sm ring-2 ring-amber-400/50"
                                  : isToday
                                  ? "border-2 border-[#1e3a5f] text-[#1e3a5f] dark:border-amber-400 dark:text-amber-300 font-black"
                                  : inRange
                                  ? "text-[#1e3a5f] dark:text-sky-200 font-extrabold hover:bg-sky-200/70"
                                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                              }`}
                            >
                              {day}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer Actions (Cancel / Apply) */}
            <div className="px-3 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-[#faf7f2] dark:bg-slate-900 flex items-center justify-between gap-2">
              {allowClear && (draftStart || draftEnd) ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraftStart("");
                    setDraftEnd("");
                    onChange("", "");
                    setIsOpen(false);
                  }}
                  className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  রিসেট
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="h-8 px-3.5 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApply}
                  className="h-8 px-4 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white text-xs font-bold cursor-pointer shadow-xs"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
