"use client";

import { useEffect, useState, useMemo } from "react";
import {
  Activity,
  Plus,
  Search,
  Calendar,
  X,
  Loader2,
  Clock,
  Egg,
  Fish,
  Sun,
  Moon,
  Sunrise,
  Sunset,
  CheckCircle2,
  Trash2,
  HeartPulse,
  Edit2,
  Syringe,
  AlertCircle,
} from "lucide-react";
import { formatBdDate } from "@/lib/utils";
import {
  CustomDatePicker,
  CustomSelect,
  useToast,
  Pagination,
  DeleteConfirmModal,
  PageSkeleton,
} from "@/components/ui";

interface MedicationItem {
  id: number;
  medicine_name: string;
  target_type: "POULTRY" | "FISH";
  target_name: string;
  disease: string;
  dosage: string;
  frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  time_of_day: "MORNING" | "NOON" | "AFTERNOON" | "NIGHT";
  status: string;
  last_applied_date: string;
  next_due_date: string;
  applied_dates?: string[];
  note: string;
}

interface MedicationApplication {
  id: number;
  schedule_id: number;
  medicine_name: string;
  target_type: "POULTRY" | "FISH";
  target_name: string;
  disease: string;
  dosage: string;
  frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  time_of_day: "MORNING" | "NOON" | "AFTERNOON" | "NIGHT";
  applied_date: string;
  applied_at: string;
  next_due_date: string;
  note: string;
}

function getLocalTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseYmd(ymd?: string): Date | null {
  if (!ymd) return null;
  const parts = ymd.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function isScheduleDueToday(item: MedicationItem, todayStr: string, appliedToday: boolean): boolean {
  if (appliedToday) return true;
  if (!item.next_due_date) {
    return item.frequency === "DAILY";
  }
  if (item.next_due_date === todayStr) return true;

  const dueDate = parseYmd(item.next_due_date);
  const todayDate = parseYmd(todayStr);
  if (!dueDate || !todayDate) return false;

  // Future scheduled start date -> not due today
  if (dueDate.getTime() > todayDate.getTime()) return false;

  const diffDays = Math.round(
    (todayDate.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  switch (item.frequency) {
    case "DAILY":
      return diffDays >= 0;
    case "WEEKLY":
      return diffDays >= 0 && diffDays % 7 === 0;
    case "MONTHLY":
      return todayDate.getDate() === dueDate.getDate();
    case "YEARLY":
      return (
        todayDate.getMonth() === dueDate.getMonth() &&
        todayDate.getDate() === dueDate.getDate()
      );
    default:
      return false;
  }
}

export default function MedicationsPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<MedicationItem[]>([]);
  const [applications, setApplications] = useState<MedicationApplication[]>([]);
  const [activeTab, setActiveTab] = useState<"ALL" | "POULTRY" | "FISH" | "TODAY">("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, activeTab]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MedicationItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<{
    id: number;
    medicine_name: string;
    isApplication?: boolean;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Apply Medication Modal State
  const [applyingItem, setApplyingItem] = useState<MedicationItem | null>(null);
  const [applyNote, setApplyNote] = useState("");
  const [applyingSubmitting, setApplyingSubmitting] = useState(false);

  const todayStr = getLocalTodayStr();

  const [formData, setFormData] = useState({
    medicine_name: "",
    target_type: "POULTRY" as "POULTRY" | "FISH",
    target_name: "",
    disease: "নিয়মিত রোগ প্রতিরোধ ও ভিটামিন",
    dosage: "১ মিলি প্রতি ২ লিটার পানিতে",
    frequency: "DAILY",
    time_of_day: "MORNING",
    last_applied_date: "",
    next_due_date: todayStr,
    note: "",
  });

  // Dynamic Shed List strictly from DB (no fish ponds in IH Poultry Feeds)
  const [flocksList, setFlocksList] = useState<any[]>([]);
  const pondsList: any[] = [];

  const handleOpenEdit = (item: MedicationItem) => {
    setEditingItem(item);
    setFormData({
      medicine_name: item.medicine_name,
      target_type: item.target_type,
      target_name: item.target_name,
      disease: item.disease,
      dosage: item.dosage,
      frequency: item.frequency,
      time_of_day: item.time_of_day,
      last_applied_date: item.last_applied_date || "",
      next_due_date: item.next_due_date || todayStr,
      note: item.note || "",
    });
    setIsModalOpen(true);
  };

  const handleOpenApplyModal = (item: MedicationItem) => {
    setApplyingItem(item);
    setApplyNote(item.note || "");
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [medRes, flocksRes] = await Promise.all([
        fetch("/api/medications").catch(() => null),
        fetch("/api/egg/flocks").catch(() => null),
      ]);

      if (medRes && medRes.ok) {
        const json = await medRes.json();
        if (json.status === "success") {
          if (Array.isArray(json.data)) setItems(json.data);
          if (Array.isArray(json.applications)) setApplications(json.applications);
        }
      }

      if (flocksRes && flocksRes.ok) {
        const flocksJson = await flocksRes.json();
        if (flocksJson.status === "success" && Array.isArray(flocksJson.data)) {
          setFlocksList(flocksJson.data);
        }
      }
    } catch (err: any) {
      console.error(err);
      toast.error("ওষুধের শিডিউল লোড করতে ব্যর্থ হয়েছে", "ত্রুটি");
    } finally {
      setLoading(false);
    }
  };

  // Strictly real project sheds from DB
  const shedOptions = useMemo(() => {
    const list: { value: string; label: string; subLabel?: string }[] = [];
    flocksList.forEach((f) => {
      const name = String(f.shed_name || f.flock_code || "").trim();
      if (name && !list.some((opt) => opt.value === name)) {
        list.push({
          value: name,
          label: name,
          subLabel: `${f.flock_code || ""}${f.breed ? ` • ${f.breed}` : ""} (${f.current_birds ?? f.current_birds_count ?? 0} টি)`,
        });
      }
    });
    return list;
  }, [flocksList]);

  // Strictly real project ponds from DB
  const pondOptions = useMemo(() => {
    const list: { value: string; label: string; subLabel?: string }[] = [];
    pondsList.forEach((p) => {
      const name = String(p.pond_name || p.name || p.pond_code || "").trim();
      if (name && !list.some((opt) => opt.value === name)) {
        list.push({
          value: name,
          label: name,
          subLabel: `${p.pond_code ? `কোড: ${p.pond_code}` : "পুকুর"}${p.location ? ` • ${p.location}` : ""}`,
        });
      }
    });
    return list;
  }, [pondsList]);

  // Strictly show only project sheds for POULTRY and only project ponds for FISH
  const targetLocationOptions = useMemo(() => {
    const base = formData.target_type === "FISH" ? [...pondOptions] : [...shedOptions];
    // Preserve existing target only when editing the same category of a legacy record
    if (
      editingItem &&
      editingItem.target_type === formData.target_type &&
      formData.target_name &&
      !base.some((o) => o.value === formData.target_name)
    ) {
      base.unshift({ value: formData.target_name, label: formData.target_name });
    }
    return base;
  }, [formData.target_type, formData.target_name, shedOptions, pondOptions, editingItem]);

  useEffect(() => {
    loadData();
  }, []);

  // Track which schedule IDs have been applied today
  const appliedTodayScheduleIds = useMemo(() => {
    const set = new Set<number>();
    applications.forEach((app) => {
      if (app.applied_date === todayStr) {
        set.add(Number(app.schedule_id));
      }
    });
    items.forEach((item) => {
      if (Array.isArray(item.applied_dates) && item.applied_dates.includes(todayStr)) {
        set.add(Number(item.id));
      }
    });
    return set;
  }, [applications, items, todayStr]);

  const isAppliedToday = (item: MedicationItem) => appliedTodayScheduleIds.has(Number(item.id));

  // Today's due schedules based on frequency & date
  const todaySchedules = useMemo(() => {
    return items.filter((item) => isScheduleDueToday(item, todayStr, isAppliedToday(item)));
  }, [items, todayStr, appliedTodayScheduleIds]);

  // Applied logs separated by Poultry & Fish
  const poultryApplications = useMemo(
    () => applications.filter((a) => a.target_type === "POULTRY"),
    [applications]
  );
  const fishApplications = useMemo(
    () => applications.filter((a) => a.target_type === "FISH"),
    [applications]
  );

  // Active list per tab
  const filteredRows = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const matchesSearch = (row: {
      medicine_name: string;
      target_name: string;
      disease?: string;
      dosage?: string;
    }) => {
      if (!term) return true;
      return (
        row.medicine_name.toLowerCase().includes(term) ||
        row.target_name.toLowerCase().includes(term) ||
        (row.disease || "").toLowerCase().includes(term) ||
        (row.dosage || "").toLowerCase().includes(term)
      );
    };

    if (activeTab === "ALL") {
      return items.filter(matchesSearch);
    }
    if (activeTab === "TODAY") {
      return todaySchedules.filter(matchesSearch);
    }
    if (activeTab === "POULTRY") {
      return poultryApplications.filter(matchesSearch);
    }
    return fishApplications.filter(matchesSearch);
  }, [activeTab, items, todaySchedules, poultryApplications, fishApplications, searchTerm]);

  const displayedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  // KPIs
  const totalCount = items.length;
  const dueTodayCount = todaySchedules.length;
  const poultryCount = poultryApplications.length;
  const fishCount = fishApplications.length;

  const isAppliedHistoryTab = activeTab === "POULTRY" || activeTab === "FISH";
  const showCategoryColumn = activeTab === "ALL" || activeTab === "TODAY";

  // Handle Form Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.medicine_name || !formData.target_name || !formData.dosage) {
      toast.error("ওষুধের নাম, শেড/পুকুর এবং সঠিক ডোজ উল্লেখ করুন", "ত্রুটি");
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch("/api/medications", {
        method: editingItem ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingItem ? { id: editingItem.id, ...formData } : formData),
      });

      const json = await res.json();
      if (json.status === "success") {
        toast.success(
          editingItem
            ? "ওষুধ ও ভ্যাকসিন শিডিউল সফলভাবে আপডেট করা হয়েছে!"
            : "নতুন ওষুধ / ভ্যাকসিন শিডিউল সংরক্ষিত হয়েছে!",
          "সফল"
        );
        setIsModalOpen(false);
        setEditingItem(null);
        setFormData({
          medicine_name: "",
          target_type: "POULTRY",
          target_name: shedOptions[0]?.value || "",
          disease: "নিয়মিত রোগ প্রতিরোধ ও ভিটামিন",
          dosage: "১ মিলি প্রতি ২ লিটার পানিতে",
          frequency: "DAILY",
          time_of_day: "MORNING",
          last_applied_date: "",
          next_due_date: todayStr,
          note: "",
        });
        loadData();
      } else {
        toast.error(json.message || "সংরক্ষণ ব্যর্থ হয়েছে", "ত্রুটি");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার ত্রুটি", "ত্রুটি");
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Confirm Apply Medication
  const handleConfirmApply = async () => {
    if (!applyingItem) return;
    try {
      setApplyingSubmitting(true);
      const res = await fetch("/api/medications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: applyingItem.id,
          applied_date: todayStr,
          note: applyNote.trim(),
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(
          `"${applyingItem.medicine_name}" সফলভাবে প্রয়োগ হয়েছে এবং ${
            applyingItem.target_type === "FISH" ? "মাছ / মৎস্য" : "মুরগি / পোল্ট্রি"
          } তালিকায় যুক্ত হয়েছে!`,
          "সফল"
        );
        setApplyingItem(null);
        setApplyNote("");
        loadData();
      } else {
        toast.error(json.message || "প্রয়োগ সংরক্ষণ করা যায়নি", "ত্রুটি");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার ত্রুটি", "ত্রুটি");
    } finally {
      setApplyingSubmitting(false);
    }
  };

  // Handle Delete Confirmation
  const confirmDeleteItem = async () => {
    if (!itemToDelete) return;
    try {
      setIsDeleting(true);
      const query = itemToDelete.isApplication
        ? `application_id=${itemToDelete.id}`
        : `id=${itemToDelete.id}`;
      const res = await fetch(`/api/medications?${query}`, { method: "DELETE" });
      const json = await res.json();
      if (json.status === "success") {
        toast.success(
          itemToDelete.isApplication
            ? "প্রয়োগ রেকর্ড মুছে ফেলা হয়েছে"
            : "শিডিউল মুছে ফেলা হয়েছে",
          "সফল"
        );
        setItemToDelete(null);
        loadData();
      } else {
        toast.error(json.message || "মুছতে ব্যর্থ হয়েছে", "ত্রুটি");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার এরর", "ত্রুটি");
    } finally {
      setIsDeleting(false);
    }
  };

  const getFrequencyLabel = (freq: string) => {
    switch (freq) {
      case "DAILY":
        return "প্রতিদিন (Daily)";
      case "WEEKLY":
        return "সাপ্তাহিক (Weekly)";
      case "MONTHLY":
        return "মাসিক (Monthly)";
      case "YEARLY":
        return "বাৎসরিক (Yearly)";
      default:
        return freq;
    }
  };

  const getCategoryBadge = (targetType: string) => {
    if (targetType === "FISH") {
      return (
        <span className="whitespace-nowrap inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
          <Fish className="w-3.5 h-3.5 text-sky-600" />
          <span>মাছ / মৎস্য</span>
        </span>
      );
    }
    return (
      <span className="whitespace-nowrap inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300 border border-orange-200 dark:border-orange-800">
        <Egg className="w-3.5 h-3.5 text-orange-600" />
        <span>মুরগি / পোল্ট্রি</span>
      </span>
    );
  };

  const getTimeOfDayBadge = (time: string) => {
    switch (time) {
      case "MORNING":
        return (
          <span className="whitespace-nowrap inline-flex items-center shrink-0 gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200">
            <Sunrise className="w-3.5 h-3.5 text-amber-600" />
            <span>সকাল (Morning)</span>
          </span>
        );
      case "NOON":
        return (
          <span className="whitespace-nowrap inline-flex items-center shrink-0 gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 border border-orange-200">
            <Sun className="w-3.5 h-3.5 text-orange-600" />
            <span>দুপুর (Noon)</span>
          </span>
        );
      case "AFTERNOON":
        return (
          <span className="whitespace-nowrap inline-flex items-center shrink-0 gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200">
            <Sunset className="w-3.5 h-3.5 text-sky-600" />
            <span>বিকাল (Afternoon)</span>
          </span>
        );
      case "NIGHT":
        return (
          <span className="whitespace-nowrap inline-flex items-center shrink-0 gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200">
            <Moon className="w-3.5 h-3.5 text-indigo-600" />
            <span>রাত (Night)</span>
          </span>
        );
      default:
        return <span>{time}</span>;
    }
  };

  if (loading && items.length === 0) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-4">
      {/* 1. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <HeartPulse className="w-6 h-6 text-[#166534]" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white m-0 leading-tight">
              ওষুধ ও ভ্যাকসিন প্রয়োগ রেজিস্টার
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              মাছ ও মুরগির ওষুধ, সঠিক ডোজ, প্রয়োগের সময়সূচি ও স্বাস্থ্য ব্যবস্থাপনা
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            setEditingItem(null);
            setFormData({
              medicine_name: "",
              target_type: "POULTRY",
              target_name: shedOptions[0]?.value || "",
              disease: "নিয়মিত রোগ প্রতিরোধ ও ভিটামিন",
              dosage: "১ মিলি প্রতি ২ লিটার পানিতে",
              frequency: "DAILY",
              time_of_day: "MORNING",
              last_applied_date: "",
              next_due_date: todayStr,
              note: "",
            });
            setIsModalOpen(true);
          }}
          className="h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>নতুন ওষুধ / ভ্যাকসিন শিডিউল</span>
        </button>
      </div>

      {/* 2. Four KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {/* Total Schedules */}
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>মোট শিডিউল</span>
            <Activity className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-xl font-black text-[#166534] dark:text-emerald-400 mt-1">
            {totalCount} টি
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">খামারের সক্রিয় স্বাস্থ্য কর্মসূচি</div>
        </div>

        {/* Due Today */}
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>আজকের প্রয়োগ কর্মসূচি</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1">
            {dueTodayCount} টি ওষুধ
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">আজকে শেড ও পুকুরে প্রয়োগ করতে হবে</div>
        </div>

        {/* Poultry Applied Medicines */}
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>মুরগির ওষুধ ও ভ্যাকসিন</span>
            <Egg className="w-4 h-4 text-orange-600" />
          </div>
          <div className="text-xl font-black text-orange-600 dark:text-orange-400 mt-1">
            {poultryCount} টি
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">প্রয়োগকৃত পোল্ট্রি ওষুধ ও ভ্যাকসিন</div>
        </div>

        {/* Fish Applied Medicines */}
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>মাছের ওষুধ ও শোধন</span>
            <Fish className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-xl font-black text-sky-700 dark:text-sky-400 mt-1">
            {fishCount} টি
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">প্রয়োগকৃত চুন, জিওলাইট ও মাছের ওষুধ</div>
        </div>
      </div>

      {/* 3. Filter Tabs & Search */}
      <div className="bg-white dark:bg-[#0f172a] p-3 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setActiveTab("ALL")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "ALL"
                ? "bg-[#166534] text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            }`}
          >
            সকল ওষুধ ({totalCount})
          </button>
          <button
            onClick={() => setActiveTab("TODAY")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "TODAY"
                ? "bg-amber-600 text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            }`}
          >
            আজকের প্রয়োগ ({dueTodayCount})
          </button>
          <button
            onClick={() => setActiveTab("POULTRY")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "POULTRY"
                ? "bg-[#166534] text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            }`}
          >
            মুরগি / পোল্ট্রি ({poultryCount})
          </button>
          <button
            onClick={() => setActiveTab("FISH")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "FISH"
                ? "bg-[#166534] text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            }`}
          >
            মাছ / মৎস্য ({fishCount})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <input
            type="text"
            placeholder="ওষুধ, শেড বা পুকুর দিয়ে খুঁজুন..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-[38px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 font-medium"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>
      </div>

      {/* 4. Desktop Medications Table */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
        {/* Desktop View: Full Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="table-header-brand bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] text-white font-bold whitespace-nowrap">
                <th className="text-center w-12 p-[10px]">ক্র: নং</th>
                <th className="p-[10px]">ওষুধ / ভ্যাকসিনের নাম ও লক্ষ্য</th>
                {showCategoryColumn && <th className="text-center p-[10px]">খাত / প্রজাতি</th>}
                <th className="p-[10px]">প্রয়োগের স্থান</th>
                <th className="p-[10px]">ডোজ</th>
                <th className="text-center p-[10px]">কতবার / শিডিউল</th>
                <th className="text-center p-[10px]">প্রয়োগের বেলা</th>
                <th className="text-center p-[10px]">
                  {isAppliedHistoryTab ? "প্রয়োগের তারিখ" : "পরবর্তী প্রয়োগের তারিখ"}
                </th>
                <th className="text-center w-24 p-[10px]">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td
                    colSpan={showCategoryColumn ? 9 : 8}
                    className="text-center text-slate-400 p-[10px]"
                  >
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                    <span>ওষুধ ও ভ্যাকসিন শিডিউল লোড হচ্ছে...</span>
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={showCategoryColumn ? 9 : 8}
                    className="text-center text-slate-400 font-bold p-[16px]"
                  >
                    {isAppliedHistoryTab
                      ? "এখনো কোনো ওষুধ প্রয়োগ করা হয়নি। আজকের প্রয়োগ ট্যাব থেকে প্রয়োগ করুন।"
                      : activeTab === "TODAY"
                      ? "আজকের তারিখ ও শিডিউল অনুযায়ী কোনো ওষুধ নেই।"
                      : "কোনো ওষুধ বা ভ্যাকসিন শিডিউল পাওয়া যায়নি।"}
                  </td>
                </tr>
              ) : (
                displayedRows.map((row: any, idx) => {
                  const appliedToday = !isAppliedHistoryTab && isAppliedToday(row);
                  const dateDisplay = isAppliedHistoryTab
                    ? row.applied_date
                    : row.next_due_date;
                  return (
                    <tr
                      key={`${activeTab}-${row.id}`}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="text-center font-bold text-slate-400 p-[10px]">
                        {(currentPage - 1) * pageSize + idx + 1}
                      </td>
                      <td className="p-[10px]">
                        <div className="font-bold text-slate-900 dark:text-slate-100 text-xs flex items-center gap-1.5">
                          <HeartPulse className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span>{row.medicine_name}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {row.disease}
                        </div>
                        {row.note && (
                          <div className="text-[10px] text-slate-400 italic mt-0.5">
                            নোট: {row.note}
                          </div>
                        )}
                      </td>
                      {showCategoryColumn && (
                        <td className="text-center p-[10px]">
                          {getCategoryBadge(row.target_type)}
                        </td>
                      )}
                      <td className="font-semibold p-[10px]">
                        <div className="flex items-center gap-1.5">
                          {row.target_type === "POULTRY" ? (
                            <Egg className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                          ) : (
                            <Fish className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                          )}
                          <span className="text-slate-800 dark:text-slate-200">{row.target_name}</span>
                        </div>
                      </td>
                      <td className="font-bold text-emerald-800 dark:text-emerald-400 p-[10px]">
                        {row.dosage}
                      </td>
                      <td className="text-center font-bold text-slate-700 dark:text-slate-300 p-[10px]">
                        {getFrequencyLabel(row.frequency)}
                      </td>
                      <td className="text-center p-[10px]">
                        <div className="flex flex-col items-center gap-1">
                          {getTimeOfDayBadge(row.time_of_day)}
                          {activeTab === "TODAY" && (
                            appliedToday ? (
                              <span className="whitespace-nowrap inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>প্রয়োগ হয়েছে</span>
                              </span>
                            ) : (
                              <span className="whitespace-nowrap inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                <AlertCircle className="w-3 h-3" />
                                <span>প্রয়োগ হয়নি</span>
                              </span>
                            )
                          )}
                          {isAppliedHistoryTab && (
                            <span className="whitespace-nowrap inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>প্রয়োগ হয়েছে</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="text-center font-bold text-slate-800 dark:text-slate-100 p-[10px]">
                        <div className="flex items-center justify-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>{formatBdDate(dateDisplay)}</span>
                        </div>
                        {!isAppliedHistoryTab && row.next_due_date === todayStr && (
                          <span className="inline-block px-1.5 py-0.2 rounded text-[9px] font-black bg-amber-500 text-white mt-0.5">
                            আজকের কাজ
                          </span>
                        )}
                      </td>
                      <td className="text-center p-[10px]">
                        <div className="flex items-center justify-center gap-1.5">
                          {activeTab === "ALL" && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(row)}
                              className="w-7 h-7 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center transition-colors cursor-pointer"
                              title="শিডিউল সম্পাদনা করুন"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {activeTab === "TODAY" && (
                            <button
                              type="button"
                              onClick={() => handleOpenApplyModal(row)}
                              className={`h-7 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer shadow-xs whitespace-nowrap ${
                                appliedToday
                                  ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700"
                                  : "bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white"
                              }`}
                              title="ওষুধ প্রয়োগ করুন"
                            >
                              <Syringe className="w-3 h-3" />
                              <span>প্রয়োগ</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setItemToDelete({
                                id: row.id,
                                medicine_name: row.medicine_name,
                                isApplication: isAppliedHistoryTab,
                              })
                            }
                            className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                            title={isAppliedHistoryTab ? "প্রয়োগ রেকর্ড মুছে ফেলুন" : "শিডিউল মুছে ফেলুন"}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile View: Compact Box Cards */}
        <div className="md:hidden space-y-2.5 p-3">
          {loading ? (
            <div className="p-8 text-center text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
              <span>ওষুধ ও ভ্যাকসিন শিডিউল লোড হচ্ছে...</span>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="p-8 text-center text-slate-400 font-bold">
              {isAppliedHistoryTab
                ? "এখনো কোনো ওষুধ প্রয়োগ করা হয়নি।"
                : activeTab === "TODAY"
                ? "আজকের তারিখ ও শিডিউল অনুযায়ী কোনো ওষুধ নেই।"
                : "কোনো ওষুধ বা ভ্যাকসিন শিডিউল পাওয়া যায়নি।"}
            </div>
          ) : (
            displayedRows.map((row: any) => {
              const appliedToday = !isAppliedHistoryTab && isAppliedToday(row);
              const dateDisplay = isAppliedHistoryTab ? row.applied_date : row.next_due_date;
              return (
                <div
                  key={`${activeTab}-m-${row.id}`}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2 shadow-2xs"
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2 border-b border-slate-200/60 dark:border-slate-700/60 pb-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-900 dark:text-slate-100 text-xs flex items-center gap-1.5">
                        <HeartPulse className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span className="truncate">{row.medicine_name}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {row.disease}
                      </div>
                      {showCategoryColumn && (
                        <div className="mt-1">{getCategoryBadge(row.target_type)}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {activeTab === "ALL" && (
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(row)}
                          className="w-7 h-7 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center transition-colors cursor-pointer"
                          title="শিডিউল সম্পাদনা করুন"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {activeTab === "TODAY" && (
                        <button
                          type="button"
                          onClick={() => handleOpenApplyModal(row)}
                          className={`h-7 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer shadow-xs ${
                            appliedToday
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-300"
                              : "bg-[#166534] text-white"
                          }`}
                        >
                          <Syringe className="w-3 h-3" />
                          <span>প্রয়োগ</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setItemToDelete({
                            id: row.id,
                            medicine_name: row.medicine_name,
                            isApplication: isAppliedHistoryTab,
                          })
                        }
                        className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                        title="মুছে ফেলুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Stats Grid */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70">
                      <span className="text-[10px] text-slate-400 block">প্রয়োগের স্থান</span>
                      <div className="flex items-center gap-1 mt-0.5 font-bold text-slate-800 dark:text-slate-200 text-xs truncate">
                        {row.target_type === "POULTRY" ? (
                          <Egg className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                        ) : (
                          <Fish className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        )}
                        <span className="truncate">{row.target_name}</span>
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/70">
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400 block font-bold">ডোজ</span>
                      <span className="font-black text-emerald-800 dark:text-emerald-300 text-xs truncate block mt-0.5">
                        {row.dosage}
                      </span>
                    </div>

                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70">
                      <span className="text-[10px] text-slate-400 block">শিডিউল ও বেলা</span>
                      <div className="flex flex-col gap-1 mt-0.5">
                        <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px] whitespace-nowrap">
                          {getFrequencyLabel(row.frequency)}
                        </span>
                        <div>{getTimeOfDayBadge(row.time_of_day)}</div>
                        {(activeTab === "TODAY" || isAppliedHistoryTab) && (
                          <div>
                            {isAppliedHistoryTab || appliedToday ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" />
                                প্রয়োগ হয়েছে
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                <AlertCircle className="w-3 h-3" />
                                প্রয়োগ হয়নি
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70">
                      <span className="text-[10px] text-slate-400 block">
                        {isAppliedHistoryTab ? "প্রয়োগের তারিখ" : "পরবর্তী প্রয়োগ"}
                      </span>
                      <div className="flex items-center gap-1 mt-0.5 font-bold text-slate-900 dark:text-slate-100 text-xs whitespace-nowrap">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span>{formatBdDate(dateDisplay)}</span>
                      </div>
                    </div>
                  </div>

                  {row.note && (
                    <div className="text-[10px] text-slate-400 italic px-1">
                      নোট: {row.note}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Pagination Controls */}
        <Pagination
          currentPage={currentPage}
          totalItems={filteredRows.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[20, 50, 100, 200, 500]}
        />
      </div>

      {/* 5. MODAL: ADD / EDIT MEDICATION SCHEDULE */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[92vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <HeartPulse className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold tracking-wide uppercase m-0 text-white">
                  {editingItem
                    ? "ওষুধ ও ভ্যাকসিন শিডিউল সম্পাদনা (Edit Schedule)"
                    : "নতুন ওষুধ / ভ্যাকসিন প্রয়োগ শিডিউল"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-5 space-y-3.5 flex-1 min-h-0 overflow-y-auto">
                {/* Medicine Name */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    ওষুধ বা ভ্যাকসিনের নাম <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="যেমন: রানিখেত ভ্যাকসিন, চুন ও জিওলাইট, ভিটামিন বি কমপ্লেক্স"
                    value={formData.medicine_name}
                    onChange={(e) => setFormData({ ...formData, medicine_name: e.target.value })}
                    className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                {/* Target Type and Dynamic Project Shed/Pond Name */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      খাত / প্রজাতি <span className="text-red-500">*</span>
                    </label>
                    <CustomSelect
                      options={[
                        { value: "POULTRY", label: "মুরগি / পোল্ট্রি (Poultry)" },
                        { value: "FISH", label: "মাছ / মৎস্য (Fisheries)" },
                      ]}
                      value={formData.target_type}
                      onChange={(val) => {
                        const nextType = String(val) as "POULTRY" | "FISH";
                        const defaultTarget =
                          nextType === "FISH"
                            ? pondOptions[0]?.value || ""
                            : shedOptions[0]?.value || "";
                        setFormData({
                          ...formData,
                          target_type: nextType,
                          target_name: defaultTarget,
                        });
                      }}
                      placeholder="খাত নির্বাচন করুন..."
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {formData.target_type === "FISH" ? "পুকুরের নাম" : "শেডের নাম"}{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <CustomSelect
                      options={targetLocationOptions}
                      value={formData.target_name}
                      onChange={(val) => setFormData({ ...formData, target_name: String(val) })}
                      placeholder={
                        formData.target_type === "FISH"
                          ? pondOptions.length === 0
                            ? "কোনো পুকুর পাওয়া যায়নি"
                            : "পুকুর নির্বাচন করুন..."
                          : shedOptions.length === 0
                          ? "কোনো শেড পাওয়া যায়নি"
                          : "শেড নির্বাচন করুন..."
                      }
                      searchThreshold={0}
                    />
                  </div>
                </div>

                {/* Dosage */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    ডোজ <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="যেমন: ১ মিলি প্রতি ২ লিটার পানিতে, ১ কেজি প্রতি শতাংশে, ১ ফোঁটা চোখে"
                    value={formData.dosage}
                    onChange={(e) => setFormData({ ...formData, dosage: e.target.value })}
                    className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-emerald-800 dark:text-emerald-400 font-black focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                {/* Frequency and Time of Day */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      কতবার / ফ্রিকোয়েন্সি <span className="text-red-500">*</span>
                    </label>
                    <CustomSelect
                      options={[
                        { value: "DAILY", label: "প্রতিদিন (Daily)" },
                        { value: "WEEKLY", label: "সাপ্তাহিক (Weekly)" },
                        { value: "MONTHLY", label: "মাসিক (Monthly)" },
                        { value: "YEARLY", label: "বাৎসরিক (Yearly)" },
                      ]}
                      value={formData.frequency}
                      onChange={(val) => setFormData({ ...formData, frequency: String(val) as any })}
                      placeholder="ফ্রিকোয়েন্সি..."
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      কোন বেলায় দিতে হবে <span className="text-red-500">*</span>
                    </label>
                    <CustomSelect
                      options={[
                        { value: "MORNING", label: "সকাল (Morning)" },
                        { value: "NOON", label: "দুপুর (Noon)" },
                        { value: "AFTERNOON", label: "বিকাল (Afternoon)" },
                        { value: "NIGHT", label: "রাত (Night)" },
                      ]}
                      value={formData.time_of_day}
                      onChange={(val) =>
                        setFormData({ ...formData, time_of_day: String(val) as any })
                      }
                      placeholder="প্রয়োগের বেলা..."
                    />
                  </div>
                </div>

                {/* Next Due Date and Disease */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      পরবর্তী প্রয়োগের তারিখ <span className="text-red-500">*</span>
                    </label>
                    <CustomDatePicker
                      value={formData.next_due_date}
                      onChange={(d) => setFormData({ ...formData, next_due_date: d })}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      রোগ বা প্রতিরোধ লক্ষ্য
                    </label>
                    <input
                      type="text"
                      placeholder="যেমন: রানিখেত দমন, গ্যাস শোধন"
                      value={formData.disease}
                      onChange={(e) => setFormData({ ...formData, disease: e.target.value })}
                      className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                {/* Note / Special Instructions */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    প্রয়োগের সতর্কতা ও নিয়মাবলি
                  </label>
                  <textarea
                    rows={2}
                    placeholder="যেমন: খালি পেটে দিতে হবে, ভ্যাকসিন তৈরির ২ ঘণ্টার মধ্যে পানি শেষ করতে হবে"
                    value={formData.note}
                    onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                    className="w-full p-2.5 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              {/* Sticky Flush Footer */}
              <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5 z-10">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submitting}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingItem ? "শিডিউল আপডেট করুন" : "শিডিউল সংরক্ষণ"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. MODAL: APPLY MEDICATION DETAILS & CONFIRM */}
      {applyingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[92vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Syringe className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold tracking-wide m-0 text-white">
                  ওষুধ / ভ্যাকসিন প্রয়োগ নিশ্চিতকরণ
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setApplyingItem(null)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 flex-1 min-h-0 overflow-y-auto text-xs">
              {/* Top Summary Card */}
              <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <HeartPulse className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>{applyingItem.medicine_name}</span>
                  </div>
                  {getCategoryBadge(applyingItem.target_type)}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  <strong>লক্ষ্য / রোগ প্রতিরোধ:</strong> {applyingItem.disease || "নিয়মিত পরিচর্যা"}
                </div>
              </div>

              {/* Detail Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-bold text-slate-400 block mb-0.5">
                    প্রয়োগের স্থান
                  </span>
                  <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    {applyingItem.target_type === "POULTRY" ? (
                      <Egg className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                    ) : (
                      <Fish className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    )}
                    <span>{applyingItem.target_name}</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-bold text-slate-400 block mb-0.5">ডোজ</span>
                  <div className="font-black text-emerald-800 dark:text-emerald-400">
                    {applyingItem.dosage}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-bold text-slate-400 block mb-0.5">
                    কতবার / শিডিউল
                  </span>
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    {getFrequencyLabel(applyingItem.frequency)}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-bold text-slate-400 block mb-0.5">
                    প্রয়োগের বেলা ও স্ট্যাটাস
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                    {getTimeOfDayBadge(applyingItem.time_of_day)}
                    {isAppliedToday(applyingItem) ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" />
                        প্রয়োগ হয়েছে
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                        <AlertCircle className="w-3 h-3" />
                        প্রয়োগ হয়নি
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 col-span-2 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 block">প্রয়োগের তারিখ</span>
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {formatBdDate(todayStr)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-400 block">জমা হবে</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {applyingItem.target_type === "FISH"
                        ? "মাছ / মৎস্য ট্যাবে"
                        : "মুরগি / পোল্ট্রি ট্যাবে"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Optional Application Note */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  প্রয়োগ সংক্রান্ত নোট / সতর্কতা (ঐচ্ছিক)
                </label>
                <textarea
                  rows={2}
                  value={applyNote}
                  onChange={(e) => setApplyNote(e.target.value)}
                  placeholder="প্রয়োগের সময় কোনো মন্তব্য থাকলে লিখুন..."
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            {/* Sticky Flush Footer */}
            <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5 z-10">
              <button
                type="button"
                onClick={() => setApplyingItem(null)}
                disabled={applyingSubmitting}
                className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleConfirmApply}
                disabled={applyingSubmitting}
                className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-60"
              >
                {applyingSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>প্রয়োগ করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={Boolean(itemToDelete)}
        onClose={() => setItemToDelete(null)}
        onConfirm={confirmDeleteItem}
        title={
          itemToDelete?.isApplication
            ? "ওষুধ প্রয়োগ রেকর্ড মুছে ফেলুন"
            : "ওষুধ / ভ্যাকসিন শিডিউল মুছে ফেলুন"
        }
        description={`আপনি কি নিশ্চিতভাবে "${itemToDelete?.medicine_name || "এই"}" ${
          itemToDelete?.isApplication ? "এর প্রয়োগ রেকর্ড" : "এর শিডিউল"
        } মুছে ফেলতে চান? এটি তালিকা থেকে মুছে যাবে।`}
        isLoading={isDeleting}
      />
    </div>
  );
}
