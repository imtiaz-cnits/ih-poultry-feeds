"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Egg,
  Plus,
  Search,
  Calendar,
  Layers,
  TrendingUp,
  AlertCircle,
  X,
  Loader2,
  CheckCircle2,
  Boxes,
  Activity,
  HeartCrack,
  Scale,
  Utensils,
  Home,
  Users,
  Eye,
  Trash2,
  Pencil,
  Tag,
  Truck,
  ShoppingCart,
} from "lucide-react";
import { formatBdCurrency } from "@/lib/utils";
import { CustomDatePicker, CustomSelect, useToast, Pagination, PageSkeleton, DeleteConfirmModal } from "@/components/ui";
import { StageAgeDropdown } from "@/components/stage-age-dropdown";

interface Flock {
  id: number;
  flock_code: string;
  shed_name: string;
  breed: string;
  flock_purpose?: "OWN_LAYER" | "CHICK_TRADING" | string;
  cost_price_per_bird?: number;
  sell_price_per_bird?: number;
  current_birds: number;
  current_birds_count?: number;
  initial_chicks_count?: number;
  chick_birds?: number;
  medium_birds?: number;
  adult_birds?: number;
  sold_medium_birds?: number;
  sold_large_birds?: number;
  sold_total_birds?: number;
  age_stage?: 1 | 2 | 3;
  age_stage_label?: string;
  avg_weight_display?: string;
  mortality_count?: number;
  mortality_rate_percent?: number;
  age_display?: string;
  age_days?: number;
  age_total_days?: number;
  daily_feed_rate_g?: number;
  expected_daily_feed_kg?: number;
  actual_feed_consumed_kg?: number;
  total_expenses?: number;
  status: string;
  housing_date?: string;
  avg_weight_g?: number;
  laying_birds_count?: number;
  note?: string | null;
  clean_note?: string;
  init_weight_input?: string;
  unit_price_input?: string;
  payment_method_input?: string;
  supplier_id_input?: string;
}

