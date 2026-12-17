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
import Link from "next/link";
import { formatBdDate, formatBdCurrency } from "@/lib/utils";
import { Package, ShoppingBag, ShoppingCart } from "lucide-react";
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
  target_type: "POULTRY";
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
  target_type: "POULTRY";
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
  const [hasLoaded, setHasLoaded] = useState(false);
  const [items, setItems] = useState<MedicationItem[]>([]);
  const [applications, setApplications] = useState<MedicationApplication[]>([]);
  const [medicineStock, setMedicineStock] = useState<Array<{
    id: number;
    product_name: string;
    product_code: string;
    quantity: number;
    unit: string;
    raw_unit?: string;
    cost_price: number;
    sell_price: number;
    stock_value: number;
    category: string;
  }>>([]);
  const [activeTab, setActiveTab] = useState<"ALL" | "TODAY" | "POULTRY">("ALL");
  const [todayFilterMode, setTodayFilterMode] = useState<"ALL_SCHEDULES" | "ONLY_TODAY">("ALL_SCHEDULES");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, activeTab, todayFilterMode]);

  // Schedule Modal State (ONLY on আজকের প্রয়োগ tab — strictly own poultry sheds!)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MedicationItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<{
    id: number;
    medicine_name: string;
    isApplication?: boolean;
    isStockProduct?: boolean;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Medicine Stock Modal State (ONLY on সকল ওষুধ tab — syncs directly to /sales-portal!)
  const [isStockModalOpen, setIsStockModalOpen] = useState(false);
  const [stockModalMode, setStockModalMode] = useState<"NEW" | "RESTOCK" | "EDIT">("NEW");
  const [editingStockId, setEditingStockId] = useState<number | null>(null);
  const [savingStock, setSavingStock] = useState(false);
  const [stockForm, setStockForm] = useState({
    existing_product_id: "",
    product_name: "",
    unit: "বোতল",
    quantity: "1",
    cost_price: "",
    sell_price: "",
    note: "",
  });

  // Apply Medication Modal State
  const [applyingItem, setApplyingItem] = useState<MedicationItem | null>(null);
  const [applyNote, setApplyNote] = useState("");
  const [applyingSubmitting, setApplyingSubmitting] = useState(false);

  const todayStr = getLocalTodayStr();

  const [formData, setFormData] = useState({
    medicine_name: "",
    target_type: "POULTRY" as "POULTRY",
    target_name: "",
    disease: "নিয়মিত রোগ প্রতিরোধ ও ভিটামিন",
    dosage: "১ মিলি প্রতি ২ লিটার পানিতে",
    frequency: "DAILY",
    time_of_day: "MORNING",
    last_applied_date: "",
    next_due_date: todayStr,
    note: "",
  });

  // Dynamic Shed List strictly from DB
  const [flocksList, setFlocksList] = useState<any[]>([]);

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
          if (Array.isArray(json.medicine_stock)) setMedicineStock(json.medicine_stock);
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
      setHasLoaded(true);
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

  // Strictly show only project poultry sheds
  const targetLocationOptions = useMemo(() => {
    const base = [...shedOptions];
    if (
      editingItem &&
      formData.target_name &&
      !base.some((o) => o.value === formData.target_name)
    ) {
      base.unshift({ value: formData.target_name, label: formData.target_name });
    }
    return base;
  }, [formData.target_name, shedOptions, editingItem]);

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

  // Applied logs for Poultry
  const poultryApplications = useMemo(
    () => applications.filter((a) => a.target_type === "POULTRY" || !a.target_type),
    [applications]
  );

  const filteredMedicineStock = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return medicineStock;
    return medicineStock.filter(
      (m) =>
        m.product_name.toLowerCase().includes(term) ||
        (m.product_code || "").toLowerCase().includes(term) ||
        (m.unit || "").toLowerCase().includes(term)
    );
  }, [medicineStock, searchTerm]);

  const displayedMedicineStock = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredMedicineStock.slice(start, start + pageSize);
  }, [filteredMedicineStock, currentPage, pageSize]);

  // Active schedule/history list for TODAY & POULTRY tabs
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

    if (activeTab === "TODAY") {
      const source =
        todayFilterMode === "ONLY_TODAY"
          ? todaySchedules
          : [...items].sort((a, b) => {
              const aDue = isScheduleDueToday(a, todayStr, isAppliedToday(a)) ? 1 : 0;
              const bDue = isScheduleDueToday(b, todayStr, isAppliedToday(b)) ? 1 : 0;
              return bDue - aDue;
            });
      return source.filter(matchesSearch);
    }
    return poultryApplications.filter(matchesSearch);
  }, [activeTab, todayFilterMode, items, todaySchedules, poultryApplications, searchTerm, todayStr, appliedTodayScheduleIds]);

  const displayedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  // KPIs
  const totalMedicineItems = medicineStock.length;
  const totalMedicineStockValue = useMemo(
    () => medicineStock.reduce((s, m) => s + Number(m.stock_value || 0), 0),
    [medicineStock]
  );
  const dueTodayCount = todaySchedules.length;
  const poultryCount = poultryApplications.length;
  const activeShedCount = shedOptions.length;

  const isAppliedHistoryTab = activeTab === "POULTRY";
  const showCategoryColumn = activeTab === "TODAY";

  const openAddStockModal = (mode: "NEW" | "RESTOCK" = "NEW", presetProductId?: number) => {
    setStockModalMode(mode);
    setEditingStockId(null);
    if (mode === "RESTOCK" && presetProductId) {
      const found = medicineStock.find((m) => m.id === presetProductId);
      setStockForm({
        existing_product_id: String(presetProductId),
        product_name: found?.product_name || "",
        unit: found?.unit || "বোতল",
        quantity: "1",
        cost_price: found ? String(found.cost_price) : "",
        sell_price: found ? String(found.sell_price) : "",
        note: "",
      });
    } else {
      setStockForm({
        existing_product_id: medicineStock[0] ? String(medicineStock[0].id) : "",
        product_name: "",
        unit: "বোতল",
        quantity: "1",
        cost_price: "",
        sell_price: "",
        note: "",
      });
    }
    setIsStockModalOpen(true);
  };

  const openEditStockModal = (m: (typeof medicineStock)[number]) => {
    setStockModalMode("EDIT");
    setEditingStockId(m.id);
    setStockForm({
      existing_product_id: String(m.id),
      product_name: m.product_name,
      unit: m.unit || "বোতল",
      quantity: String(m.quantity),
      cost_price: String(m.cost_price),
      sell_price: String(m.sell_price),
      note: "",
    });
    setIsStockModalOpen(true);
  };

  const handleSaveMedicineStock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingStock(true);
      if (stockModalMode === "EDIT" && editingStockId) {
        const res = await fetch("/api/medications", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPDATE_MEDICINE_STOCK",
            id: editingStockId,
            product_name: stockForm.product_name.trim(),
            unit: stockForm.unit,
            quantity: parseFloat(stockForm.quantity || "0") || 0,
            cost_price: parseFloat(stockForm.cost_price || "0") || 0,
            sell_price: parseFloat(stockForm.sell_price || "0") || 0,
          }),
        });
        const json = await res.json();
        if (res.ok && json.status === "success") {
          toast.success(json.message || "ওষুধ স্টক আপডেট হয়েছে!", "সফল");
          setIsStockModalOpen(false);
          loadData();
        } else {
          toast.error(json.message || "আপডেট ব্যর্থ হয়েছে", "ত্রুটি");
        }
        return;
      }

      const payload: any = {
        action: "ADD_MEDICINE_STOCK",
        unit: stockForm.unit,
        quantity: parseFloat(stockForm.quantity || "0") || 0,
        cost_price: parseFloat(stockForm.cost_price || "0") || 0,
        sell_price: parseFloat(stockForm.sell_price || "0") || 0,
        note: stockForm.note.trim(),
      };
      if (stockModalMode === "RESTOCK") {
        if (!stockForm.existing_product_id) {
          toast.error("বিদ্যমান ওষুধ নির্বাচন করুন", "সতর্কতা");
          return;
        }
        payload.existing_product_id = Number(stockForm.existing_product_id);
      } else {
        if (!stockForm.product_name.trim()) {
          toast.error("ওষুধের নাম লিখুন", "সতর্কতা");
          return;
        }
        payload.product_name = stockForm.product_name.trim();
      }

      const res = await fetch("/api/medications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "ওষুধ স্টকে যুক্ত হয়েছে!", "সফল");
        setIsStockModalOpen(false);
        loadData();
      } else {
        toast.error(json.message || "সংরক্ষণ ব্যর্থ হয়েছে", "ত্রুটি");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার ত্রুটি", "ত্রুটি");
    } finally {
      setSavingStock(false);
    }
  };

  // Handle Form Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.medicine_name || !formData.target_name || !formData.dosage) {
      toast.error("ওষুধের নাম, শেডের নাম এবং সঠিক ডোজ উল্লেখ করুন", "ত্রুটি");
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
          `"${applyingItem.medicine_name}" সফলভাবে প্রয়োগ হয়েছে এবং মুরগি / পোল্ট্রি তালিকায় যুক্ত হয়েছে!`,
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
      const query = itemToDelete.isStockProduct
        ? `stock_product_id=${itemToDelete.id}`
        : itemToDelete.isApplication
        ? `application_id=${itemToDelete.id}`
        : `id=${itemToDelete.id}`;
      const res = await fetch(`/api/medications?${query}`, { method: "DELETE" });
      const json = await res.json();
      if (json.status === "success") {
        toast.success(
          itemToDelete.isStockProduct
            ? "ওষুধ স্টক থেকে মুছে ফেলা হয়েছে"
            : itemToDelete.isApplication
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

  const getCategoryBadge = (_targetType: string) => {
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

  if (loading && !hasLoaded) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-4">
      {/* 1. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/60 dark:text-sky-400 border border-sky-200 dark:border-[#1e3a5f] flex items-center justify-center shrink-0">
            <HeartPulse className="w-6 h-6 text-[#1e3a5f]" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white m-0 leading-tight">
              ওষুধ ও ভ্যাকসিন প্রয়োগ রেজিস্টার
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              নিজস্ব লেয়ার খামার ও বাচ্চার ওষুধ, ভ্যাকসিন, সঠিক ডোজ ও স্বাস্থ্য ব্যবস্থাপনা
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeTab === "ALL" && (
            <button
              type="button"
              onClick={() => openAddStockModal("NEW")}
              className="h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4 text-amber-300" />
              <span>নতুন ওষুধ / স্টক যোগ</span>
            </button>
          )}
          {activeTab === "TODAY" && (
            <button
              type="button"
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
              className="h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4 text-amber-300" />
              <span>নতুন ওষুধ / ভ্যাকসিন শিডিউল</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Four KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {/* Total Medicine Stock Items */}
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>মোট ওষুধ আইটেম</span>
            <Package className="w-4 h-4 text-[#1e3a5f]" />
          </div>
          <div className="text-xl font-black text-[#1e3a5f] dark:text-sky-400 mt-1">
            {totalMedicineItems} টি
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">সকল ওষুধ ও ভ্যাকসিন লাইভ স্টক</div>
        </div>

        {/* Total Medicine Stock Value */}
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>মোট ওষুধ স্টক মূল্য</span>
            <Activity className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1 font-mono">
            {formatBdCurrency(totalMedicineStockValue)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">বিক্রয় পোর্টালের সাথে সমন্বিত</div>
        </div>

        {/* Due Today (Own Poultry) */}
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>আজকের প্রয়োগ কর্মসূচি</span>
            <Clock className="w-4 h-4 text-orange-600" />
          </div>
          <div className="text-xl font-black text-orange-600 dark:text-orange-400 mt-1">
            {dueTodayCount} / {items.length} টি
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">নিজস্ব মুরগির শেডের ওষুধ শিডিউল</div>
        </div>

        {/* Active Poultry Sheds & Applied History */}
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>নিজস্ব লেয়ার শেড</span>
            <CheckCircle2 className="w-4 h-4 text-[#1e3a5f]" />
          </div>
          <div className="text-xl font-black text-[#1e3a5f] dark:text-sky-400 mt-1">
            {activeShedCount} টি শেড
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">মোট প্রয়োগকৃত: {poultryCount} টি</div>
        </div>
      </div>

      {/* 3. Filter Tabs & Search (ONLY 3 Tabs: সকল ওষুধ = Stock, আজকের প্রয়োগ = Own Poultry Schedule, প্রয়োগকৃত ইতিহাস) */}
      <div className="bg-white dark:bg-[#0f172a] p-3 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab("ALL")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "ALL"
                ? "bg-[#1e3a5f] text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            }`}
          >
            সকল ওষুধ ({totalMedicineItems})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("TODAY")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "TODAY"
                ? "bg-amber-600 text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            }`}
          >
            আজকের প্রয়োগ ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("POULTRY")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "POULTRY"
                ? "bg-[#1e3a5f] text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            }`}
          >
            প্রয়োগকৃত ইতিহাস ({poultryCount})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <input
            type="text"
            placeholder={
              activeTab === "ALL"
                ? "ওষুধের নাম বা কোড খুঁজুন..."
                : "ওষুধ বা শেডের নাম দিয়ে খুঁজুন..."
            }
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-[38px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] font-medium"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>
      </div>

      {/* 4. TAB 1: সকল ওষুধ (Live Medicine Stock Table — synced with Sales Portal!) */}
      {activeTab === "ALL" ? (
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
          <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/50">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#1e3a5f] dark:text-sky-300">
              <Package className="w-4 h-4 text-amber-600" />
              <span>সকল ওষুধ ও ভ্যাকসিনের লাইভ স্টক (এখানে যোগ করলে বিক্রয় পোর্টালেও দেখাবে)</span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => openAddStockModal("RESTOCK")}
                disabled={medicineStock.length === 0}
                className="px-3 py-1.5 rounded-xl border border-[#1e3a5f] text-[#1e3a5f] dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" /> স্টক বৃদ্ধি
              </button>
              <Link
                href="/purchases"
                className="px-3 py-1.5 rounded-xl bg-[#1e3a5f] text-white text-xs font-bold flex items-center gap-1"
              >
                <ShoppingBag className="w-3.5 h-3.5" /> ওষুধ ক্রয়
              </Link>
              <Link
                href="/sales-portal?tab=MEDICINE"
                className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold flex items-center gap-1"
              >
                <ShoppingCart className="w-3.5 h-3.5" /> পোর্টালে বিক্রয়
              </Link>
            </div>
          </div>

          {/* Desktop Stock Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="table-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold">
                  <th className="p-3 text-center w-12">ক্র: নং</th>
                  <th className="p-3">ওষুধ / ভ্যাকসিনের নাম</th>
                  <th className="p-3 text-center">বর্তমান স্টক</th>
                  <th className="p-3 text-right">ক্রয় দর (৳)</th>
                  <th className="p-3 text-right">বিক্রয় দর (৳)</th>
                  <th className="p-3 text-right">মোট স্টক মূল্য (৳)</th>
                  <th className="p-3 text-center w-36">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {displayedMedicineStock.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 font-bold">
                      কোনো ওষুধ স্টক পাওয়া যায়নি। উপরের &ldquo;+ নতুন ওষুধ / স্টক যোগ&rdquo; বাটনে ক্লিক করে যোগ করুন।
                    </td>
                  </tr>
                ) : (
                  displayedMedicineStock.map((m, i) => (
                    <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-3 text-center font-bold text-slate-400">
                        {(currentPage - 1) * pageSize + i + 1}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <HeartPulse className="w-3.5 h-3.5 text-[#1e3a5f] shrink-0" />
                          <span>{m.product_name}</span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {m.product_code || `MED-${m.id}`} • {m.category}
                        </div>
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-extrabold ${
                            m.quantity > 0
                              ? "bg-sky-50 dark:bg-sky-950/40 text-[#1e3a5f] dark:text-sky-300 border border-sky-200 dark:border-sky-800"
                              : "bg-rose-50 text-rose-700 border border-rose-200"
                          }`}
                        >
                          {m.quantity} {m.unit}
                        </span>
                      </td>
                      <td className="p-3 text-right font-mono">{formatBdCurrency(m.cost_price)}</td>
                      <td className="p-3 text-right font-mono font-bold text-[#1e3a5f] dark:text-sky-400">
                        {formatBdCurrency(m.sell_price)}
                      </td>
                      <td className="p-3 text-right font-mono font-black">
                        {formatBdCurrency(m.stock_value)}
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAddStockModal("RESTOCK", m.id)}
                            className="h-7 px-2 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white text-[10.5px] font-bold flex items-center gap-0.5 cursor-pointer"
                            title="এই ওষুধে আরও স্টক যোগ করুন"
                          >
                            <Plus className="w-3 h-3 text-amber-300" /> স্টক
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditStockModal(m)}
                            className="w-7 h-7 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 text-[#1e3a5f] dark:text-sky-400 flex items-center justify-center cursor-pointer"
                            title="ওষুধ সম্পাদনা করুন"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setItemToDelete({
                                id: m.id,
                                medicine_name: m.product_name,
                                isStockProduct: true,
                              })
                            }
                            className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center cursor-pointer"
                            title="ওষুধ মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Compact Stock Cards */}
          <div className="md:hidden space-y-2.5 p-3">
            {displayedMedicineStock.length === 0 ? (
              <div className="p-8 text-center text-slate-400 font-bold text-xs">
                কোনো ওষুধ স্টক পাওয়া যায়নি।
              </div>
            ) : (
              displayedMedicineStock.map((m) => (
                <div
                  key={`m-med-${m.id}`}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white">{m.product_name}</div>
                      <div className="text-[10px] font-mono text-slate-400">{m.product_code || `MED-${m.id}`}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#1e3a5f] border border-sky-200 font-black shrink-0">
                      {m.quantity} {m.unit}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <div className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70">
                      <span className="text-[9.5px] text-slate-400 block">ক্রয় দর</span>
                      <strong className="font-mono">{formatBdCurrency(m.cost_price)}</strong>
                    </div>
                    <div className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70">
                      <span className="text-[9.5px] text-slate-400 block">বিক্রয় দর</span>
                      <strong className="font-mono text-[#1e3a5f]">{formatBdCurrency(m.sell_price)}</strong>
                    </div>
                    <div className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70">
                      <span className="text-[9.5px] text-slate-400 block">স্টক মূল্য</span>
                      <strong className="font-mono">{formatBdCurrency(m.stock_value)}</strong>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-200/70">
                    <button
                      type="button"
                      onClick={() => openAddStockModal("RESTOCK", m.id)}
                      className="h-7 px-2.5 rounded-lg bg-[#1e3a5f] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-amber-300" /> স্টক যোগ
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditStockModal(m)}
                      className="w-7 h-7 rounded-lg bg-sky-50 text-[#1e3a5f] flex items-center justify-center cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setItemToDelete({ id: m.id, medicine_name: m.product_name, isStockProduct: true })
                      }
                      className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <Pagination
            currentPage={currentPage}
            totalItems={filteredMedicineStock.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
            pageSizeOptions={[20, 50, 100, 200]}
          />
        </div>
      ) : (
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
        {activeTab === "TODAY" && (
          <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-amber-50/40 dark:bg-amber-950/15 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-[#1e3a5f] dark:text-amber-300">
              <Egg className="w-4 h-4 text-amber-600" />
              <span>নিজস্ব লেয়ার ও বাচ্চা শেডের ওষুধ / ভ্যাকসিন প্রয়োগ শিডিউল</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTodayFilterMode("ALL_SCHEDULES")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  todayFilterMode === "ALL_SCHEDULES"
                    ? "bg-[#1e3a5f] text-white"
                    : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                }`}
              >
                সব শিডিউল ({items.length})
              </button>
              <button
                type="button"
                onClick={() => setTodayFilterMode("ONLY_TODAY")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  todayFilterMode === "ONLY_TODAY"
                    ? "bg-amber-600 text-white"
                    : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                }`}
              >
                শুধু আজকের ({dueTodayCount})
              </button>
            </div>
          </div>
        )}
        {/* Desktop View: Full Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="table-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold whitespace-nowrap">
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
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1e3a5f]" />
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
                          <HeartPulse className="w-3.5 h-3.5 text-[#1e3a5f] shrink-0" />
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
                          <Egg className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                          <span className="text-slate-800 dark:text-slate-200">{row.target_name}</span>
                        </div>
                      </td>
                      <td className="font-bold text-[#1e3a5f] dark:text-sky-400 p-[10px]">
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
                              <span className="whitespace-nowrap inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-[#1e3a5f] dark:bg-sky-950/70 dark:text-sky-300 border border-sky-200 dark:border-[#1e3a5f]">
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
                            <span className="whitespace-nowrap inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-[#1e3a5f] dark:bg-sky-950/70 dark:text-sky-300 border border-sky-200 dark:border-[#1e3a5f]">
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
                          {activeTab === "TODAY" && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenApplyModal(row)}
                                className={`h-7 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer shadow-xs whitespace-nowrap ${
                                  appliedToday
                                    ? "bg-sky-50 hover:bg-sky-100 text-[#1e3a5f] border border-sky-300 dark:bg-sky-950/50 dark:text-sky-300 dark:border-[#1e3a5f]"
                                    : "bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white"
                                }`}
                                title="ওষুধ প্রয়োগ করুন"
                              >
                                <Syringe className="w-3 h-3" />
                                <span>প্রয়োগ</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(row)}
                                className="w-7 h-7 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 text-[#1e3a5f] dark:text-sky-400 flex items-center justify-center transition-colors cursor-pointer"
                                title="শিডিউল সম্পাদনা করুন"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            </>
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
                            title={isAppliedHistoryTab ? "প্রয়োগ রেকর্ড মুছে ফেলুন" : "শিডিউল মুছে ফেলুন"}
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
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1e3a5f]" />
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
                        <HeartPulse className="w-3.5 h-3.5 text-[#1e3a5f] shrink-0" />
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
                      {activeTab === "TODAY" && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenApplyModal(row)}
                            className={`h-7 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer shadow-xs ${
                              appliedToday
                                ? "bg-sky-50 text-[#1e3a5f] border border-sky-300"
                                : "bg-[#1e3a5f] text-white"
                            }`}
                          >
                            <Syringe className="w-3 h-3" />
                            <span>প্রয়োগ</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(row)}
                            className="w-7 h-7 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 text-[#1e3a5f] dark:text-sky-400 flex items-center justify-center transition-colors cursor-pointer"
                            title="শিডিউল সম্পাদনা করুন"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </>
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
                        <Egg className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                        <span className="truncate">{row.target_name}</span>
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200/70 dark:border-[#1e3a5f]/70">
                      <span className="text-[10px] text-[#1e3a5f] dark:text-sky-400 block font-bold">ডোজ</span>
                      <span className="font-black text-[#1e3a5f] dark:text-sky-300 text-xs truncate block mt-0.5">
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
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-[#1e3a5f] border border-sky-200">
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
      )}

      {/* 5. MODAL: ADD / EDIT MEDICATION SCHEDULE */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[92vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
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
                    placeholder="যেমন: রানিখেত ভ্যাকসিন, ভিটামিন এডি৩ই, নেক্রোসিন-ভেট, ক্যালসিয়াম"
                    value={formData.medicine_name}
                    onChange={(e) => setFormData({ ...formData, medicine_name: e.target.value })}
                    className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-bold focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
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
                        { value: "POULTRY", label: "মুরগি / নিজস্ব লেয়ার খামার (Poultry)" },
                      ]}
                      value={formData.target_type}
                      onChange={() => {
                        setFormData({
                          ...formData,
                          target_type: "POULTRY",
                          target_name: shedOptions[0]?.value || formData.target_name,
                        });
                      }}
                      placeholder="খাত নির্বাচন করুন..."
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      শেডের নাম <span className="text-red-500">*</span>
                    </label>
                    <CustomSelect
                      options={targetLocationOptions}
                      value={formData.target_name}
                      onChange={(val) => setFormData({ ...formData, target_name: String(val) })}
                      placeholder={
                        shedOptions.length === 0
                          ? "কোনো শেড পাওয়া যায়নি"
                          : "শেড নির্বাচন করুন..."
                      }
                      searchThreshold={5}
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
                    placeholder="যেমন: ১ মিলি প্রতি ২ লিটার পানিতে, ১ ফোঁটা চোখে"
                    value={formData.dosage}
                    onChange={(e) => setFormData({ ...formData, dosage: e.target.value })}
                    className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-[#1e3a5f] dark:text-sky-400 font-black focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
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
                      placeholder="যেমন: রানিখেত দমন, ভিটামিন ও ক্যালসিয়াম ঘাটতি পূরণ"
                      value={formData.disease}
                      onChange={(e) => setFormData({ ...formData, disease: e.target.value })}
                      className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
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
                    className="w-full p-2.5 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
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
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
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
            <div className="modal-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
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
              <div className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-[#1e3a5f] space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <HeartPulse className="w-4 h-4 text-[#1e3a5f] shrink-0" />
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
                    <Egg className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                    <span>{applyingItem.target_name}</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-bold text-slate-400 block mb-0.5">ডোজ</span>
                  <div className="font-black text-[#1e3a5f] dark:text-sky-400">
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
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-[#1e3a5f] border border-sky-200">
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
                    <span className="font-bold text-[#1e3a5f] dark:text-sky-400">
                      প্রয়োগকৃত ইতিহাস ট্যাবে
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
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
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
                className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-60"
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

      {/* 7. MODAL: ADD / RESTOCK / EDIT MEDICINE STOCK (Syncs directly to /sales-portal!) */}
      {isStockModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[92vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-amber-300" />
                <div>
                  <h3 className="text-sm font-bold m-0 text-white">
                    {stockModalMode === "EDIT"
                      ? "ওষুধ স্টক সম্পাদনা করুন"
                      : "নতুন ওষুধ / স্টক যোগ করুন"}
                  </h3>
                  <p className="text-[10.5px] text-sky-100 m-0">
                    সংরক্ষণ করলে সকল ওষুধ তালিকায় ও বিক্রয় পোর্টালে স্বয়ংক্রিয়ভাবে যুক্ত হবে
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsStockModalOpen(false)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>

            <form onSubmit={handleSaveMedicineStock} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-5 space-y-3.5 overflow-y-auto overflow-x-hidden flex-1 text-xs">
                {stockModalMode !== "EDIT" && (
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setStockModalMode("NEW")}
                      className={`py-2 rounded-lg font-bold text-xs cursor-pointer transition-all ${
                        stockModalMode === "NEW"
                          ? "bg-[#1e3a5f] text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      + নতুন ওষুধ যোগ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStockModalMode("RESTOCK");
                        if (!stockForm.existing_product_id && medicineStock[0]) {
                          setStockForm((p) => ({
                            ...p,
                            existing_product_id: String(medicineStock[0].id),
                            cost_price: String(medicineStock[0].cost_price),
                            sell_price: String(medicineStock[0].sell_price),
                          }));
                        }
                      }}
                      disabled={medicineStock.length === 0}
                      className={`py-2 rounded-lg font-bold text-xs cursor-pointer transition-all disabled:opacity-40 ${
                        stockModalMode === "RESTOCK"
                          ? "bg-[#1e3a5f] text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      বিদ্যমান ওষুধে স্টক যোগ
                    </button>
                  </div>
                )}

                {stockModalMode === "RESTOCK" ? (
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block">
                      ওষুধ নির্বাচন করুন <span className="text-red-500">*</span>
                    </label>
                    <CustomSelect
                      value={stockForm.existing_product_id}
                      onChange={(val) => {
                        const found = medicineStock.find((m) => String(m.id) === String(val));
                        setStockForm((p) => ({
                          ...p,
                          existing_product_id: String(val),
                          cost_price: found ? String(found.cost_price) : p.cost_price,
                          sell_price: found ? String(found.sell_price) : p.sell_price,
                        }));
                      }}
                      options={medicineStock.map((m) => ({
                        value: String(m.id),
                        label: m.product_name,
                        subLabel: `বর্তমান স্টক: ${m.quantity} ${m.unit}`,
                      }))}
                      placeholder="ওষুধ বাছুন..."
                      searchThreshold={5}
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block">
                      ওষুধ / ভ্যাকসিনের নাম <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={stockForm.product_name}
                      onChange={(e) => setStockForm((p) => ({ ...p, product_name: e.target.value }))}
                      placeholder="যেমন: ভিটামিন এডি৩ই (100ml), নেক্রোসিন-ভেট, রানিখেত ভ্যাকসিন"
                      className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] font-bold"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block">
                      {stockModalMode === "EDIT" ? "বর্তমান স্টক পরিমাণ *" : "যোগের পরিমাণ *"}
                    </label>
                    <input
                      type="number"
                      required
                      min={stockModalMode === "EDIT" ? "0" : "0.01"}
                      step="any"
                      value={stockForm.quantity}
                      onChange={(e) => setStockForm((p) => ({ ...p, quantity: e.target.value }))}
                      className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] font-mono font-bold"
                    />
                  </div>

                  {stockModalMode !== "RESTOCK" && (
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 dark:text-slate-300 block">একক</label>
                      <CustomSelect
                        value={stockForm.unit}
                        onChange={(v) => setStockForm((p) => ({ ...p, unit: String(v) }))}
                        options={[
                          { value: "বোতল", label: "বোতল (Bottle)" },
                          { value: "প্যাক", label: "প্যাক / স্যাশেট (Pack)" },
                          { value: "ভায়াল", label: "ভায়াল (Vial)" },
                          { value: "পিস", label: "পিস (Piece)" },
                          { value: "গ্রাম", label: "গ্রাম (gm)" },
                          { value: "মিলি", label: "মিলি (ml)" },
                        ]}
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block">
                      ক্রয় দর (৳)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={stockForm.cost_price}
                      onChange={(e) => setStockForm((p) => ({ ...p, cost_price: e.target.value }))}
                      placeholder="0.00"
                      className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] font-mono font-bold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block">
                      বিক্রয় দর (৳) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="any"
                      value={stockForm.sell_price}
                      onChange={(e) => setStockForm((p) => ({ ...p, sell_price: e.target.value }))}
                      placeholder="0.00"
                      className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] font-mono font-bold text-[#1e3a5f] dark:text-sky-300"
                    />
                  </div>
                </div>

                {stockModalMode !== "EDIT" && (
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block">
                      নোট / ব্যাচ বিবরণ (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={stockForm.note}
                      onChange={(e) => setStockForm((p) => ({ ...p, note: e.target.value }))}
                      placeholder="যেমন: কোম্পানি নাম / মেয়াদ"
                      className="w-full h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155]"
                    />
                  </div>
                )}
              </div>

              <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsStockModalOpen(false)}
                  disabled={savingStock}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingStock}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  {savingStock && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {stockModalMode === "EDIT"
                      ? "আপডেট করুন"
                      : stockModalMode === "RESTOCK"
                      ? "স্টক যোগ করুন"
                      : "সংরক্ষণ করুন"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={Boolean(itemToDelete)}
        onClose={() => setItemToDelete(null)}
        onConfirm={confirmDeleteItem}
        title={
          itemToDelete?.isStockProduct
            ? "ওষুধ স্টক মুছে ফেলুন"
            : itemToDelete?.isApplication
            ? "ওষুধ প্রয়োগ রেকর্ড মুছে ফেলুন"
            : "ওষুধ / ভ্যাকসিন শিডিউল মুছে ফেলুন"
        }
        description={`আপনি কি নিশ্চিতভাবে "${itemToDelete?.medicine_name || "এই"}" ${
          itemToDelete?.isStockProduct
            ? "স্টক তালিকা থেকে"
            : itemToDelete?.isApplication
            ? "এর প্রয়োগ রেকর্ড"
            : "এর শিডিউল"
        } মুছে ফেলতে চান?`}
        isLoading={isDeleting}
      />
    </div>
  );
}
