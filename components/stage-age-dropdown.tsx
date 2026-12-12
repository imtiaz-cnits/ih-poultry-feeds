"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Clock, Loader2, RotateCcw, CheckCircle2, X, Scale } from "lucide-react";
import { useToast } from "@/components/ui";

interface StageAgeDropdownProps {
  domain: "POULTRY" | "FISH";
  onUpdated: () => void;
  triggerClassName?: string;
}

type WeightUnit = "g" | "kg";

function splitGramsToDisplay(grams: number): { val: string; unit: WeightUnit } {
  if (grams >= 1000) {
    return { val: String(parseFloat((grams / 1000).toFixed(2))), unit: "kg" };
  }
  return { val: String(Math.round(grams)), unit: "g" };
}

function toGrams(valStr: string, unit: WeightUnit): number {
  const num = parseFloat(valStr);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return unit === "kg" ? Math.round(num * 1000) : Math.round(num);
}

export function StageAgeDropdown({
  domain,
  onUpdated,
  triggerClassName = "h-[38px]",
}: StageAgeDropdownProps) {
  const { toast } = useToast();
  const isPoultry = domain === "POULTRY";
  const defaultW1 = isPoultry ? 45 : 20;
  const defaultW2 = isPoultry ? 850 : 500;
  const defaultW3 = isPoultry ? 1600 : 1500;

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Saved state
  const [stage1Max, setStage1Max] = useState<number>(44);
  const [stage2Max, setStage2Max] = useState<number>(119);
  const [savedW1, setSavedW1] = useState<number>(defaultW1);
  const [savedW2, setSavedW2] = useState<number>(defaultW2);
  const [savedW3, setSavedW3] = useState<number>(defaultW3);

  // Age drafts
  const [draft1, setDraft1] = useState<string>("44");
  const [draft2, setDraft2] = useState<string>("119");
  const [draft3Min, setDraft3Min] = useState<string>("120");

  // Weight drafts (value + unit g/kg for all 3 stages)
  const [w1Val, setW1Val] = useState<string>(String(defaultW1));
  const [w1Unit, setW1Unit] = useState<WeightUnit>("g");
  const [w2Val, setW2Val] = useState<string>(String(defaultW2));
  const [w2Unit, setW2Unit] = useState<WeightUnit>("g");
  const [w3Val, setW3Val] = useState<string>(String(parseFloat((defaultW3 / 1000).toFixed(2))));
  const [w3Unit, setW3Unit] = useState<WeightUnit>("kg");

  const [pos, setPos] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const stage1Label = isPoultry ? "বাচ্চা মুরগি" : "পোনা মাছ";
  const stage2Label = isPoultry ? "মাঝারি মুরগি" : "মাঝারি মাছ";
  const stage3Label = isPoultry ? "বড় মুরগি" : "বড় মাছ";

  const applyConfigToState = (cfg: {
    stage1MaxDays: number;
    stage2MaxDays: number;
    stage1WeightG?: number;
    stage2WeightG?: number;
    stage3WeightG?: number;
  }) => {
    const s1 = Number(cfg.stage1MaxDays ?? 44);
    const s2 = Number(cfg.stage2MaxDays ?? 119);
    const gw1 = Number(cfg.stage1WeightG ?? defaultW1);
    const gw2 = Number(cfg.stage2WeightG ?? defaultW2);
    const gw3 = Number(cfg.stage3WeightG ?? defaultW3);

    setStage1Max(s1);
    setStage2Max(s2);
    setSavedW1(gw1);
    setSavedW2(gw2);
    setSavedW3(gw3);

    setDraft1(String(s1));
    setDraft2(String(s2));
    setDraft3Min(String(s2 + 1));

    const d1 = splitGramsToDisplay(gw1);
    const d2 = splitGramsToDisplay(gw2);
    const d3 = splitGramsToDisplay(gw3);
    setW1Val(d1.val);
    setW1Unit(d1.unit);
    setW2Val(d2.val);
    setW2Unit(d2.unit);
    setW3Val(d3.val);
    setW3Unit(d3.unit);
  };

  const loadConfig = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/settings/stage-ages?type=${domain}`, { cache: "no-store" });
      const json = await res.json();
      if (json.status === "success" && json.data) {
        applyConfigToState(json.data);
      }
    } catch {
      // keep defaults
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, [domain]);

  const updatePosition = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const panelWidth = Math.min(340, window.innerWidth - 24);
    const panelHeight = 385;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < panelHeight && rect.top > panelHeight;

    let left = rect.left;
    if (left + panelWidth > window.innerWidth - 12) {
      left = Math.max(12, rect.right - panelWidth);
    }
    if (left < 12) left = 12;

    setPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left,
      openUp,
    });
  };

  const handleToggle = () => {
    if (!open) {
      applyConfigToState({
        stage1MaxDays: stage1Max,
        stage2MaxDays: stage2Max,
        stage1WeightG: savedW1,
        stage2WeightG: savedW2,
        stage3WeightG: savedW3,
      });
      updatePosition();
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onReposition = () => updatePosition();

    document.addEventListener("mousedown", onOutsideClick);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      document.removeEventListener("mousedown", onOutsideClick);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open]);

  const handleDraft1Change = (val: string) => {
    setDraft1(val);
    const n1 = parseInt(val, 10);
    const n2 = parseInt(draft2, 10);
    if (Number.isFinite(n1) && n1 >= 1 && (!Number.isFinite(n2) || n2 <= n1)) {
      const next2 = n1 + 1;
      setDraft2(String(next2));
      setDraft3Min(String(next2 + 1));
    }
  };

  const handleDraft2Change = (val: string) => {
    setDraft2(val);
    const n2 = parseInt(val, 10);
    if (Number.isFinite(n2) && n2 >= 2) {
      setDraft3Min(String(n2 + 1));
    }
  };

  const handleDraft3MinChange = (val: string) => {
    setDraft3Min(val);
    const n3 = parseInt(val, 10);
    if (Number.isFinite(n3) && n3 >= 3) {
      setDraft2(String(n3 - 1));
    }
  };

  const toggleUnit = (
    curVal: string,
    curUnit: WeightUnit,
    setVal: (v: string) => void,
    setUnit: (u: WeightUnit) => void
  ) => {
    const num = parseFloat(curVal);
    const nextUnit: WeightUnit = curUnit === "g" ? "kg" : "g";
    setUnit(nextUnit);
    if (Number.isFinite(num) && num > 0) {
      const converted =
        nextUnit === "kg"
          ? parseFloat((num / 1000).toFixed(3))
          : Math.round(num * 1000);
      setVal(String(converted));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const s1 = parseInt(draft1, 10);
    const s2 = parseInt(draft2, 10);
    const g1 = toGrams(w1Val, w1Unit);
    const g2 = toGrams(w2Val, w2Unit);
    const g3 = toGrams(w3Val, w3Unit);

    if (!Number.isFinite(s1) || s1 < 1) {
      toast.error(`${stage1Label}-এর সর্বোচ্চ বয়স কমপক্ষে ১ দিন হতে হবে`, "সতর্কতা");
      return;
    }
    if (!Number.isFinite(s2) || s2 <= s1) {
      toast.error(`${stage2Label}-এর সর্বোচ্চ বয়স অবশ্যই ${stage1Label}-এর চেয়ে বেশি হতে হবে`, "সতর্কতা");
      return;
    }
    if (g1 <= 0 || g2 <= 0 || g3 <= 0) {
      toast.error("তিনটি ধাপেরই সঠিক গড় ওজন প্রদান করুন", "সতর্কতা");
      return;
    }

    try {
      setSaving(true);
      const res = await fetch("/api/settings/stage-ages", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: domain,
          stage1MaxDays: s1,
          stage2MaxDays: s2,
          stage1WeightG: g1,
          stage2WeightG: g2,
          stage3WeightG: g3,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success" && json.data) {
        applyConfigToState(json.data);
        toast.success(json.message || "বয়স ও ওজনের ধাপ সফলভাবে আপডেট হয়েছে!", "সফল");
        setOpen(false);
        onUpdated();
      } else {
        toast.error(json.message || "সংরক্ষণ করা যায়নি", "ত্রুটি");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার এরর", "ত্রুটি");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    try {
      setSaving(true);
      const res = await fetch("/api/settings/stage-ages", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: domain, reset: true }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success" && json.data) {
        applyConfigToState(json.data);
        toast.success("বয়স ও ওজনের ধাপ ডিফল্ট মানে রিসেট হয়েছে", "সফল");
        setOpen(false);
        onUpdated();
      } else {
        toast.error(json.message || "রিসেট করা যায়নি", "ত্রুটি");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার এরর", "ত্রুটি");
    } finally {
      setSaving(false);
    }
  };

  const s1Num = Math.max(1, parseInt(draft1, 10) || 1);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        className={`inline-flex items-center justify-between gap-2 px-3 rounded-xl border border-[#cbd5e1] dark:border-[#334155] bg-slate-50 dark:bg-[#1e293b] hover:border-emerald-600 dark:hover:border-emerald-500 text-xs font-bold text-slate-700 dark:text-slate-200 transition-all cursor-pointer shadow-2xs whitespace-nowrap ${
          open ? "ring-2 ring-emerald-600/30 border-emerald-600" : ""
        } ${triggerClassName}`}
        title="৩ ধাপ অনুযায়ী বয়স ও ওজন নির্ধারণ করুন"
      >
        <span className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[#166534] dark:text-emerald-400 shrink-0" />
          <span>বয়স নির্ধারণ</span>
          <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-[#166534] dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/70 text-[10px] font-extrabold leading-none">
            {loading ? "..." : `${stage1Max}/${stage2Max} দিন`}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 shrink-0 ${
            open ? "rotate-180 text-[#166534]" : ""
          }`}
        />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              transform: pos.openUp ? "translateY(-100%)" : "none",
            }}
            className="w-[335px] max-w-[calc(100vw-24px)] rounded-2xl bg-white dark:bg-[#0f172a] border border-[#cbd5e1] dark:border-[#334155] shadow-2xl z-[9999] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Header */}
            <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] text-white flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-200" />
                <span className="text-xs font-bold">
                  বয়স ও ওজন নির্ধারণ ({isPoultry ? "মুরগি" : "মাছ"})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-5 h-5 rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-3 space-y-2 text-xs">
              {/* Stage 1 */}
              <div className="p-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-amber-700 dark:text-amber-400 text-[11.5px]">
                      ১ম ধাপ ({stage1Label})
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      ০ দিন থেকে সর্বোচ্চ
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[10px] font-bold text-slate-400">০ –</span>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      required
                      value={draft1}
                      onChange={(e) => handleDraft1Change(e.target.value)}
                      className="w-14 h-7 px-1.5 text-center font-black text-xs rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                    />
                    <span className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300 w-7">দিন</span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-200/50 dark:border-amber-800/40">
                  <span className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                    <Scale className="w-3 h-3 text-amber-600" />
                    গড় ওজন:
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      required
                      value={w1Val}
                      onChange={(e) => setW1Val(e.target.value)}
                      className="w-16 h-6.5 px-1.5 text-center font-bold text-[11px] rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                    />
                    <button
                      type="button"
                      onClick={() => toggleUnit(w1Val, w1Unit, setW1Val, setW1Unit)}
                      className="h-6.5 px-2 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700 text-[10px] font-extrabold cursor-pointer transition-colors min-w-[40px]"
                      title="গ্রাম / কেজি পরিবর্তন করুন"
                    >
                      {w1Unit === "kg" ? "কেজি" : "গ্রাম"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Stage 2 */}
              <div className="p-2 rounded-xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-800/60 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sky-700 dark:text-sky-400 text-[11.5px]">
                      ২য় ধাপ ({stage2Label})
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {s1Num + 1} দিন থেকে সর্বোচ্চ
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[10px] font-bold text-slate-400">{s1Num + 1} –</span>
                    <input
                      type="number"
                      min={s1Num + 1}
                      max={3650}
                      required
                      value={draft2}
                      onChange={(e) => handleDraft2Change(e.target.value)}
                      className="w-14 h-7 px-1.5 text-center font-black text-xs rounded-lg border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                    />
                    <span className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300 w-7">দিন</span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-sky-200/50 dark:border-sky-800/40">
                  <span className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                    <Scale className="w-3 h-3 text-sky-600" />
                    গড় ওজন:
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      required
                      value={w2Val}
                      onChange={(e) => setW2Val(e.target.value)}
                      className="w-16 h-6.5 px-1.5 text-center font-bold text-[11px] rounded-lg border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                    />
                    <button
                      type="button"
                      onClick={() => toggleUnit(w2Val, w2Unit, setW2Val, setW2Unit)}
                      className="h-6.5 px-2 rounded-lg bg-sky-100 hover:bg-sky-200 dark:bg-sky-900/50 text-sky-800 dark:text-sky-300 border border-sky-300/80 dark:border-sky-700 text-[10px] font-extrabold cursor-pointer transition-colors min-w-[40px]"
                      title="গ্রাম / কেজি পরিবর্তন করুন"
                    >
                      {w2Unit === "kg" ? "কেজি" : "গ্রাম"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Stage 3 */}
              <div className="p-2 rounded-xl bg-orange-50/70 dark:bg-orange-950/25 border border-orange-200/80 dark:border-orange-800/60 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-orange-600 dark:text-orange-400 text-[11.5px]">
                      ৩য় ধাপ ({stage3Label})
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      সর্বনিম্ন বয়স ও তার বেশি
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      min={s1Num + 2}
                      max={3651}
                      required
                      value={draft3Min}
                      onChange={(e) => handleDraft3MinChange(e.target.value)}
                      className="w-14 h-7 px-1.5 text-center font-black text-xs rounded-lg border border-orange-300 dark:border-orange-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                    />
                    <span className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300 w-7">+ দিন</span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-orange-200/50 dark:border-orange-800/40">
                  <span className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                    <Scale className="w-3 h-3 text-orange-600" />
                    গড় ওজন:
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      required
                      value={w3Val}
                      onChange={(e) => setW3Val(e.target.value)}
                      className="w-16 h-6.5 px-1.5 text-center font-bold text-[11px] rounded-lg border border-orange-300 dark:border-orange-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                    />
                    <button
                      type="button"
                      onClick={() => toggleUnit(w3Val, w3Unit, setW3Val, setW3Unit)}
                      className="h-6.5 px-2 rounded-lg bg-orange-100 hover:bg-orange-200 dark:bg-orange-900/50 text-orange-800 dark:text-orange-300 border border-orange-300/80 dark:border-orange-700 text-[10px] font-extrabold cursor-pointer transition-colors min-w-[40px]"
                      title="গ্রাম / কেজি পরিবর্তন করুন"
                    >
                      {w3Unit === "kg" ? "কেজি" : "গ্রাম"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleReset}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>ডিফল্ট</span>
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-8 px-3.5 rounded-lg bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-xs transition-all"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </>
  );
}