export default function ChickenManagementPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [flocks, setFlocks] = useState<Flock[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [stockFilter, setStockFilter] = useState<"ALL" | "CHICK_TRADING" | "OWN_LAYER">("ALL");
  const [suppliers, setSuppliers] = useState<Array<{ id: number; name: string }>>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Modal: Add New Chicks / Flock
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newFlock, setNewFlock] = useState({
    shed_name: "",
    flock_code: "",
    breed: "",
    flock_purpose: "OWN_LAYER" as "OWN_LAYER" | "CHICK_TRADING",
    initial_chicks_count: "",
    housing_date: new Date().toISOString().split("T")[0],
    avg_weight_g: "",
    daily_feed_g: "",
    supplier_id: "",
    unit_price: "",
    sell_price_per_bird: "",
    paid_amount: "",
    payment_method: "Cash",
    note: "",
  });

  // Shed and Breed dynamic options
  const defaultSheds = useMemo(
    () => [
      "শেড ১",
      "শেড ২",
      "শেড ৩",
      "লেয়ার শেড ১",
      "লেয়ার শেড ২",
      "লেয়ার শেড ৩",
      "ব্রয়লার শেড ১",
      "ব্রয়লার শেড ২",
      "সোনালী শেড ১",
    ],
    []
  );

  const defaultBreeds = useMemo(
    () => [
      "লেয়ার (ব্রাউন)",
      "লেয়ার (সাদা)",
      "ব্রয়লার (মাংসের জন্য)",
      "সোনালী (ক্লাসিক)",
      "সোনালী (হাইব্রিড)",
      "হাই-লাইন ব্রাউন",
      "কক / ফাউমি",
      "দেশি মুরগি",
      "টার্কি",
      "কোয়েল",
    ],
    []
  );

  const [customSheds, setCustomSheds] = useState<string[]>([]);
  const [customBreeds, setCustomBreeds] = useState<string[]>([]);
  const [isAddShedModalOpen, setIsAddShedModalOpen] = useState(false);
  const [isAddBreedModalOpen, setIsAddBreedModalOpen] = useState(false);
  const [newShedInput, setNewShedInput] = useState("");
  const [newBreedInput, setNewBreedInput] = useState("");

  // Quick Add Supplier Modal State (synced with Suppliers page / DB)
  const [isAddSupplierModalOpen, setIsAddSupplierModalOpen] = useState(false);
  const [savingQuickSupplier, setSavingQuickSupplier] = useState(false);
  const [quickSupplierForm, setQuickSupplierForm] = useState({
    name: "",
    company: "",
    mobile: "",
    purchase_payable_amount: "0",
    address: "",
    email: "",
  });

  const handleSaveQuickSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSupplierForm.name.trim() || !quickSupplierForm.company.trim() || !quickSupplierForm.mobile.trim()) {
      toast.error("সরবরাহকারীর নাম, কোম্পানি এবং মোবাইল নম্বর আবশ্যক", "সতর্কতা");
      return;
    }
    try {
      setSavingQuickSupplier(true);
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: quickSupplierForm.name.trim(),
          company: quickSupplierForm.company.trim(),
          mobile: quickSupplierForm.mobile.trim(),
          purchase_payable_amount: quickSupplierForm.purchase_payable_amount || "0",
          address: quickSupplierForm.address.trim(),
          email: quickSupplierForm.email.trim(),
          status: "active",
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success" && json.data) {
        const created = { id: Number(json.data.id), name: json.data.name };
        setSuppliers((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
        setNewFlock((prev) => ({ ...prev, supplier_id: String(created.id) }));
        setQuickSupplierForm({
          name: "",
          company: "",
          mobile: "",
          purchase_payable_amount: "0",
          address: "",
          email: "",
        });
        setIsAddSupplierModalOpen(false);
        toast.success("নতুন সরবরাহকারী সফলভাবে যুক্ত হয়েছে!", "সফল");
      } else {
        toast.error(json.message || "সরবরাহকারী সংরক্ষণ করা যায়নি", "ত্রুটি");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার এরর", "ত্রুটি");
    } finally {
      setSavingQuickSupplier(false);
    }
  };

  // Load custom sheds and breeds from localStorage
  useEffect(() => {
    try {
      const storedSheds = localStorage.getItem("ap_chicken_sheds");
      if (storedSheds) setCustomSheds(JSON.parse(storedSheds));
      const storedBreeds = localStorage.getItem("ap_chicken_breeds");
      if (storedBreeds) setCustomBreeds(JSON.parse(storedBreeds));
    } catch (e) {
      // ignore
    }
  }, []);

  const allSheds = useMemo(() => {
    const fromFlocks = flocks.map((f) => f.shed_name).filter(Boolean);
    const set = new Set([...customSheds, ...fromFlocks, ...defaultSheds]);
    return Array.from(set);
  }, [flocks, customSheds, defaultSheds]);

  const allBreeds = useMemo(() => {
    const fromFlocks = flocks.map((f) => f.breed).filter(Boolean);
    const set = new Set([...customBreeds, ...fromFlocks, ...defaultBreeds]);
    return Array.from(set);
  }, [flocks, customBreeds, defaultBreeds]);

  const handleSaveNewShed = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newShedInput.trim();
    if (!trimmed) {
      toast.error("শেডের নাম লিখুন", "ত্রুটি");
      return;
    }
    const updated = Array.from(new Set([trimmed, ...customSheds]));
    setCustomSheds(updated);
    try {
      localStorage.setItem("ap_chicken_sheds", JSON.stringify(updated));
    } catch (e) {}
    setNewFlock((prev) => ({ ...prev, shed_name: trimmed }));
    setNewShedInput("");
    setIsAddShedModalOpen(false);
    toast.success("নতুন শেড সফলভাবে যুক্ত হয়েছে!", "সফল");
  };

  const handleSaveNewBreed = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newBreedInput.trim();
    if (!trimmed) {
      toast.error("মুরগির জাতের নাম লিখুন", "ত্রুটি");
      return;
    }
    const updated = Array.from(new Set([trimmed, ...customBreeds]));
    setCustomBreeds(updated);
    try {
      localStorage.setItem("ap_chicken_breeds", JSON.stringify(updated));
    } catch (e) {}
    setNewFlock((prev) => ({ ...prev, breed: trimmed }));
    setNewBreedInput("");
    setIsAddBreedModalOpen(false);
    toast.success("নতুন জাত সফলভাবে যুক্ত হয়েছে!", "সফল");
  };

  // Modal: Record Mortality
  const [isMortalityModalOpen, setIsMortalityModalOpen] = useState(false);
  const [selectedFlock, setSelectedFlock] = useState<Flock | null>(null);
  const [mortalityCount, setMortalityCount] = useState("");
  const [mortalityReason, setMortalityReason] = useState("স্বাভাবিক দুর্বলতা (Natural weakness)");
  const [mortalityDate, setMortalityDate] = useState(new Date().toISOString().split("T")[0]);
  const [savingMortality, setSavingMortality] = useState(false);

  // Edit & Delete Flock States (Edit reuses the full Add Chicks to Shed modal)
  const [editingFlock, setEditingFlock] = useState<Flock | null>(null);
  const [deleteFlock, setDeleteFlock] = useState<Flock | null>(null);
  const [isDeletingFlock, setIsDeletingFlock] = useState(false);

  const handleOpenEditFlock = (f: Flock) => {
    setEditingFlock(f);
    setNewFlock({
      shed_name: f.shed_name || "",
      flock_code: f.flock_code || "",
      breed: f.breed || "",
      flock_purpose: f.flock_purpose === "CHICK_TRADING" ? "CHICK_TRADING" : "OWN_LAYER",
      initial_chicks_count: String(f.initial_chicks_count ?? f.current_birds ?? 0),
      housing_date: f.housing_date || new Date().toISOString().split("T")[0],
      avg_weight_g: f.init_weight_input || "",
      daily_feed_g: String(f.daily_feed_rate_g || 120),
      supplier_id: f.supplier_id_input || "",
      unit_price: f.unit_price_input || String(f.cost_price_per_bird || ""),
      sell_price_per_bird: String(f.sell_price_per_bird || ""),
      paid_amount: "",
      payment_method: f.payment_method_input || "Cash",
      note: f.clean_note !== undefined ? f.clean_note : (f.note || ""),
    });
    setIsAddModalOpen(true);
  };

  const confirmDeleteFlock = async () => {
    if (!deleteFlock) return;
    try {
      setIsDeletingFlock(true);
      const res = await fetch(`/api/egg/flocks/${deleteFlock.id}`, { method: "DELETE" });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "শেড সফলভাবে মুছে ফেলা হয়েছে!", "সফল");
        setDeleteFlock(null);
        loadData();
      } else {
        toast.error(json.message || "মুছে ফেলা যায়নি", "ব্যর্থ");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার এরর", "ত্রুটি");
    } finally {
      setIsDeletingFlock(false);
    }
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [flocksRes, suppRes] = await Promise.all([
        fetch("/api/egg/flocks"),
        fetch("/api/suppliers"),
      ]);

      const [flocksJson, suppJson] = await Promise.all([
        flocksRes.json(),
        suppRes.json(),
      ]);

      if (flocksJson.status === "success" && Array.isArray(flocksJson.data)) {
        const normalized = flocksJson.data.map((f: any) => ({
          ...f,
          current_birds: Number(f.current_birds ?? f.current_birds_count ?? 0),
          initial_chicks_count: Number(f.initial_chicks_count ?? 0),
        }));
        setFlocks(normalized);
      }
      if (suppJson.status === "success" && Array.isArray(suppJson.data)) {
        setSuppliers(suppJson.data.map((s: any) => ({ id: Number(s.id), name: s.name })));
      }
    } catch (err: any) {
      console.error(err);
      toast.error("মুরগির তথ্য লোড করতে ব্যর্থ হয়েছে", "ত্রুটি");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Filtered flocks (supports ALL or SELLABLE stock filter)
  const filteredFlocks = useMemo(() => {
    let list = flocks;
    if (stockFilter === "CHICK_TRADING") {
      list = list.filter((f) => f.flock_purpose === "CHICK_TRADING");
    } else if (stockFilter === "OWN_LAYER") {
      list = list.filter((f) => f.flock_purpose !== "CHICK_TRADING");
    }
    if (!searchTerm.trim()) return list;
    const term = searchTerm.toLowerCase();
    return list.filter(
      (f) =>
        f.flock_code.toLowerCase().includes(term) ||
        f.shed_name.toLowerCase().includes(term) ||
        f.breed.toLowerCase().includes(term)
    );
  }, [flocks, searchTerm, stockFilter]);

  // Overall KPIs
  const totalLiveBirds = flocks.reduce((sum, f) => sum + (f.current_birds || 0), 0);
  const totalInitialChicks = flocks.reduce((sum, f) => sum + (f.initial_chicks_count || f.current_birds || 0), 0);
  const totalMortality = flocks.reduce((sum, f) => sum + (f.mortality_count || 0), 0);
  // Adult layer daily feed (120g/bird/day) in kg = (total live * 120) / 1000
  const dailyFeedKg = Math.round((totalLiveBirds * 120) / 1000);

  // Handle Add or Edit Chicks / Flock Submit
  const handleAddFlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFlock.shed_name || !newFlock.breed || !newFlock.initial_chicks_count) {
      toast.error("শেডের নাম, জাত এবং বাচ্চার সংখ্যা পূরণ করুন", "ত্রুটি");
      return;
    }

    const composedNote = [
      newFlock.note ? newFlock.note.trim() : "",
      newFlock.avg_weight_g ? `ওজন: ${String(newFlock.avg_weight_g).replace(/g$/i, "").trim()}g` : "",
      newFlock.daily_feed_g ? `খাবার: ${newFlock.daily_feed_g}g/দিন` : "",
      newFlock.unit_price ? `দর: ${newFlock.unit_price}` : "",
      newFlock.payment_method ? `মাধ্যম: ${newFlock.payment_method}` : "",
      newFlock.supplier_id ? `সাপ্লায়ার: ${newFlock.supplier_id}` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    try {
      setAdding(true);
      const url = editingFlock ? `/api/egg/flocks/${editingFlock.id}` : "/api/egg/flocks";
      const method = editingFlock ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shed_name: newFlock.shed_name,
          breed: newFlock.breed,
          flock_purpose: newFlock.flock_purpose,
          initial_chicks_count: Number(newFlock.initial_chicks_count),
          housing_date: newFlock.housing_date,
          supplier_id: !editingFlock && newFlock.supplier_id ? Number(newFlock.supplier_id) : undefined,
          unit_price: Number(newFlock.unit_price || 0),
          sell_price_per_bird: Number(newFlock.sell_price_per_bird || newFlock.unit_price || 0),
          paid_amount: Number(newFlock.paid_amount || 0),
          payment_method: newFlock.payment_method,
          note: composedNote,
        }),
      });

      const json = await res.json();
      if (json.status === "success") {
        toast.success(
          editingFlock
            ? "মুরগির শেড ও ফ্লকের তথ্য সফলভাবে আপডেট হয়েছে!"
            : "নতুন মুরগির বাচ্চা ও শেড সফলভাবে যুক্ত হয়েছে!",
          "সফল"
        );
        setIsAddModalOpen(false);
        setEditingFlock(null);
        loadData();
      } else {
        toast.error(json.message || "সংরক্ষণ করতে ব্যর্থ হয়েছে", "ত্রুটি");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার এরর", "ত্রুটি");
    } finally {
      setAdding(false);
    }
  };

  // Handle Mortality Submit
  const handleMortalitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFlock || !mortalityCount || Number(mortalityCount) <= 0) {
      toast.error("সঠিক মৃত্যুর সংখ্যা প্রদান করুন", "ত্রুটি");
      return;
    }

    try {
      setSavingMortality(true);
      const res = await fetch("/api/egg/flocks/mortality", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flock_id: selectedFlock.id,
          mortality_count: Number(mortalityCount),
          reason: mortalityReason,
          date: mortalityDate,
        }),
      });

      const json = await res.json();
      if (json.status === "success") {
        toast.success("মুরগির মৃত্যুর হিসাব সফলভাবে সংরক্ষিত হয়েছে!", "সফল");
        setIsMortalityModalOpen(false);
        setSelectedFlock(null);
        setMortalityCount("");
        loadData();
      } else {
        toast.error(json.message || "সংরক্ষণ ব্যর্থ হয়েছে", "ত্রুটি");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার এরর", "ত্রুটি");
    } finally {
      setSavingMortality(false);
    }
  };

  if (loading && flocks.length === 0) {

    return <PageSkeleton />;

  }

  return (
    <div className="space-y-4">
      {/* 1. Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <Egg className="w-6 h-6 text-[#166534]" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white m-0 leading-tight">
              ১ দিনের বাচ্চা ক্রয়-বিক্রয় ও নিজস্ব লেয়ার খামার (Chicks &amp; Own Farm)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              হ্যাচারি থেকে বাচ্চা মুরগি ক্রয়-বিক্রয় এবং নিজস্ব ৩,০০০+ ডিম পাড়া মুরগির শেড ব্যবস্থাপনা
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            setEditingFlock(null);
            setNewFlock({
              shed_name: "",
              flock_code: "",
              breed: "",
              flock_purpose: "CHICK_TRADING",
              initial_chicks_count: "",
              housing_date: new Date().toISOString().split("T")[0],
              avg_weight_g: "",
              daily_feed_g: "120",
              supplier_id: "",
              unit_price: "",
              sell_price_per_bird: "",
              paid_amount: "",
              payment_method: "Cash",
              note: "",
            });
            setIsAddModalOpen(true);
          }}
          className="h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>নতুন মুরগি / বাচ্চা যুক্ত করুন</span>
        </button>
      </div>

      {/* 2. KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {/* Total Live Birds */}
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>বর্তমান জীবন্ত মুরগি</span>
            <Boxes className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-xl font-black text-[#166534] dark:text-emerald-400 mt-1">
            {totalLiveBirds.toLocaleString("en-US")} টি
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">সবগুলো শেড মিলিয়ে লাইভ স্টক</div>
        </div>

        {/* Total Chicks Added */}
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>সর্বমোট বাচ্চা যুক্ত</span>
            <Home className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-xl font-black text-sky-700 dark:text-sky-400 mt-1">
            {totalInitialChicks.toLocaleString("en-US")} পিস
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">প্রারম্ভিক বাচ্চা স্টক</div>
        </div>

        {/* Daily Feed Requirement (120g/bird/day) */}
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>দৈনিক খাবার চাহিদা</span>
            <Utensils className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1">
            {dailyFeedKg.toLocaleString("en-US")} কেজি
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">প্রাপ্তবয়স্ক ১২০ গ্রাম/দিন অনুপাতে</div>
        </div>

        {/* Total Mortality */}
        <div className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-bold">
            <span>মারা গেছে (Mortality)</span>
            <HeartCrack className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1">
            {totalMortality.toLocaleString("en-US")} টি
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            হার: {totalInitialChicks > 0 ? ((totalMortality / totalInitialChicks) * 100).toFixed(1) : 0}%
          </div>
        </div>
      </div>

      {/* 3. Search & Filters Bar */}
      <div className="bg-white dark:bg-[#0f172a] p-3 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <input
              type="text"
              placeholder="শেডের নাম, ব্যাচ বা জাত দিয়ে খুঁজুন..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-[38px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 font-medium"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          </div>

          <StageAgeDropdown
            domain="POULTRY"
            onUpdated={loadData}
            triggerClassName="h-[38px]"
          />

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => {
                setStockFilter("ALL");
                setCurrentPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                stockFilter === "ALL"
                  ? "bg-[#166534] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700"
              }`}
            >
              সব শেড ({flocks.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setStockFilter("CHICK_TRADING");
                setCurrentPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                stockFilter === "CHICK_TRADING"
                  ? "bg-[#1e3a5f] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700"
              }`}
            >
              🐥 বাচ্চা বিক্রয় স্টক ({flocks.filter((f) => f.flock_purpose === "CHICK_TRADING").length})
            </button>
            <button
              type="button"
              onClick={() => {
                setStockFilter("OWN_LAYER");
                setCurrentPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                stockFilter === "OWN_LAYER"
                  ? "bg-[#1e3a5f] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700"
              }`}
            >
              🏠 নিজস্ব লেয়ার খামার ({flocks.filter((f) => f.flock_purpose !== "CHICK_TRADING").length})
            </button>
          </div>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
          মোট সক্রিয় শেড/ফ্লক: <strong className="text-slate-800 dark:text-white">{filteredFlocks.length} টি</strong>
        </div>
      </div>

      {/* 4. Desktop Flock Table */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
        {/* Desktop View: Full Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="table-header-brand bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] text-white font-bold">
                <th className="p-[10px] text-center w-12">ক্র: নং</th>
                <th className="p-[10px]">শেডের নাম ও ব্যাচ কোড</th>
                <th className="p-[10px] text-center">বাচ্চা এন্ট্রি</th>
                <th className="p-[10px] text-center">বাচ্চা মুরগি</th>
                <th className="p-[10px] text-center">মাঝারি মুরগি</th>
                <th className="p-[10px] text-center">বড় মুরগি</th>
                <th className="p-[10px] text-center">বর্তমান মুরগি</th>
                <th className="p-[10px] text-center">বয়স</th>
                <th className="p-[10px] text-center">দৈনিক খাবার</th>
                <th className="p-[10px] text-center">মারা গেছে</th>
                <th className="p-[10px] text-center">স্ট্যাটাস</th>
                <th className="p-[10px] text-center w-28">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={12} className="p-[10px] py-10 text-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                    <span>মুরগির শেড ডাটা লোড হচ্ছে...</span>
                  </td>
                </tr>
              ) : filteredFlocks.length === 0 ? (
                <tr>
                  <td colSpan={12} className="p-[10px] py-10 text-center text-slate-400 font-bold">
                    কোনো মুরগির শেড পাওয়া যায়নি। &quot;নতুন মুরগি / বাচ্চা যুক্ত করুন&quot; বাটনে ক্লিক করুন।
                  </td>
                </tr>
              ) : (
                filteredFlocks
                  .slice((currentPage - 1) * pageSize, (currentPage - 1) * pageSize + pageSize)
                  .map((flock, idx) => {
                    const feedRateG = flock.daily_feed_rate_g || 120;
                    const flockDailyFeedKg = Math.round(((flock.current_birds || 0) * feedRateG) / 1000);
                    const totalDays = flock.age_total_days ?? flock.age_days ?? 0;
                    const liveBirds = Number(flock.current_birds ?? flock.current_birds_count ?? 0);
                    const stage = flock.age_stage || (totalDays >= 120 ? 3 : totalDays >= 45 ? 2 : 1);
                    const chickBirds = flock.chick_birds ?? (stage === 1 ? liveBirds : 0);
                    const mediumBirds = flock.medium_birds ?? (stage === 2 ? liveBirds : 0);
                    const adultBirds = flock.adult_birds ?? (stage === 3 ? liveBirds : 0);
                    const soldMedium = Number(flock.sold_medium_birds ?? 0);
                    const soldLarge = Number(flock.sold_large_birds ?? 0);
                    const soldTotal = Number(flock.sold_total_birds ?? soldMedium + soldLarge);
                    const stageLabel =
                      flock.age_stage_label ||
                      (stage === 3
                        ? "৩য় ধাপ (বড় মুরগি)"
                        : stage === 2
                        ? "২য় ধাপ (মাঝারি)"
                        : "১ম ধাপ (বাচ্চা)");
                    const weightDisplay =
                      flock.avg_weight_display ||
                      (stage === 3 ? "১.৬০ কেজি" : stage === 2 ? "৮৫০ গ্রাম" : "৫০ গ্রাম");
                    const rawInitW = (flock.init_weight_input || "").trim();
                    const initialWeightDisplay = (() => {
                      if (!rawInitW) return "45 গ্রাম";
                      if (/^\d+(\.\d+)?$/.test(rawInitW)) {
                        const n = parseFloat(rawInitW);
                        return n >= 1000 ? `${(n / 1000).toFixed(2)} কেজি` : `${n} গ্রাম`;
                      }
                      return rawInitW;
                    })();
                    const actualIdx = (currentPage - 1) * pageSize + idx;

                    return (
                      <tr key={flock.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="p-[10px] text-center font-bold text-slate-400">
                          {actualIdx + 1}
                        </td>
                        <td className="p-[10px]">
                          <div className="font-bold text-slate-900 dark:text-slate-100 text-xs break-words">
                            {flock.shed_name}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono font-medium">
                              {flock.flock_code}
                            </span>
                            <span className="text-[10px] text-slate-300 dark:text-slate-700">•</span>
                            <span className="whitespace-nowrap inline-flex items-center shrink-0 gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 text-[10.5px] font-bold shadow-2xs">
                              📅 আগমন: {flock.housing_date || "—"}
                            </span>
                          </div>
                          <div className="mt-1">
                            <span className="whitespace-nowrap inline-flex items-center shrink-0 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10.5px] font-bold">
                              জাত: {flock.breed}
                            </span>
                          </div>
                        </td>
                        <td className="p-[10px] text-center whitespace-nowrap">
                          <div className="font-semibold text-slate-700 dark:text-slate-200">
                            {Number(flock.initial_chicks_count || flock.current_birds || 0).toLocaleString("en-US")} পিস
                          </div>
                          <div className="text-[10px] text-slate-400 font-semibold mt-0.5">
                            গড় ওজন: {initialWeightDisplay}
                          </div>
                        </td>
                        <td className="p-[10px] text-center whitespace-nowrap">
                          <div className="font-bold text-amber-600 dark:text-amber-400">
                            {chickBirds > 0 ? `${chickBirds.toLocaleString("en-US")} টি` : "0"}
                          </div>
                          {chickBirds > 0 && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
                              গড় ওজন: {weightDisplay}
                            </div>
                          )}
                        </td>
                        <td className="p-[10px] text-center whitespace-nowrap">
                          <div className="font-bold text-sky-700 dark:text-sky-400">
                            {mediumBirds > 0 ? `${mediumBirds.toLocaleString("en-US")} টি` : "0"}
                          </div>
                          {mediumBirds > 0 && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
                              গড় ওজন: {weightDisplay}
                            </div>
                          )}
                          {(soldMedium > 0 || mediumBirds > 0) && (
                            <div className={`text-[10px] font-bold mt-0.5 ${soldMedium > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400"}`}>
                              বিক্রি: {soldMedium.toLocaleString("en-US")} টি
                            </div>
                          )}
                        </td>
                        <td className="p-[10px] text-center whitespace-nowrap">
                          <div className="font-bold text-orange-600 dark:text-orange-400">
                            {adultBirds > 0 ? `${adultBirds.toLocaleString("en-US")} টি` : "0"}
                          </div>
                          {adultBirds > 0 && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
                              গড় ওজন: {weightDisplay}
                            </div>
                          )}
                          {(soldLarge > 0 || adultBirds > 0) && (
                            <div className={`text-[10px] font-bold mt-0.5 ${soldLarge > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400"}`}>
                              বিক্রি: {soldLarge.toLocaleString("en-US")} টি
                            </div>
                          )}
                        </td>
                        <td className="p-[10px] text-center whitespace-nowrap">
                          <div className="font-black text-emerald-700 dark:text-emerald-400 text-sm">
                            {liveBirds.toLocaleString("en-US")}
                          </div>
                          <div className={`text-[10px] font-bold mt-0.5 ${soldTotal > 0 ? "text-sky-600 dark:text-sky-400" : "text-slate-400"}`}>
                            মোট বিক্রি: {soldTotal.toLocaleString("en-US")} টি
                          </div>
                        </td>
                        <td className="p-[10px] text-center whitespace-nowrap">
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {flock.age_display || `${totalDays} দিন`}
                          </span>
                          <div className="text-[10px] text-slate-400 font-semibold">
                            {stageLabel}
                          </div>
                        </td>
                        <td className="p-[10px] text-center whitespace-nowrap">
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            {flockDailyFeedKg} কেজি
                          </span>
                          <div className="text-[10px] text-slate-400">{feedRateG} গ্রাম/মুরগি/দিন</div>
                        </td>
                        <td className="p-[10px] text-center whitespace-nowrap">
                          <span className="font-bold text-rose-600 dark:text-rose-400">
                            {(flock.mortality_count || 0).toLocaleString("en-US")} টি
                          </span>
                          <div className="text-[10px] text-slate-400">
                            {flock.mortality_rate_percent?.toFixed(1) || 0}%
                          </div>
                        </td>
                        <td className="p-[10px] text-center">
                          <span className="whitespace-nowrap inline-flex items-center shrink-0 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                            {flock.status || "ACTIVE"}
                          </span>
                        </td>
                        <td className="p-[10px] text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditFlock(flock)}
                              className="w-7 h-7 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 flex items-center justify-center transition-colors cursor-pointer"
                              title="শেড তথ্য সম্পাদনা করুন"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteFlock(flock)}
                              className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 flex items-center justify-center transition-colors cursor-pointer"
                              title="শেড মুছে ফেলুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedFlock(flock);
                                setMortalityCount("");
                                setIsMortalityModalOpen(true);
                              }}
                              className="h-7 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                              title="মুরগির মৃত্যু এন্ট্রি করুন"
                            >
                              <HeartCrack className="w-3.5 h-3.5" />
                              <span>মৃত্যু</span>
                            </button>
                            {stage >= 2 && (
                              <button
                                type="button"
                                onClick={() => router.push("/sales-portal?tab=POULTRY")}
                                className="h-7 px-2 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer shadow-xs whitespace-nowrap"
                                title="বিক্রয় পোর্টালে মুরগি বিক্রি করুন"
                              >
                                <ShoppingCart className="w-3 h-3" />
                                <span>বিক্রি</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
              )}
            </tbody>
            {!loading && filteredFlocks.length > 0 && (() => {
              const totals = filteredFlocks.reduce(
                (acc, f) => {
                  const feedRateG = f.daily_feed_rate_g || 120;
                  const live = Number(f.current_birds ?? f.current_birds_count ?? 0);
                  const totalDays = f.age_total_days ?? f.age_days ?? 0;
                  const stage = f.age_stage || (totalDays >= 120 ? 3 : totalDays >= 45 ? 2 : 1);
                  const chick = f.chick_birds ?? (stage === 1 ? live : 0);
                  const medium = f.medium_birds ?? (stage === 2 ? live : 0);
                  const adult = f.adult_birds ?? (stage === 3 ? live : 0);
                  const soldM = Number(f.sold_medium_birds ?? 0);
                  const soldL = Number(f.sold_large_birds ?? 0);
                  const soldT = Number(f.sold_total_birds ?? soldM + soldL);
                  const initial = Number(f.initial_chicks_count || f.current_birds || 0);
                  const feedKg = Math.round(((f.current_birds || 0) * feedRateG) / 1000);
                  const mort = Number(f.mortality_count || 0);

                  acc.initial += initial;
                  acc.chick += chick;
                  acc.medium += medium;
                  acc.adult += adult;
                  acc.soldMedium += soldM;
                  acc.soldLarge += soldL;
                  acc.soldTotal += soldT;
                  acc.live += live;
                  acc.feedKg += feedKg;
                  acc.mortality += mort;
                  return acc;
                },
                {
                  initial: 0,
                  chick: 0,
                  medium: 0,
                  adult: 0,
                  soldMedium: 0,
                  soldLarge: 0,
                  soldTotal: 0,
                  live: 0,
                  feedKg: 0,
                  mortality: 0,
                }
              );
              const mortPct = totals.initial > 0 ? ((totals.mortality / totals.initial) * 100).toFixed(1) : "0.0";

              return (
                <tfoot>
                  <tr className="bg-emerald-50/90 dark:bg-emerald-950/40 border-t-2 border-emerald-200 dark:border-emerald-800/70 font-extrabold text-xs">
                    <td colSpan={2} className="p-[10px] text-right text-[#166534] dark:text-emerald-400">
                      সর্বমোট ({filteredFlocks.length} টি শেড):
                    </td>
                    <td className="p-[10px] text-center whitespace-nowrap text-slate-800 dark:text-slate-100">
                      {totals.initial.toLocaleString("en-US")} পিস
                    </td>
                    <td className="p-[10px] text-center whitespace-nowrap text-amber-700 dark:text-amber-400">
                      {totals.chick > 0 ? `${totals.chick.toLocaleString("en-US")} টি` : "0"}
                    </td>
                    <td className="p-[10px] text-center whitespace-nowrap text-sky-700 dark:text-sky-400">
                      <div>{totals.medium > 0 ? `${totals.medium.toLocaleString("en-US")} টি` : "0"}</div>
                      {totals.soldMedium > 0 && (
                        <div className="text-[10px] text-rose-600 dark:text-rose-400 font-bold">
                          বিক্রি: {totals.soldMedium.toLocaleString("en-US")} টি
                        </div>
                      )}
                    </td>
                    <td className="p-[10px] text-center whitespace-nowrap text-orange-600 dark:text-orange-400">
                      <div>{totals.adult > 0 ? `${totals.adult.toLocaleString("en-US")} টি` : "0"}</div>
                      {totals.soldLarge > 0 && (
                        <div className="text-[10px] text-rose-600 dark:text-rose-400 font-bold">
                          বিক্রি: {totals.soldLarge.toLocaleString("en-US")} টি
                        </div>
                      )}
                    </td>
                    <td className="p-[10px] text-center whitespace-nowrap text-emerald-800 dark:text-emerald-400">
                      <div className="text-sm font-black">{totals.live.toLocaleString("en-US")} টি</div>
                      <div className="text-[10px] text-sky-700 dark:text-sky-400 font-bold">
                        মোট বিক্রি: {totals.soldTotal.toLocaleString("en-US")} টি
                      </div>
                    </td>
                    <td className="p-[10px] text-center text-slate-400">—</td>
                    <td className="p-[10px] text-center whitespace-nowrap text-amber-700 dark:text-amber-400">
                      {totals.feedKg.toLocaleString("en-US")} কেজি
                    </td>
                    <td className="p-[10px] text-center whitespace-nowrap text-rose-600 dark:text-rose-400">
                      <div>{totals.mortality.toLocaleString("en-US")} টি</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">{mortPct}%</div>
                    </td>
                    <td colSpan={2} className="p-[10px] text-center text-slate-400">—</td>
                  </tr>
                </tfoot>
              );
            })()}
          </table>
        </div>

        {/* Mobile View: Compact Box Cards */}
        <div className="md:hidden space-y-2.5 p-3">
          {loading ? (
            <div className="p-8 text-center text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
              <span>মুরগির শেড ডাটা লোড হচ্ছে...</span>
            </div>
          ) : filteredFlocks.length === 0 ? (
            <div className="p-8 text-center text-slate-400 font-bold">
              কোনো মুরগির শেড পাওয়া যায়নি।
            </div>
          ) : (
            filteredFlocks
              .slice((currentPage - 1) * pageSize, (currentPage - 1) * pageSize + pageSize)
              .map((flock) => {
                const flockDailyFeedKg = Math.round(((flock.current_birds || 0) * 120) / 1000);
                const isAdult = (flock.age_days || 0) >= 120;

                return (
                  <div
                    key={flock.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2 shadow-2xs"
                  >
                    {/* Header: Shed Name & Code + Breed & Action Icon Only */}
                    <div className="flex items-start justify-between gap-2 border-b border-slate-200/60 dark:border-slate-700/60 pb-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-900 dark:text-slate-100 text-xs flex items-center gap-1.5">
                          <Home className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span className="truncate">{flock.shed_name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[10px] text-slate-400 font-mono">
                          <span>{flock.flock_code}</span>
                          <span>•</span>
                          <span>আগমন: {flock.housing_date || "—"}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold">
                          {flock.breed}
                        </span>
                        {/* Action buttons: Icon only! */}
                        <button
                          type="button"
                          onClick={() => handleOpenEditFlock(flock)}
                          className="w-7 h-7 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 flex items-center justify-center transition-colors cursor-pointer"
                          title="সম্পাদনা করুন"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteFlock(flock)}
                          className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 flex items-center justify-center transition-colors cursor-pointer"
                          title="শেড মুছে ফেলুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFlock(flock);
                            setMortalityCount("");
                            setIsMortalityModalOpen(true);
                          }}
                          className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 flex items-center justify-center transition-colors cursor-pointer"
                          title="মুরগির মৃত্যু এন্ট্রি করুন"
                        >
                          <HeartCrack className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Compact Key-Value Rows (Left & Right) */}
                    <div className="space-y-1.5 text-xs pt-1">
                      {/* Row 1: বর্তমান মুরগি (Left) & বয়স ও ধরণ (Right) */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">বর্তমান মুরগি:</span>
                          <span className="font-black text-emerald-700 dark:text-emerald-400 whitespace-nowrap text-xs">
                            {Number(flock.current_birds ?? flock.current_birds_count ?? 0).toLocaleString("en-US")} টি
                          </span>
                          <span className="text-[10px] text-slate-400 truncate">
                            (এন্ট্রি: {Number(flock.initial_chicks_count || flock.current_birds || 0).toLocaleString("en-US")})
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 text-right">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">বয়স:</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap text-xs">
                            {flock.age_display || `${flock.age_days || 0} দিন`}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            ({isAdult ? "প্রাপ্তবয়স্ক" : "বাচ্চা"})
                          </span>
                        </div>
                      </div>

                      {/* Row 2: দৈনিক খাবার (Left) & মৃত্যু (Right) */}
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">দৈনিক খাবার:</span>
                          <span className="font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap text-xs">
                            {flockDailyFeedKg} কেজি
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-right">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">মৃত্যু:</span>
                          <span className="font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap text-xs">
                            {(flock.mortality_count || 0).toLocaleString("en-US")} টি
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
          )}
        </div>

        {/* Pagination Controls Desktop & Mobile */}
        <Pagination
          currentPage={currentPage}
          totalItems={filteredFlocks.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[20, 50, 100, 200, 500]}
        />
      </div>

      {/* 5. MODAL: ADD NEW CHICKS / FLOCK */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[92vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Egg className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold tracking-wide uppercase m-0 text-white">
                  {editingFlock
                    ? "মুরগি / বাচ্চা এন্ট্রি সম্পাদনা (Edit Chicks / Shed)"
                    : "নতুন মুরগি / বাচ্চা এন্ট্রি (Add Chicks to Shed)"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingFlock(null);
                }}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddFlockSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-5 space-y-3.5 flex-1 min-h-0 overflow-y-auto">
              {/* Purpose Selector: Day-Old Chicks Trading vs Own Layer Farm */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setNewFlock((p) => ({ ...p, flock_purpose: "CHICK_TRADING" }))}
                  className={`p-2.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                    newFlock.flock_purpose === "CHICK_TRADING"
                      ? "bg-amber-50 border-amber-500 text-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  🐥 বাচ্চা মুরগি ক্রয়-বিক্রয় স্টক
                </button>
                <button
                  type="button"
                  onClick={() => setNewFlock((p) => ({ ...p, flock_purpose: "OWN_LAYER" }))}
                  className={`p-2.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                    newFlock.flock_purpose === "OWN_LAYER"
                      ? "bg-[#1e3a5f]/10 border-[#1e3a5f] text-[#1e3a5f] dark:bg-sky-950/40 dark:text-sky-300"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  🏠 নিজস্ব লেয়ার খামার (ডিম উৎপাদন)
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {/* Shed Name */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    শেডের নাম / নম্বর (Shed Name / No) <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <CustomSelect
                        options={allSheds}
                        value={newFlock.shed_name}
                        onChange={(val) => setNewFlock({ ...newFlock, shed_name: String(val) })}
                        placeholder="শেড নির্বাচন করুন..."
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAddShedModalOpen(true)}
                      className="h-[42px] w-[42px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-xs transition-colors"
                      title="নতুন শেড যোগ করুন"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Breed / Type */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    মুরগির জাত / প্রকার (Breed / Type) <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <CustomSelect
                        options={allBreeds}
                        value={newFlock.breed}
                        onChange={(val) => setNewFlock({ ...newFlock, breed: String(val) })}
                        placeholder="জাত / প্রকার নির্বাচন করুন..."
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAddBreedModalOpen(true)}
                      className="h-[42px] w-[42px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-xs transition-colors"
                      title="নতুন জাত যোগ করুন"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Initial Chicks Count */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    বাচ্চার সংখ্যা (Initial Chicks Count) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="যেমন: ২০০০"
                    value={newFlock.initial_chicks_count}
                    onChange={(e) => setNewFlock({ ...newFlock, initial_chicks_count: e.target.value })}
                    className="w-full h-[42px] px-3 text-base bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-emerald-700 font-black focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                {/* Housing Date */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    আগমনের তারিখ (Housing Date) <span className="text-red-500">*</span>
                  </label>
                  <CustomDatePicker
                    value={newFlock.housing_date}
                    onChange={(d) => setNewFlock({ ...newFlock, housing_date: d })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Chick Weight */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    বাচ্চার গড় ওজন (Avg Weight)
                  </label>
                  <input
                    type="text"
                    placeholder="যেমন: ৪৫ গ্রাম বা ১.২ কেজি"
                    value={newFlock.avg_weight_g}
                    onChange={(e) => setNewFlock({ ...newFlock, avg_weight_g: e.target.value })}
                    className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                {/* Daily Feed Intake */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    দৈনিক খাবার বরাদ্দ (Daily Feed - g/day)
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="200"
                    placeholder="যেমন: ১২০"
                    value={newFlock.daily_feed_g}
                    onChange={(e) => setNewFlock({ ...newFlock, daily_feed_g: e.target.value })}
                    className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-bold text-amber-600 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <span className="text-[10px] text-slate-400">প্রাপ্তবয়স্ক মুরগির আদর্শ ১২০ গ্রাম/দিন</span>
                </div>
              </div>

              {/* Supplier (Optional) */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  সরবরাহকারী / হ্যাচারি (Supplier / Hatchery - ঐচ্ছিক)
                </label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <CustomSelect
                      options={[
                        { value: "", label: "নিজস্ব সংগ্রহ / কোনো সরবরাহকারী নয়" },
                        ...suppliers.map((s) => ({ value: String(s.id), label: s.name })),
                      ]}
                      value={newFlock.supplier_id}
                      onChange={(val) => setNewFlock({ ...newFlock, supplier_id: String(val) })}
                      placeholder="সরবরাহকারী নির্বাচন করুন..."
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddSupplierModalOpen(true)}
                    className="h-[42px] w-[42px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-xs transition-colors"
                    title="নতুন সরবরাহকারী যোগ করুন"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Price & Payment */}
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    ক্রয়মূল্য (৳/পিস)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="যেমন: ৪৮.০০"
                    value={newFlock.unit_price}
                    onChange={(e) => setNewFlock({ ...newFlock, unit_price: e.target.value })}
                    className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-bold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    বিক্রয়মূল্য (৳/পিস)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="যেমন: ৫৮.০০"
                    value={newFlock.sell_price_per_bird}
                    onChange={(e) => setNewFlock({ ...newFlock, sell_price_per_bird: e.target.value })}
                    className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-emerald-700 dark:text-emerald-400 font-bold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    পরিশোধ মাধ্যম
                  </label>
                  <CustomSelect
                    options={[
                      { value: "Cash", label: "ক্যাশ / নগদ ড্রয়ার (Cash)" },
                      { value: "Bank", label: "ব্যাংক হিসাব (Bank)" },
                      { value: "bKash", label: "বিকাশ (bKash)" },
                      { value: "Nagad", label: "নগদ (Nagad)" },
                    ]}
                    value={newFlock.payment_method}
                    onChange={(val) => setNewFlock({ ...newFlock, payment_method: String(val) })}
                    placeholder="পেমেন্ট মাধ্যম..."
                  />
                </div>
              </div>

              {/* Note */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  বিশেষ মন্তব্য / বিবরণ (Note / Remarks)
                </label>
                <textarea
                  rows={2}
                  placeholder="যেমন: হ্যাচারি ভাউচার #৮৮২, প্রথম দিনের ভ্যাকসিন সম্পন্ন"
                  value={newFlock.note}
                  onChange={(e) => setNewFlock({ ...newFlock, note: e.target.value })}
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              </div>

              <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-[#cbd5e1] dark:border-[#334155] flex justify-end gap-2.5 z-10">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setEditingFlock(null);
                  }}
                  disabled={adding}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল (Cancel)
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  {adding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {editingFlock
                      ? "পরিবর্তন সংরক্ষণ করুন (Update)"
                      : "বাচ্চা এন্ট্রি সংরক্ষণ করুন (Save)"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. MODAL: RECORD MORTALITY */}
      {isMortalityModalOpen && selectedFlock && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[90vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <HeartCrack className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold tracking-wide uppercase m-0 text-white">
                  মৃত মুরগির হিসাব এন্ট্রি (Mortality Record)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsMortalityModalOpen(false)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleMortalitySubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-5 space-y-3.5 flex-1 min-h-0 overflow-y-auto">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  {selectedFlock.shed_name} ({selectedFlock.breed})
                </div>
                <div className="text-slate-500 mt-0.5">
                  বর্তমান লাইভ মুরগি: <strong className="text-emerald-700">{selectedFlock.current_birds} টি</strong>
                </div>
              </div>

              {/* Dead Count */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  মৃত মুরগির সংখ্যা (Dead Count - pcs) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  max={selectedFlock.current_birds}
                  required
                  placeholder="যেমন: ৫"
                  value={mortalityCount}
                  onChange={(e) => setMortalityCount(e.target.value)}
                  className="w-full h-[42px] px-3 text-base bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-rose-600 font-black focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              {/* Date */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  মৃত্যুর তারিখ (Date of Mortality) <span className="text-red-500">*</span>
                </label>
                <CustomDatePicker
                  value={mortalityDate}
                  onChange={(d) => setMortalityDate(d)}
                />
              </div>

              {/* Reason */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  মৃত্যুর কারণ / লক্ষণ (Cause of Death / Symptoms)
                </label>
                <input
                  type="text"
                  placeholder="যেমন: অতিরিক্ত গরম, স্বাভাবিক দুর্বলতা, ব্রুডিংজনিত সমস্যা"
                  value={mortalityReason}
                  onChange={(e) => setMortalityReason(e.target.value)}
                  className="w-full h-[42px] px-3 text-xs bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              </div>

              <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-[#cbd5e1] dark:border-[#334155] flex justify-end gap-2.5 z-10">
                <button
                  type="button"
                  onClick={() => setIsMortalityModalOpen(false)}
                  disabled={savingMortality}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল (Cancel)
                </button>
                <button
                  type="submit"
                  disabled={savingMortality}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  {savingMortality && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>মৃত্যু রেকর্ড সংরক্ষণ করুন (Save)</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Add New Shed Modal */}
      {isAddShedModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] flex flex-col">
            <div className="bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Home className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold tracking-wide uppercase m-0 text-white">
                  নতুন শেড যোগ করুন (Add Shed)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddShedModalOpen(false)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNewShed} className="flex flex-col">
              <div className="p-5 space-y-3 text-xs">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    শেডের নাম / নম্বর <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="যেমন: শেড ৪, ব্রয়লার শেড ২"
                    value={newShedInput}
                    onChange={(e) => setNewShedInput(e.target.value)}
                    className="w-full h-[42px] px-3 bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAddShedModalOpen(false)}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <span>শেড সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Breed Modal */}
      {isAddBreedModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] flex flex-col">
            <div className="bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold tracking-wide uppercase m-0 text-white">
                  নতুন মুরগির জাত যোগ (Add Breed)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddBreedModalOpen(false)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNewBreed} className="flex flex-col">
              <div className="p-5 space-y-3 text-xs">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    মুরগির জাত / প্রকারের নাম <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="যেমন: সোনালী সুপার, হাই-লাইন সাদা"
                    value={newBreedInput}
                    onChange={(e) => setNewBreedInput(e.target.value)}
                    className="w-full h-[42px] px-3 bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAddBreedModalOpen(false)}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <span>জাত সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add New Supplier Modal (Same as Suppliers Page) */}
      {isAddSupplierModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[90vh] flex flex-col">
            <div className="modal-header-brand bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold tracking-wide uppercase m-0 text-white">
                  নতুন সরবরাহকারী যোগ (ADD NEW SUPPLIER)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddSupplierModalOpen(false)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickSupplier} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-5 space-y-3.5 flex-1 min-h-0 overflow-y-auto text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      সরবরাহকারীর নাম (Supplier Name) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Md. Shahidul Islam"
                      value={quickSupplierForm.name}
                      onChange={(e) =>
                        setQuickSupplierForm({ ...quickSupplierForm, name: e.target.value })
                      }
                      className="w-full h-[42px] px-3 bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      কোম্পানি / প্রতিষ্ঠান (Company) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. RFL Hardware Ltd"
                      value={quickSupplierForm.company}
                      onChange={(e) =>
                        setQuickSupplierForm({ ...quickSupplierForm, company: e.target.value })
                      }
                      className="w-full h-[42px] px-3 bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      মোবাইল নম্বর (Mobile Phone) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="017xxxxxxxx"
                      value={quickSupplierForm.mobile}
                      onChange={(e) =>
                        setQuickSupplierForm({ ...quickSupplierForm, mobile: e.target.value })
                      }
                      className="w-full h-[42px] px-3 bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      পূর্বের প্রদেয় বকেয়া (Payable Due ৳)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="0"
                      value={quickSupplierForm.purchase_payable_amount}
                      onChange={(e) =>
                        setQuickSupplierForm({
                          ...quickSupplierForm,
                          purchase_payable_amount: e.target.value,
                        })
                      }
                      className="w-full h-[42px] px-3 bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    ঠিকানা / গুদাম অবস্থান (Address)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Tejgaon I/A, Dhaka"
                    value={quickSupplierForm.address}
                    onChange={(e) =>
                      setQuickSupplierForm({ ...quickSupplierForm, address: e.target.value })
                    }
                    className="w-full h-[42px] px-3 bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    ইমেইল এড্রেস (ঐচ্ছিক)
                  </label>
                  <input
                    type="email"
                    placeholder="supplier@company.com"
                    value={quickSupplierForm.email}
                    onChange={(e) =>
                      setQuickSupplierForm({ ...quickSupplierForm, email: e.target.value })
                    }
                    className="w-full h-[42px] px-3 bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 z-10">
                <button
                  type="button"
                  disabled={savingQuickSupplier}
                  onClick={() => setIsAddSupplierModalOpen(false)}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingQuickSupplier}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#14532d] via-[#166534] to-[#15803d] hover:from-[#0f3d21] hover:to-[#14532d] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  {savingQuickSupplier && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>সরবরাহকারী সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Flock Confirm Modal */}
      <DeleteConfirmModal
        isOpen={Boolean(deleteFlock)}
        onClose={() => setDeleteFlock(null)}
        onConfirm={confirmDeleteFlock}
        recordIdentifier={deleteFlock?.shed_name}
        title="শেড মুছে ফেলার নিশ্চিতকরণ"
        warningMessage={`আপনি কি নিশ্চিত যে শেড "${deleteFlock?.shed_name}" (${deleteFlock?.breed}) মুছে ফেলতে চান?`}
        isLoading={isDeletingFlock}
      />
    </div>
  );
}

