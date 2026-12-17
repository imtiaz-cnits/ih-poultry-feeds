"use client";
import { BrandPrintLogo } from "@/components/brand-print-logo";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  Boxes,
  Plus,
  Search,
  Calendar,
  Clock,
  Send,
  RotateCcw,
  Package,
  TrendingUp,
  FileSpreadsheet,
  AlertCircle,
  X,
  Loader2,
  CheckCircle2,
  Layers,
  Fish,
  Egg,
  Eye,
  Trash2,
  Pencil,
  Printer,
  Utensils,
  ArrowRightLeft,
} from "lucide-react";
import { formatBdCurrency } from "@/lib/utils";
import { Pagination , PageSkeleton } from "@/components/ui";
import { CustomDatePicker, CustomSelect, useToast } from "@/components/ui";
import { SupplierModal, SupplierData } from "@/components/suppliers/supplier-modal";

interface FeedProduct {
  id: number;
  product_name: string;
  product_code?: string;
  quantity: number;
  cost_price: number;
  sell_price?: number;
  stock_value?: number;
  unit_name?: string;
  category_name?: string;
  bag_weight_kg: number;
  target_type: string;
}

interface InternalIssue {
  id: number;
  issue_no: string;
  product_name?: string;
  destination: string;
  destination_type: string;
  bags: number;
  total_kg: number;
  unit_cost_per_kg: number;
  total_cost: number;
  date: string;
  feeding_time?: string;
  supplier_id?: number | null;
  note?: string;
}

interface FeedPurchaseItem {
  id: number;
  purchase_id: string;
  date: string;
  bought_bags: number;
  bag_weight_kg: number;
  cost_price: number;
  total_bill: number;
  paid_amount: number;
  payment_method: string;
  note: string;
}

interface FeedStockEntry {
  id: number;
  purchase_id: string;
  date: string;
  supplier_id: number;
  supplier_name: string;
  supplier_company?: string;
  supplier_mobile?: string;
  product_id: number;
  product_name: string;
  target_type: "POULTRY" | "FISH" | string;
  bag_weight_kg: number;
  bought_bags: number;
  bought_kg: number;
  issued_bags?: number;
  remaining_bags: number;
  remaining_kg: number;
  cost_price: number;
  cost_per_kg: number;
  total_bill: number;
  paid_amount: number;
  due_amount: number;
  payment_method?: string;
  note?: string;
  purchase_count?: number;
  purchases_list?: FeedPurchaseItem[];
}

interface FeedReport {
  summary: {
    total_purchased_bags: number;
    total_purchased_cost: number;
    total_sold_bags: number;
    total_sales_revenue: number;
    cogs_external_sales: number;
    gross_profit: number;
    total_internally_issued_bags: number;
    total_internally_issued_cost: number;
    expected_inventory_bags: number;
  };
  recent_internal_issues: InternalIssue[];
  feed_products?: FeedProduct[];
  feed_stock_entries?: FeedStockEntry[];
}

export default function FeedTradingPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<FeedReport | null>(null);
  const [activeTab, setActiveTab] = useState<"stocks" | "history" | "schedule">("stocks");
  const [searchTerm, setSearchTerm] = useState("");
  const [feedCategoryFilter, setFeedCategoryFilter] = useState<"ALL" | "FISH" | "POULTRY">("ALL");
  const [issuesPage, setIssuesPage] = useState(1);
  const [issuesPageSize, setIssuesPageSize] = useState(20);
  const [stocksPage, setStocksPage] = useState(1);
  const [stocksPageSize, setStocksPageSize] = useState(20);

  useEffect(() => {
    setIssuesPage(1);
    setStocksPage(1);
  }, [searchTerm, feedCategoryFilter]);

  // Modal State (Record Feeding)
  const [isFeedingModalOpen, setIsFeedingModalOpen] = useState(false);
  const [feedingSubmitting, setFeedingSubmitting] = useState(false);
  const [feedingProductId, setFeedingProductId] = useState<number | "">("");
  const [feedingCategory, setFeedingCategory] = useState<"FISH" | "POULTRY">("POULTRY");
  const [feedingDestination, setFeedingDestination] = useState("");
  const [feedingDestinationId, setFeedingDestinationId] = useState<number | "">("");
  const [flocksList, setFlocksList] = useState<any[]>([]);
  const [feedingTime, setFeedingTime] = useState("সকাল (Morning)");
  const [feedingSupplierId, setFeedingSupplierId] = useState<number | null>(null);
  const [feedingSupplierName, setFeedingSupplierName] = useState<string>("");
  const [feedingUnit, setFeedingUnit] = useState<"kg" | "gram" | "bag" | "mon">("kg");
  const [feedingAmount, setFeedingAmount] = useState<string>("10");
  const [feedingDate, setFeedingDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [feedingNote, setFeedingNote] = useState("");

  // Add Feed Stock Modal State
  const [isAddStockModalOpen, setIsAddStockModalOpen] = useState(false);
  const [addStockSubmitting, setAddStockSubmitting] = useState(false);
  const [addStockCategory, setAddStockCategory] = useState<"POULTRY" | "FISH">("POULTRY");
  const [addStockProductId, setAddStockProductId] = useState<string>("");
  const [addStockSupplierId, setAddStockSupplierId] = useState<string>("");
  const [suppliersList, setSuppliersList] = useState<Array<{ id: number; name: string; company?: string; mobile?: string; purchase_payable_amount?: number }>>([]);
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
  const [supplierExcessCredit, setSupplierExcessCredit] = useState<{ taka: number; eggs: number }>({ taka: 0, eggs: 0 });
  const [addStockUnit, setAddStockUnit] = useState<"bag" | "kg" | "gram" | "mon">("bag");
  const [addStockAmount, setAddStockAmount] = useState<string>("10");
  const [addStockExtraKg, setAddStockExtraKg] = useState<string>("");
  const [addStockBagWeight, setAddStockBagWeight] = useState<string>("50");
  const [addStockCostPrice, setAddStockCostPrice] = useState<string>("3200");
  const [addStockPaidAmount, setAddStockPaidAmount] = useState<string>("0");
  const [addStockPaymentMethod, setAddStockPaymentMethod] = useState<string>("Cash");
  const [addStockAddToInventory, setAddStockAddToInventory] = useState<boolean>(true);
  const [addStockDate, setAddStockDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [addStockNote, setAddStockNote] = useState("");

  // Quick Add Feed Product Modal State (+ button beside Feed Product select — Req 10)
  const [isQuickFeedModalOpen, setIsQuickFeedModalOpen] = useState(false);
  const [quickFeedSubmitting, setQuickFeedSubmitting] = useState(false);
  const [quickFeedForm, setQuickFeedForm] = useState({
    product_name: "",
    category: "POULTRY" as "POULTRY" | "FISH",
    bag_weight_kg: "50",
    cost_price: "3100",
    sell_price: "3250",
  });

  // Action Modals State
  const [viewIssue, setViewIssue] = useState<InternalIssue | null>(null);
  const [deleteIssue, setDeleteIssue] = useState<InternalIssue | null>(null);
  const [editingIssue, setEditingIssue] = useState<InternalIssue | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Feed Stock Entry Edit / Delete State
  const [editingStockEntry, setEditingStockEntry] = useState<FeedStockEntry | null>(null);
  const [selectedEditPurchaseId, setSelectedEditPurchaseId] = useState<number>(0);
  const [deleteStockEntry, setDeleteStockEntry] = useState<FeedStockEntry | null>(null);
  const [selectedDeletePurchaseId, setSelectedDeletePurchaseId] = useState<number>(0);
  const [deletingStock, setDeletingStock] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const [feedRes, flocksRes, suppliersRes] = await Promise.all([
        fetch("/api/feed/internal-issue").catch(() => null),
        fetch("/api/egg/flocks").catch(() => null),
        fetch("/api/suppliers?status=ACTIVE").catch(() => null),
      ]);

      const feedJson = feedRes && feedRes.ok ? await feedRes.json() : { status: "fail" };
      const flocksJson = flocksRes && flocksRes.ok ? await flocksRes.json() : { status: "fail" };
      let suppliersJson = suppliersRes && suppliersRes.ok ? await suppliersRes.json() : null;

      if (!suppliersJson || suppliersJson.status !== "success" || !Array.isArray(suppliersJson.data)) {
        const fallbackSuppRes = await fetch("/api/suppliers").catch(() => null);
        if (fallbackSuppRes && fallbackSuppRes.ok) {
          suppliersJson = await fallbackSuppRes.json();
        }
      }

      if (feedJson.status === "success") {
        setData(feedJson.data);
      } else {
        toast.error(feedJson.message || "ফিড ডাটা লোড করতে ব্যর্থ হয়েছে", "ত্রুটি");
      }

      if (flocksJson.status === "success" && Array.isArray(flocksJson.data)) {
        setFlocksList(flocksJson.data);
      }

      if (suppliersJson?.status === "success" && Array.isArray(suppliersJson.data)) {
        const activeOnly = suppliersJson.data.filter(
          (s: any) => String(s.supplier_status || "ACTIVE").toUpperCase() !== "CLOSED"
        );
        const mappedSupps = activeOnly.map((s: any) => ({
          id: Number(s.id),
          name: s.name || "Supplier",
          company: s.company || "",
          mobile: s.mobile || "",
          purchase_payable_amount: parseFloat(s.purchase_payable_amount || "0") || 0,
        }));
        setSuppliersList(mappedSupps);
        setAddStockSupplierId((prev) => prev || (mappedSupps[0]?.id ? String(mappedSupps[0].id) : ""));
      }
    } catch (err: any) {
      toast.error(err.message || "নেটওয়ার্ক সমস্যা", "ত্রুটি");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);


  // Dynamic Shed Options for Poultry Feeding
  const shedOptions = useMemo(() => {
    const list: { value: string; label: string; subLabel?: string; id?: number }[] = [];
    flocksList.forEach((f) => {
      const name = f.shed_name || f.flock_code;
      if (name && !list.some((item) => item.value === name)) {
        list.push({
          value: name,
          label: name,
          subLabel: `ফ্লক: ${f.flock_code}${f.breed ? ` • ${f.breed}` : ""}`,
          id: f.id,
        });
      }
    });

    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("ap_chicken_sheds");
        if (stored) {
          const custom: string[] = JSON.parse(stored);
          custom.forEach((name) => {
            if (name && !list.some((item) => item.value === name)) {
              list.push({ value: name, label: name, subLabel: "সংরক্ষিত শেড" });
            }
          });
        }
      } catch {}
    }

    if (list.length === 0) {
      list.push(
        { value: "শেড ১", label: "শেড ১", subLabel: "ডিফল্ট শেড" },
        { value: "শেড ২", label: "শেড ২", subLabel: "ডিফল্ট শেড" },
        { value: "শেড ৩", label: "শেড ৩", subLabel: "ডিফল্ট শেড" }
      );
    }
    return list;
  }, [flocksList]);

  // Own poultry sheds only (no fish ponds in IH Poultry Feeds)
  const pondOptions = useMemo(() => shedOptions, [shedOptions]);

  const fishProductsCount = useMemo(() => {
    return (data?.feed_products || []).filter((e) => e.target_type === "FISH").length;
  }, [data?.feed_products]);

  const poultryProductsCount = useMemo(() => {
    return (data?.feed_products || []).filter((e) => e.target_type !== "FISH").length;
  }, [data?.feed_products]);

  const handleSelectAddStockCategory = (cat: "POULTRY" | "FISH") => {
    setAddStockCategory(cat);
    const filtered = (data?.feed_products || []).filter((p) => {
      const isFish =
        p.target_type === "FISH" ||
        p.product_name.includes("মাছ") ||
        p.product_name.toLowerCase().includes("fish");
      return cat === "FISH" ? isFish : !isFish;
    });
    if (filtered.length > 0) {
      setAddStockProductId(String(filtered[0].id));
      setAddStockBagWeight(String(filtered[0].bag_weight_kg || 50));
      if (filtered[0].cost_price > 0) {
        setAddStockCostPrice(String(filtered[0].cost_price));
      }
    } else {
      setAddStockProductId("");
    }
  };

  const feedingFilteredProducts = useMemo(() => {
    if (!data?.feed_products) return [];
    if (feedingCategory === "FISH") {
      return data.feed_products.filter(
        (p) =>
          p.target_type === "FISH" ||
          p.product_name.includes("মাছ") ||
          p.product_name.toLowerCase().includes("fish")
      );
    }
    return data.feed_products.filter(
      (p) =>
        p.target_type !== "FISH" &&
        !p.product_name.includes("মাছ") &&
        !p.product_name.toLowerCase().includes("fish")
    );
  }, [data?.feed_products, feedingCategory]);

  const handleSwitchFeedingCategory = (cat: "POULTRY" | "FISH") => {
    setFeedingCategory(cat);
    const filtered = (data?.feed_products || []).filter((p) => {
      const isFish =
        p.target_type === "FISH" ||
        p.product_name.includes("মাছ") ||
        p.product_name.toLowerCase().includes("fish");
      return cat === "FISH" ? isFish : !isFish;
    });
    if (filtered.length > 0) {
      setFeedingProductId(filtered[0].id);
    } else {
      setFeedingProductId("");
    }
    if (cat === "FISH") {
      setFeedingDestination(shedOptions[0]?.value || "নিজস্ব লেয়ার শেড-১");
      setFeedingDestinationId(pondOptions[0]?.id || "");
    } else {
      setFeedingDestination(shedOptions[0]?.value || "শেড ১");
      setFeedingDestinationId(shedOptions[0]?.id || "");
    }
  };

  // Load supplier excess egg-exchange credit whenever supplier changes in Add Feed Stock modal
  useEffect(() => {
    // Supplier egg-exchange carryover is customer-side for IH Poultry Feeds
    setSupplierExcessCredit({ taka: 0, eggs: 0 });
  }, [isAddStockModalOpen, addStockSupplierId]);

  // Computed live conversion for Add Feed Stock (supports compound মণ+কেজি / বস্তা+কেজি)
  const computedStockInValues = useMemo(() => {
    const amountNum = parseFloat(addStockAmount) || 0;
    const extraKgNum = addStockUnit === "mon" || addStockUnit === "bag" ? Math.max(0, parseFloat(addStockExtraKg) || 0) : 0;
    const bagWeight = parseFloat(addStockBagWeight) || 50;
    const costPriceNum = parseFloat(addStockCostPrice) || 0;

    let computedBags = 0;
    let computedKg = 0;
    let computedGrams = 0;

    if (addStockUnit === "bag") {
      computedKg = amountNum * bagWeight + extraKgNum;
      computedBags = bagWeight > 0 ? computedKg / bagWeight : amountNum;
      computedGrams = computedKg * 1000;
    } else if (addStockUnit === "mon") {
      computedKg = amountNum * 40 + extraKgNum;
      computedBags = bagWeight > 0 ? computedKg / bagWeight : 0;
      computedGrams = computedKg * 1000;
    } else if (addStockUnit === "kg") {
      computedKg = amountNum;
      computedBags = bagWeight > 0 ? amountNum / bagWeight : 0;
      computedGrams = amountNum * 1000;
    } else if (addStockUnit === "gram") {
      computedGrams = amountNum;
      computedKg = amountNum / 1000;
      computedBags = bagWeight > 0 ? (amountNum / 1000) / bagWeight : 0;
    }

    const totalCost = computedBags * costPriceNum;

    return {
      computedBags,
      computedKg,
      computedGrams,
      totalCost,
    };
  }, [addStockAmount, addStockExtraKg, addStockBagWeight, addStockCostPrice, addStockUnit]);

  const handleOpenAddStockModal = (presetProduct?: FeedProduct) => {
    setEditingStockEntry(null);
    const cat: "POULTRY" | "FISH" = presetProduct?.target_type === "FISH" ? "FISH" : "POULTRY";
    setAddStockCategory(cat);
    const filtered = (data?.feed_products || []).filter((p) => {
      const isFish =
        p.target_type === "FISH" ||
        p.product_name.includes("মাছ") ||
        p.product_name.toLowerCase().includes("fish");
      return cat === "FISH" ? isFish : !isFish;
    });
    const chosen = presetProduct || filtered[0];
    if (chosen) {
      setAddStockProductId(String(chosen.id));
      setAddStockBagWeight(String(chosen.bag_weight_kg || (cat === "FISH" ? 25 : 50)));
      setAddStockCostPrice(String(chosen.cost_price || "3200"));
    } else {
      setAddStockProductId("");
      setAddStockBagWeight(cat === "FISH" ? "25" : "50");
      setAddStockCostPrice("3200");
    }
    setAddStockSupplierId(suppliersList[0]?.id ? String(suppliersList[0].id) : "");
    setAddStockUnit("bag");
    setAddStockAmount("10");
    setAddStockExtraKg("");
    setAddStockPaidAmount("0");
    setAddStockPaymentMethod("Cash");
    setAddStockAddToInventory(true);
    setAddStockDate(new Date().toISOString().split("T")[0]);
    setAddStockNote("");
    setIsAddStockModalOpen(true);
  };

  const handleQuickCreateFeedProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickFeedForm.product_name.trim()) {
      toast.error("ফিডের নাম লিখুন", "সতর্কতা");
      return;
    }
    try {
      setQuickFeedSubmitting(true);
      const res = await fetch("/api/feed/stock-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_FEED_PRODUCT",
          product_name: quickFeedForm.product_name.trim(),
          category: quickFeedForm.category,
          bag_weight_kg: parseFloat(quickFeedForm.bag_weight_kg) || 50,
          cost_price: parseFloat(quickFeedForm.cost_price) || 0,
          sell_price: parseFloat(quickFeedForm.sell_price) || 0,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success" && json.data) {
        toast.success(json.message || "নতুন ফিড পণ্য যুক্ত হয়েছে!", "সফল");
        const created = json.data;
        setAddStockCategory(created.target_type === "FISH" ? "FISH" : "POULTRY");
        setAddStockProductId(String(created.id));
        setAddStockBagWeight(String(created.bag_weight_kg || 50));
        if (created.cost_price > 0) setAddStockCostPrice(String(created.cost_price));
        setIsQuickFeedModalOpen(false);
        await loadData();
      } else {
        toast.error(json.message || "তৈরি করা যায়নি", "ত্রুটি");
      }
    } finally {
      setQuickFeedSubmitting(false);
    }
  };

  const populateStockFormFromPurchase = (pi: FeedPurchaseItem, entry: FeedStockEntry) => {
    setSelectedEditPurchaseId(pi.id);
    setAddStockCategory(entry.target_type === "FISH" ? "FISH" : "POULTRY");
    setAddStockSupplierId(String(entry.supplier_id));
    setAddStockUnit("bag");
    setAddStockAmount(String(pi.bought_bags));
    setAddStockBagWeight(String(pi.bag_weight_kg || 50));
    setAddStockCostPrice(String(pi.cost_price || 0));
    setAddStockPaidAmount(String(pi.paid_amount || 0));
    setAddStockPaymentMethod(pi.payment_method || "Cash");
    setAddStockDate(pi.date || new Date().toISOString().split("T")[0]);
    setAddStockNote(pi.note || "");
  };

  const handleOpenEditStockEntry = (entry: FeedStockEntry) => {
    setEditingStockEntry(entry);
    const firstP = entry.purchases_list && entry.purchases_list[0];
    if (firstP) {
      populateStockFormFromPurchase(firstP, entry);
    } else {
      setSelectedEditPurchaseId(entry.id);
      setAddStockCategory(entry.target_type === "FISH" ? "FISH" : "POULTRY");
      setAddStockSupplierId(String(entry.supplier_id));
      setAddStockUnit("bag");
      setAddStockAmount(String(entry.bought_bags));
      setAddStockBagWeight(String(entry.bag_weight_kg || 50));
      setAddStockCostPrice(String(entry.cost_price || 0));
      setAddStockPaidAmount(String(entry.paid_amount || 0));
      setAddStockPaymentMethod(entry.payment_method || "Cash");
      setAddStockDate(entry.date || new Date().toISOString().split("T")[0]);
      setAddStockNote(entry.note || "");
    }
    setIsAddStockModalOpen(true);
  };

  const handleOpenDeleteStockEntry = (entry: FeedStockEntry) => {
    setDeleteStockEntry(entry);
    setSelectedDeletePurchaseId(entry.purchases_list?.[0]?.id || entry.id);
  };

  const handleDeleteStockEntry = async () => {
    if (!deleteStockEntry) return;
    try {
      setDeletingStock(true);
      const targetId = selectedDeletePurchaseId || deleteStockEntry.id;
      const res = await fetch(`/api/feed/stock-in?id=${targetId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "ফিড স্টক সফলভাবে মুছে ফেলা হয়েছে!", "সফল");
        setDeleteStockEntry(null);
        await loadData();
      } else {
        toast.error(json.message || "মুছে ফেলা যায়নি", "সতর্কতা");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার এরর", "ত্রুটি");
    } finally {
      setDeletingStock(false);
    }
  };

  const handleAddStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addStockSupplierId) {
      toast.error("অনুগ্রহ করে সরবরাহকারী নির্বাচন করুন", "সতর্কতা");
      return;
    }
    const amountNum = parseFloat(addStockAmount) || 0;
    const extraKgNum = addStockUnit === "mon" || addStockUnit === "bag" ? Math.max(0, parseFloat(addStockExtraKg) || 0) : 0;
    if (amountNum <= 0 && extraKgNum <= 0) {
      toast.error("সঠিক স্টক পরিমাণ দিন", "সতর্কতা");
      return;
    }

    try {
      setAddStockSubmitting(true);
      const isEdit = Boolean(editingStockEntry);
      const res = await fetch("/api/feed/stock-in", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: selectedEditPurchaseId || editingStockEntry!.id } : {}),
          category: addStockCategory,
          product_id: addStockProductId ? Number(addStockProductId) : undefined,
          supplier_id: Number(addStockSupplierId),
          unit: addStockUnit,
          amount: amountNum,
          extra_kg: extraKgNum,
          bag_weight_kg: parseFloat(addStockBagWeight) || 50,
          cost_price: parseFloat(addStockCostPrice) || 0,
          paid_amount: parseFloat(addStockPaidAmount) || 0,
          payment_method: addStockPaymentMethod,
          add_to_stock: addStockAddToInventory,
          apply_egg_credit: !isEdit,
          date: addStockDate,
          note: addStockNote.trim() || undefined,
        }),
      });

      const resData = await res.json();
      if (res.ok && resData.status === "success") {
        toast.success(
          resData.message || (isEdit ? "ফিড স্টক সফলভাবে হালনাগাদ করা হয়েছে!" : "ফিড স্টক সফলভাবে যোগ করা হয়েছে!"),
          "সফল"
        );
        setIsAddStockModalOpen(false);
        setEditingStockEntry(null);
        await loadData();
      } else {
        toast.error(resData.message || "ফিড স্টক সংরক্ষণ করা যায়নি", "ব্যর্থ");
      }
    } catch (err: any) {
      toast.error(err.message || "সার্ভারে সমস্যা হয়েছে", "ত্রুটি");
    } finally {
      setAddStockSubmitting(false);
    }
  };

  const handleOpenFeedingModal = (p?: FeedProduct, sourceEntry?: FeedStockEntry) => {
    setEditingIssue(null);
    setFeedingSupplierId(sourceEntry?.supplier_id ?? null);
    setFeedingSupplierName(sourceEntry?.supplier_name ?? "");
    const prod = p || (data?.feed_products && data.feed_products[0]) || null;
    const isFish =
      sourceEntry?.target_type === "FISH" ||
      prod?.target_type === "FISH" ||
      (prod?.product_name || "").toLowerCase().includes("fish") ||
      (prod?.product_name || "").includes("মাছ");
    if (prod) {
      setFeedingProductId(prod.id);
    }
    setFeedingCategory(isFish ? "FISH" : "POULTRY");
    if (isFish) {
      setFeedingDestination(shedOptions[0]?.value || "নিজস্ব লেয়ার শেড-১");
      setFeedingDestinationId(pondOptions[0]?.id || "");
    } else {
      setFeedingDestination(shedOptions[0]?.value || "শেড ১");
      setFeedingDestinationId(shedOptions[0]?.id || "");
    }
    setFeedingTime("সকাল (Morning)");
    setFeedingUnit("kg");
    setFeedingAmount("10");
    setFeedingDate(new Date().toISOString().split("T")[0]);
    setFeedingNote("");
    setIsFeedingModalOpen(true);
  };

  const handleOpenEditFeeding = (iss: InternalIssue) => {
    setEditingIssue(iss);
    setFeedingSupplierId(iss.supplier_id ?? null);
    setFeedingSupplierName("");
    const isFish = iss.destination_type === "FISH_POND";
    setFeedingCategory(isFish ? "FISH" : "POULTRY");
    setFeedingDestination(iss.destination || "");
    setFeedingTime(iss.feeding_time && iss.feeding_time !== "—" ? iss.feeding_time : "সকাল (Morning)");
    setFeedingUnit("bag");
    setFeedingAmount(String(iss.bags || 1));
    setFeedingDate(iss.date || new Date().toISOString().split("T")[0]);
    setFeedingNote(iss.note || "");

    const matchedProd = (data?.feed_products || []).find((p) => p.product_name === iss.product_name);
    if (matchedProd) {
      setFeedingProductId(matchedProd.id);
    } else if (data?.feed_products && data.feed_products.length > 0) {
      setFeedingProductId(data.feed_products[0].id);
    }
    setIsFeedingModalOpen(true);
  };

  const selectedFeedingProduct = useMemo(() => {
    if (!data?.feed_products || data.feed_products.length === 0) return null;
    if (feedingProductId) {
      const match = data.feed_products.find((p) => p.id === Number(feedingProductId));
      if (match) return match;
    }
    const catMatch = feedingFilteredProducts[0] || data.feed_products[0];
    return catMatch || null;
  }, [feedingProductId, data, feedingFilteredProducts]);

  const computedFeedingValues = useMemo(() => {
    const amountNum = parseFloat(feedingAmount) || 0;
    const bagWeight = selectedFeedingProduct?.bag_weight_kg || 50;
    const costPerBag = selectedFeedingProduct?.cost_price || 0;

    let computedBags = 0;
    let computedKg = 0;

    if (feedingUnit === "bag") {
      computedBags = amountNum;
      computedKg = amountNum * bagWeight;
    } else if (feedingUnit === "mon") {
      computedKg = amountNum * 40;
      computedBags = bagWeight > 0 ? computedKg / bagWeight : 0;
    } else if (feedingUnit === "kg") {
      computedKg = amountNum;
      computedBags = bagWeight > 0 ? amountNum / bagWeight : 0;
    } else if (feedingUnit === "gram") {
      computedKg = amountNum / 1000;
      computedBags = bagWeight > 0 ? (amountNum / 1000) / bagWeight : 0;
    }

    const totalCost = computedBags * costPerBag;
    return { computedBags, computedKg, totalCost };
  }, [feedingAmount, feedingUnit, selectedFeedingProduct]);

  const handleFeedingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveProdId =
      feedingProductId ||
      feedingFilteredProducts[0]?.id ||
      data?.feed_products?.find((p) =>
        feedingCategory === "FISH"
          ? p.target_type === "FISH" || p.product_name.includes("মাছ")
          : p.target_type === "POULTRY" || p.product_name.includes("মুরগি") || !p.product_name.includes("মাছ")
      )?.id ||
      data?.feed_products?.[0]?.id;

    if (!effectiveProdId) {
      toast.error("কোনো ফিড পণ্য পাওয়া যায়নি। অনুগ্রহ করে স্টক যোগ করুন।", "সতর্কতা");
      return;
    }
    if (!feedingDestination.trim()) {
      toast.error("নিজস্ব মুরগির শেডের নাম নির্বাচন করুন", "সতর্কতা");
      return;
    }
    if (computedFeedingValues.computedBags <= 0) {
      toast.error("সঠিক খাদ্যের পরিমাণ দিন", "সতর্কতা");
      return;
    }

    try {
      setFeedingSubmitting(true);
      const isEditing = Boolean(editingIssue);
      const url = "/api/feed/internal-issue";
      const method = isEditing ? "PUT" : "POST";

      const payload: any = {
        product_id: Number(effectiveProdId),
        supplier_id: feedingSupplierId || undefined,
        feeding_time: feedingTime,
        destination_type: "POULTRY_FARM",
        destination_id: feedingDestinationId || undefined,
        destination_name: feedingDestination.trim(),
        bags: Number(computedFeedingValues.computedBags.toFixed(3)),
        bag_weight_kg: selectedFeedingProduct?.bag_weight_kg || 50,
        date: feedingDate,
        note: feedingNote.trim()
          ? `${feedingNote.trim()} | ইনপুট: ${feedingAmount} ${feedingUnit === "bag" ? "বস্তা" : feedingUnit === "mon" ? "মণ" : feedingUnit === "kg" ? "কেজি" : "গ্রাম"}`
          : `ইনপুট: ${feedingAmount} ${feedingUnit === "bag" ? "বস্তা" : feedingUnit === "mon" ? "মণ" : feedingUnit === "kg" ? "কেজি" : "গ্রাম"}`,
      };

      if (isEditing && editingIssue) {
        payload.id = editingIssue.id;
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();
      if (resData.status === "success") {
        toast.success(
          isEditing ? "খাবার প্রদানের তথ্য সফলভাবে আপডেট হয়েছে!" : "খাবার প্রদানের তথ্য সফলভাবে সংরক্ষিত হয়েছে!",
          "সফল"
        );
        setIsFeedingModalOpen(false);
        setEditingIssue(null);
        await loadData();
        setActiveTab("schedule");
      } else {
        toast.error(resData.message || "সংরক্ষণ করা যায়নি", "ব্যর্থ");
      }
    } catch (err: any) {
      toast.error(err.message || "সার্ভারে সমস্যা হয়েছে", "ত্রুটি");
    } finally {
      setFeedingSubmitting(false);
    }
  };

  const handleDeleteIssue = async () => {
    if (!deleteIssue) return;
    try {
      setDeleting(true);
      const res = await fetch(`/api/feed/internal-issue?id=${deleteIssue.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.status === "success") {
        toast.success(json.message || "খাবার প্রদানের রেকর্ড বাতিল করা হয়েছে", "সফল");
        setDeleteIssue(null);
        loadData();
      } else {
        toast.error(json.message || "বাতিল করতে ব্যর্থ হয়েছে", "ত্রুটি");
      }
    } catch (err: any) {
      toast.error(err.message || "নেটওয়ার্ক সমস্যা", "ত্রুটি");
    } finally {
      setDeleting(false);
    }
  };

  // Filtered issues list
  const filteredIssues = useMemo(() => {
    if (!data?.recent_internal_issues) return [];
    if (!searchTerm) return data.recent_internal_issues;
    const lower = searchTerm.toLowerCase();
    return data.recent_internal_issues.filter(
      (iss) =>
        iss.issue_no.toLowerCase().includes(lower) ||
        iss.destination.toLowerCase().includes(lower) ||
        (iss.product_name && iss.product_name.toLowerCase().includes(lower))
    );
  }, [data, searchTerm]);

  const displayedIssues = useMemo(() => {
    const start = (issuesPage - 1) * issuesPageSize;
    return filteredIssues.slice(start, start + issuesPageSize);
  }, [filteredIssues, issuesPage, issuesPageSize]);

  // Live Feed Products filtered by category & search (1:1 with /products and /sales-portal)
  const filteredFeedProducts = useMemo(() => {
    const prods = data?.feed_products || [];
    let list = prods;
    if (feedCategoryFilter === "FISH") {
      list = list.filter((p) => p.target_type === "FISH");
    } else if (feedCategoryFilter === "POULTRY") {
      list = list.filter((p) => p.target_type !== "FISH");
    }
    if (!searchTerm.trim()) return list;
    const q = searchTerm.toLowerCase();
    return list.filter(
      (p) =>
        p.product_name.toLowerCase().includes(q) ||
        (p.category_name || "").toLowerCase().includes(q) ||
        (p.product_code || "").toLowerCase().includes(q)
    );
  }, [data?.feed_products, feedCategoryFilter, searchTerm]);

  // Filtered feed stock entries list with category filter and search
  const filteredStocks = useMemo(() => {
    const entries = data?.feed_stock_entries || [];
    let list = entries;
    if (feedCategoryFilter === "FISH") {
      list = list.filter((e) => e.target_type === "FISH");
    } else if (feedCategoryFilter === "POULTRY") {
      list = list.filter((e) => e.target_type !== "FISH");
    }
    if (!searchTerm) return list;
    const lower = searchTerm.toLowerCase();
    return list.filter(
      (e) =>
        e.supplier_name.toLowerCase().includes(lower) ||
        (e.supplier_company && e.supplier_company.toLowerCase().includes(lower)) ||
        e.purchase_id.toLowerCase().includes(lower) ||
        (e.note && e.note.toLowerCase().includes(lower))
    );
  }, [data?.feed_stock_entries, feedCategoryFilter, searchTerm]);

  const displayedStocks = useMemo(() => {
    const start = (stocksPage - 1) * stocksPageSize;
    return filteredStocks.slice(start, start + stocksPageSize);
  }, [filteredStocks, stocksPage, stocksPageSize]);

  if (loading && !data) {

    return <PageSkeleton />;

  }

  return (
    <div className="no-print space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/50 dark:text-sky-400 border border-sky-100 dark:border-slate-800 flex items-center justify-center shadow-sm">
            <Boxes className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white leading-tight">
              পোল্ট্রি ও ফিশ ফিড ট্রেডিং (Feed Trading)
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              খাদ্য ক্রয়-বিক্রয়, বস্তা/কেজি রূপান্তর ও নিজস্ব লেয়ার খামারে অভ্যন্তরীণ হস্তান্তর
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/feed-egg-exchange"
            className="h-[38px] px-3.5 rounded-xl border border-amber-500 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-800 dark:text-amber-300 font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-all"
          >
            <ArrowRightLeft className="w-4 h-4" />
            <span>ডিম বিনিময় হিসাব</span>
          </Link>
          <button
            type="button"
            onClick={() => handleOpenAddStockModal()}
            className="h-[38px] px-4 rounded-xl bg-gradient-to-r from-[#132642] to-[#1e3a5f] hover:from-[#132642] hover:to-[#1e3a5f] text-white font-medium text-sm flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন ফিড স্টক যোগ (Add Feed Stock)</span>
          </button>
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Feed Purchases */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">মোট খাদ্য ক্রয়</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-[#1e3a5f] dark:text-sky-400 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900 dark:text-white">
            {Number((data?.summary.total_purchased_bags || 0).toFixed(2))} <span className="text-xs font-normal text-slate-500">বস্তা</span>
          </div>
          <div className="mt-1 text-xs text-[#1e3a5f] font-medium">
            মোট খরচ: {formatBdCurrency(data?.summary.total_purchased_cost || 0)}
          </div>
        </div>

        {/* Card 2: Commercial Sales */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">বাণিজ্যিক বিক্রয়</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900 dark:text-white">
            {Number((data?.summary.total_sold_bags || 0).toFixed(2))} <span className="text-xs font-normal text-slate-500">বস্তা</span>
          </div>
          <div className="mt-1 text-xs text-sky-600 font-medium">
            মোট বিক্রয় মূল্য: {formatBdCurrency(data?.summary.total_sales_revenue || 0)}
          </div>
        </div>

        {/* Card 3: Internal Transfers / Feed Distribution */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">মোট খাবার বিতরণ (প্রদান)</span>
            <div className="w-7 h-7 rounded-lg bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center">
              <Utensils className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-gray-900 dark:text-white">
            {Number((data?.summary.total_internally_issued_bags || 0).toFixed(2))} <span className="text-xs font-normal text-slate-500">বস্তা</span>
          </div>
          <div className="mt-1 text-xs text-orange-600 font-medium">
            ব্যয় স্থানান্তরিত: {formatBdCurrency(data?.summary.total_internally_issued_cost || 0)}
          </div>
        </div>

        {/* Card 4: Inventory & Gross Profit */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">বর্তমান ফিড মজুত</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-[#1e3a5f] dark:text-sky-400 flex items-center justify-center">
              <Boxes className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-[#1e3a5f] dark:text-sky-400">
            {Number((data?.summary.expected_inventory_bags || 0).toFixed(2))} <span className="text-xs font-normal text-slate-500">বস্তা</span>
          </div>
          <div className="mt-1 text-xs text-gray-600 dark:text-gray-400 font-medium">
            মোট লাভ: <span className="text-[#1e3a5f] font-bold">{formatBdCurrency(data?.summary.gross_profit || 0)}</span>
          </div>
        </div>
      </div>

      {/* Tabs and Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-thin select-none w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab("stocks")}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === "stocks"
                  ? "bg-[#1e3a5f] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 bg-slate-50 dark:bg-slate-800/40"
              }`}
            >
              ফিড তালিকা ও মজুত ({data?.feed_products?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === "history"
                  ? "bg-[#1e3a5f] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 bg-slate-50 dark:bg-slate-800/40"
              }`}
            >
              ফিড ক্রয় ও চালান ইতিহাস ({data?.feed_stock_entries?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("schedule")}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === "schedule"
                  ? "bg-[#1e3a5f] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 bg-slate-50 dark:bg-slate-800/40"
              }`}
            >
              খাবার প্রদানের সময়সূচি ও হিস্টোরি ({data?.recent_internal_issues?.length || 0})
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="সার্চ করুন..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-[#1e3a5f] text-gray-900 dark:text-white"
            />
          </div>
        </div>

        {/* Tab 3: Feeding Schedule & Logs Table */}
        {activeTab === "schedule" && (
          <>
          {/* Desktop View: Full Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#132642] text-white font-medium">
                  <th className="p-[10px]">ভাউচার নং</th>
                  <th className="p-[10px]">খাদ্যের নাম</th>
                  <th className="p-[10px]">ক্যাটাগরি</th>
                  <th className="p-[10px]">গন্তব্য / প্রাপক</th>
                  <th className="text-center p-[10px]">বেলা / সময়সূচি</th>
                  <th className="text-center p-[10px]">বিতরণকৃত বস্তা</th>
                  <th className="text-center p-[10px]">মোট কেজি</th>
                  <th className="text-right p-[10px]">স্থানান্তরিত ব্যয়</th>
                  <th className="text-center p-[10px]">তারিখ ও বিবরণ</th>
                  <th className="text-center w-28 p-[10px]">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-gray-700 dark:text-gray-300">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="text-center text-slate-400 p-[10px]">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1e3a5f]" />
                      ডাটা লোড হচ্ছে...
                    </td>
                  </tr>
                ) : filteredIssues.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center text-slate-400 p-[10px]">
                      কোনো খাবার প্রদানের তথ্য পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  displayedIssues.map((iss) => (
                    <tr key={iss.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="font-mono font-medium text-[#1e3a5f] dark:text-sky-400 p-[10px]">
                        {iss.issue_no}
                      </td>
                      <td className="font-medium text-gray-900 dark:text-white p-[10px]">
                        {iss.product_name || "ফিড পণ্য"}
                      </td>
                      <td className="p-[10px]">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            iss.destination_type === "FISH_POND"
                              ? "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200 dark:border-sky-800"
                              : "bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300 border border-orange-200 dark:border-orange-800"
                          }`}
                        >
                          {iss.destination_type === "FISH_POND" ? (
                            <>
                              <Fish className="w-3 h-3" />
                              <span>মাছের ফিড</span>
                            </>
                          ) : (
                            <>
                              <Egg className="w-3 h-3" />
                              <span>মুরগির ফিড</span>
                            </>
                          )}
                        </span>
                      </td>
                      <td className="p-[10px] font-medium text-slate-800 dark:text-slate-200">
                        {iss.destination}
                      </td>
                      <td className="text-center p-[10px] whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          <Clock className="w-3 h-3" />
                          <span>{iss.feeding_time || "—"}</span>
                        </span>
                      </td>
                      <td className="text-center font-bold text-gray-900 dark:text-white p-[10px]">
                        {Number((iss.bags || 0).toFixed(2))}
                      </td>
                      <td className="text-center p-[10px] font-bold">
                        {Number((iss.total_kg || 0).toFixed(2))} kg
                      </td>
                      <td className="text-right font-bold text-[#1e3a5f] dark:text-sky-400 p-[10px]">
                        {formatBdCurrency(iss.total_cost)}
                      </td>
                      <td className="text-center text-slate-500 p-[10px] whitespace-nowrap">
                        <div>{iss.date}</div>
                        {iss.note && <div className="text-[10px] text-slate-400 truncate max-w-[140px]">{iss.note}</div>}
                      </td>
                      <td className="text-center p-[10px]">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEditFeeding(iss)}
                            className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 flex items-center justify-center hover:bg-amber-100 transition-colors cursor-pointer"
                            title="খাবার রেকর্ড সম্পাদনা করুন"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewIssue(iss)}
                            className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800 flex items-center justify-center hover:bg-sky-100 transition-colors cursor-pointer"
                            title="বিস্তারিত ভাউচার দেখুন"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteIssue(iss)}
                            className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 flex items-center justify-center hover:bg-rose-100 transition-colors cursor-pointer"
                            title="খাবার রেকর্ড বাতিল করুন"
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

          {/* Mobile View: Compact Box Cards */}
          <div className="md:hidden space-y-2.5 p-3">
            {loading ? (
              <div className="p-8 text-center text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1e3a5f]" />
                ডাটা লোড হচ্ছে...
              </div>
            ) : filteredIssues.length === 0 ? (
              <div className="p-8 text-center text-slate-400 font-bold">
                কোনো খাবার প্রদানের তথ্য পাওয়া যায়নি।
              </div>
            ) : (
              displayedIssues.map((iss) => (
                <div
                  key={iss.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-slate-200/60 dark:border-slate-700/60 pb-2">
                    <div>
                      <div className="font-bold text-gray-900 dark:text-white text-xs">
                        {iss.product_name || "ফিড পণ্য"}
                      </div>
                      <div className="text-[10px] text-[#1e3a5f] dark:text-sky-400 font-mono mt-0.5">
                        {iss.issue_no} • {iss.date}
                      </div>
                    </div>
                    {/* Action buttons: Icon Only! */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEditFeeding(iss)}
                        className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 flex items-center justify-center hover:bg-amber-100 transition-colors cursor-pointer"
                        title="সম্পাদনা করুন"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewIssue(iss)}
                        className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800 flex items-center justify-center hover:bg-sky-100 transition-colors cursor-pointer"
                        title="বিস্তারিত দেখুন"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteIssue(iss)}
                        className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 flex items-center justify-center hover:bg-rose-100 transition-colors cursor-pointer"
                        title="রেকর্ড বাতিল করুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded-lg bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200/70 dark:border-[#1e3a5f]/70">
                      <span className="text-[10px] text-[#1e3a5f] dark:text-sky-400 block font-bold">স্থানান্তরিত ব্যয়</span>
                      <span className="font-black text-[#1e3a5f] dark:text-sky-400 text-sm whitespace-nowrap">
                        {formatBdCurrency(iss.total_cost)}
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        দর: ৳{iss.unit_cost_per_kg.toFixed(2)}/কেজি
                      </span>
                    </div>

                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70">
                      <span className="text-[10px] text-slate-400 block">গন্তব্য ও পরিমাণ</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200 text-xs truncate block mt-0.5">
                        {iss.destination}
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        {iss.bags} বস্তা ({iss.total_kg} কেজি)
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
          <Pagination
            currentPage={issuesPage}
            totalItems={filteredIssues.length}
            pageSize={issuesPageSize}
            onPageChange={setIssuesPage}
            onPageSizeChange={setIssuesPageSize}
            pageSizeOptions={[20, 50, 100, 200, 500]}
          />
          </>
        )}

        {/* Tab 1: SINGLE UNIFIED Feed Stock Table (Synced 1:1 with Sales Portal — Req 11) */}
        {activeTab === "stocks" && (
          <>
          {/* Category Filter Bar */}
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">ক্যাটাগরি:</span>
            <button
              type="button"
              onClick={() => setFeedCategoryFilter("ALL")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                feedCategoryFilter === "ALL"
                  ? "bg-[#1e3a5f] text-white shadow-xs"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-50"
              }`}
            >
              সব ফিড ({data?.feed_products?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setFeedCategoryFilter("POULTRY")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                feedCategoryFilter === "POULTRY"
                  ? "bg-[#1e3a5f] text-white shadow-xs"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-50"
              }`}
            >
              <Egg className="w-3.5 h-3.5 text-orange-500" />
              <span>মুরগির ফিড ({poultryProductsCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setFeedCategoryFilter("FISH")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                feedCategoryFilter === "FISH"
                  ? "bg-[#1e3a5f] text-white shadow-xs"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-50"
              }`}
            >
              <Fish className="w-3.5 h-3.5 text-sky-500" />
              <span>মাছের ফিড ({fishProductsCount})</span>
            </button>
          </div>

          {/* Single Unified Live Feed Stock Table (Synced 1:1 with /sales-portal) */}
          <div>
            <div className="px-4 py-2.5 bg-sky-50/70 dark:bg-sky-950/20 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#1e3a5f] dark:text-sky-300">
                ফিড পণ্যের লাইভ মজুত ({filteredFeedProducts.length} টি ফিড — বিক্রয় পোর্টালের সাথে স্বয়ংক্রিয় সমন্বিত)
              </span>
              <div className="flex items-center gap-2">
                <Link
                  href="/products"
                  className="text-[11px] font-bold text-[#1e3a5f] dark:text-sky-400 hover:underline"
                >
                  পণ্য তালিকা / এডিট →
                </Link>
                <Link
                  href="/sales-portal?tab=FEED"
                  className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline"
                >
                  ফিড বিক্রি পোর্টাল →
                </Link>
              </div>
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold">
                    <th className="p-[10px] text-center w-12">ক্র: নং</th>
                    <th className="p-[10px]">ফিডের নাম ও কোড</th>
                    <th className="p-[10px] text-center">ধরন</th>
                    <th className="p-[10px] text-center">বস্তা ওজন</th>
                    <th className="p-[10px] text-center">বর্তমান মজুত</th>
                    <th className="p-[10px] text-right">ক্রয় দর</th>
                    <th className="p-[10px] text-right">বিক্রয় দর</th>
                    <th className="p-[10px] text-right">স্টক মূল্য</th>
                    <th className="p-[10px] text-center w-36">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredFeedProducts.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-6 text-center text-slate-400 font-bold">
                        কোনো ফিড পণ্য পাওয়া যায়নি। উপরের &quot;+ নতুন ফিড স্টক যোগ&quot; বাটন থেকে যোগ করুন।
                      </td>
                    </tr>
                  ) : (
                    filteredFeedProducts.map((fp, i) => {
                      const isFish = fp.target_type === "FISH";
                      const bagKg = fp.bag_weight_kg || (isFish ? 25 : 50);
                      const eqKg = fp.quantity * bagKg;
                      const eqMon = eqKg / 40;
                      return (
                        <tr key={fp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="p-[10px] text-center font-bold text-slate-400">{i + 1}</td>
                          <td className="p-[10px]">
                            <div className="font-bold text-slate-900 dark:text-white">{fp.product_name}</div>
                            {fp.product_code && <div className="text-[10px] font-mono text-slate-400">{fp.product_code}</div>}
                          </td>
                          <td className="p-[10px] text-center">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isFish ? "bg-sky-50 text-sky-700 border border-sky-200" : "bg-orange-50 text-orange-700 border border-orange-200"
                              }`}
                            >
                              {isFish ? "মাছের ফিড" : "মুরগির ফিড"}
                            </span>
                          </td>
                          <td className="p-[10px] text-center font-bold">{bagKg} কেজি</td>
                          <td className="p-[10px] text-center">
                            <div className="font-black text-[#1e3a5f] dark:text-sky-400">{Number(fp.quantity.toFixed(2))} বস্তা</div>
                            <div className="text-[10px] text-slate-500">
                              {eqMon.toFixed(1)} মণ • {eqKg.toFixed(0)} কেজি
                            </div>
                          </td>
                          <td className="p-[10px] text-right font-mono">{formatBdCurrency(fp.cost_price)}</td>
                          <td className="p-[10px] text-right font-mono font-bold text-[#1e3a5f] dark:text-sky-400">
                            {formatBdCurrency(fp.sell_price ?? fp.cost_price)}
                          </td>
                          <td className="p-[10px] text-right font-mono font-bold">
                            {formatBdCurrency(fp.stock_value ?? fp.quantity * fp.cost_price)}
                          </td>
                          <td className="p-[10px] text-center">
                            <div className="flex items-center justify-center gap-1 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleOpenFeedingModal(fp)}
                                className="h-[28px] px-2.5 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                              >
                                <Utensils className="w-3 h-3" /> খাবার দিন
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
            {/* Mobile Cards for Live Feed Products */}
            <div className="md:hidden p-3 space-y-2">
              {filteredFeedProducts.map((fp) => (
                <div key={fp.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-slate-900 dark:text-white truncate">{fp.product_name}</div>
                    <div className="text-[11px] font-bold text-[#1e3a5f] dark:text-sky-400">
                      মজুত: {Number(fp.quantity.toFixed(2))} বস্তা • বিক্রয়: {formatBdCurrency(fp.sell_price ?? fp.cost_price)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenFeedingModal(fp)}
                    className="h-7 px-2.5 rounded-lg bg-[#1e3a5f] text-white text-[11px] font-bold shrink-0 cursor-pointer flex items-center gap-1"
                  >
                    <Utensils className="w-3 h-3" /> খাবার দিন
                  </button>
                </div>
              ))}
            </div>
          </div>
          </>
        )}

        {/* Tab 2: Supplier Feed Purchase History */}
        {activeTab === "history" && (
          <>
          <div className="px-4 py-2 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300">
            সরবরাহকারী ভিত্তিক ফিড ক্রয় ও চালান ইতিহাস ({filteredStocks.length})
          </div>

          {/* Desktop View: Full Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#132642] text-white font-medium">
                  <th className="text-center w-[50px] p-[10px]">ক্র: নং</th>
                  <th className="p-[10px]">সরবরাহকারীর নাম</th>
                  <th className="text-center p-[10px]">ক্যাটাগরি</th>
                  <th className="text-center p-[10px]">বস্তার ওজন</th>
                  <th className="text-center p-[10px]">বর্তমান মজুত</th>
                  <th className="text-center p-[10px]">স্টক স্ট্যাটাস</th>
                  <th className="text-right p-[10px]">ক্রয় দর (বস্তা)</th>
                  <th className="text-right p-[10px]">দর (কেজি)</th>
                  <th className="text-right p-[10px]">মোট বিল</th>
                  <th className="text-center w-44 p-[10px]">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-gray-700 dark:text-gray-300">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="text-center text-slate-400 p-[10px]">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1e3a5f]" />
                      ডাটা লোড হচ্ছে...
                    </td>
                  </tr>
                ) : displayedStocks.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center text-slate-400 p-[10px]">
                      কোনো ফিড স্টক পাওয়া যায়নি। &quot;নতুন ফিড স্টক যোগ&quot; বাটনে ক্লিক করে স্টক যোগ করুন।
                    </td>
                  </tr>
                ) : (
                  displayedStocks.map((entry, idx) => {
                    const serial = (stocksPage - 1) * stocksPageSize + idx + 1;
                    const isFish = entry.target_type === "FISH";
                    const linkedProduct =
                      (data?.feed_products || []).find((fp) => fp.id === entry.product_id) ||
                      (data?.feed_products || []).find((fp) =>
                        isFish ? fp.target_type === "FISH" : fp.target_type !== "FISH"
                      );
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="text-center font-bold text-slate-400 p-[10px]">{serial}</td>
                        <td className="p-[10px]">
                          <Link
                            href={`/suppliers/${entry.supplier_id}`}
                            className="font-bold text-[#1e3a5f] dark:text-sky-400 hover:underline transition-colors block"
                            title="সরবরাহকারীর প্রোফাইল দেখুন"
                          >
                            {entry.supplier_name}
                          </Link>
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                            {entry.purchase_id} • {entry.date}
                          </div>
                        </td>
                        <td className="text-center p-[10px]">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              isFish
                                ? "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200 dark:border-sky-800"
                                : "bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300 border border-orange-200 dark:border-orange-800"
                            }`}
                          >
                            {isFish ? <Fish className="w-3 h-3" /> : <Egg className="w-3 h-3" />}
                            <span>{isFish ? "মাছের ফিড" : "মুরগির ফিড"}</span>
                          </span>
                        </td>
                        <td className="text-center font-bold text-slate-700 dark:text-slate-300 p-[10px]">
                          {entry.bag_weight_kg} কেজি / বস্তা
                        </td>
                        <td className="text-center p-[10px] whitespace-nowrap">
                          <div className="font-semibold text-slate-700 dark:text-slate-200 text-[11px]">
                            কেনা: {entry.bought_bags} বস্তা ({entry.bought_kg.toLocaleString()} কেজি)
                          </div>
                          <div className="font-bold text-[#1e3a5f] dark:text-sky-400 text-xs mt-0.5">
                            মজুত: {entry.remaining_bags} বস্তা ({entry.remaining_kg.toLocaleString()} কেজি)
                          </div>
                        </td>
                        <td className="text-center p-[10px]">
                          {entry.remaining_bags <= 5 ? (
                            <span className="whitespace-nowrap inline-flex items-center shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300">
                              কম স্টক (Low Stock)
                            </span>
                          ) : (
                            <span className="whitespace-nowrap inline-flex items-center shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-[#1e3a5f] dark:bg-sky-950 dark:text-sky-300 border border-sky-300">
                              পর্যাপ্ত (In Stock)
                            </span>
                          )}
                        </td>
                        <td className="text-right font-bold text-slate-900 dark:text-white p-[10px] whitespace-nowrap">
                          {formatBdCurrency(entry.cost_price)}
                        </td>
                        <td className="text-right font-bold text-sky-700 dark:text-sky-400 p-[10px] whitespace-nowrap">
                          ৳{entry.cost_per_kg.toFixed(2)}
                        </td>
                        <td className="text-right font-black text-[#1e3a5f] dark:text-sky-400 p-[10px] whitespace-nowrap">
                          {formatBdCurrency(entry.total_bill)}
                        </td>
                        <td className="text-center p-[10px]">
                          <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleOpenFeedingModal(linkedProduct, entry)}
                              className="h-[28px] px-2 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-semibold text-[11px] flex items-center gap-1 transition-all cursor-pointer shadow-xs"
                              title="খাবার সময়সূচি ও বিবরণ এন্ট্রি করুন"
                            >
                              <Utensils className="w-3 h-3" />
                              <span>খাবার দিন</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditStockEntry(entry)}
                              className="w-7 h-7 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 flex items-center justify-center transition-colors cursor-pointer"
                              title="ফিড স্টক সম্পাদনা করুন"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenDeleteStockEntry(entry)}
                              className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 flex items-center justify-center transition-colors cursor-pointer"
                              title="ফিড স্টক মুছে ফেলুন"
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
                ডাটা লোড হচ্ছে...
              </div>
            ) : displayedStocks.length === 0 ? (
              <div className="p-8 text-center text-slate-400 font-bold">
                কোনো ফিড স্টক পাওয়া যায়নি।
              </div>
            ) : (
              displayedStocks.map((entry) => {
                const isFish = entry.target_type === "FISH";
                const linkedProduct =
                  (data?.feed_products || []).find((fp) => fp.id === entry.product_id) ||
                  (data?.feed_products || []).find((fp) =>
                    isFish ? fp.target_type === "FISH" : fp.target_type !== "FISH"
                  );
                return (
                  <div
                    key={entry.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-2 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-slate-200/60 dark:border-slate-700/60 pb-2">
                      <div>
                        <Link
                          href={`/suppliers/${entry.supplier_id}`}
                          className="font-bold text-[#1e3a5f] dark:text-sky-400 hover:underline text-xs block"
                        >
                          {entry.supplier_name}
                        </Link>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isFish
                                ? "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200"
                                : "bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300 border border-orange-200"
                            }`}
                          >
                            {isFish ? "মাছের ফিড" : "মুরগির ফিড"}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {entry.bag_weight_kg} কেজি/বস্তা • {entry.date}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenFeedingModal(linkedProduct, entry)}
                          className="h-7 px-2 rounded-lg bg-[#1e3a5f] text-white font-semibold text-[10px] flex items-center gap-1 cursor-pointer"
                        >
                          <Utensils className="w-3 h-3" />
                          <span>খাবার</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditStockEntry(entry)}
                          className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenDeleteStockEntry(entry)}
                          className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2 rounded-lg bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200/70 dark:border-[#1e3a5f]/70">
                        <span className="text-[10px] text-slate-600 dark:text-slate-300 block font-semibold">
                          কেনা: {entry.bought_bags} বস্তা ({entry.bought_kg.toLocaleString()} কেজি)
                        </span>
                        <span className="font-black text-[#1e3a5f] dark:text-sky-400 text-xs block mt-0.5">
                          মজুত: {entry.remaining_bags} বস্তা ({entry.remaining_kg.toLocaleString()} কেজি)
                        </span>
                      </div>

                      <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70">
                        <span className="text-[10px] text-slate-400 block">ক্রয় দর ও কেজি রেট</span>
                        <span className="font-bold text-slate-900 dark:text-white text-xs block mt-0.5">
                          {formatBdCurrency(entry.cost_price)} / বস্তা
                        </span>
                        <span className="text-[10px] text-sky-700 dark:text-sky-400 font-bold block mt-0.5">
                          ৳{entry.cost_per_kg.toFixed(2)} / কেজি
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <Pagination
            currentPage={stocksPage}
            totalItems={filteredStocks.length}
            pageSize={stocksPageSize}
            onPageChange={setStocksPage}
            onPageSizeChange={setStocksPageSize}
            pageSizeOptions={[20, 50, 100, 200, 500]}
          />
          </>
        )}
      </div>

      {/* Feeding Modal (Record Feed Distribution / Schedule) */}
      {isFeedingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-[#132642] to-[#1e3a5f] px-6 py-4 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2">
                <Utensils className="w-5 h-5 text-sky-200" />
                <div>
                  <h3 className="font-bold text-base leading-tight">
                    {editingIssue
                      ? "খাবার প্রদানের বিবরণ সম্পাদনা (Edit Feeding Record)"
                      : "খাবার প্রদানের বিবরণ এন্ট্রি (Record Feeding)"}
                  </h3>
                  <p className="text-[11px] text-sky-100 font-normal">নিজস্ব লেয়ার শেডে খাবার প্রদানের সময়সূচি, পরিমাণ ও বিবরণ সংরক্ষণ করুন</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsFeedingModalOpen(false);
                  setEditingIssue(null);
                }}
                className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-colors shadow-xs cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form Body */}
            <form onSubmit={handleFeedingSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-5 sm:p-6 overflow-y-auto flex-1 min-h-0 space-y-4 text-xs">
                {/* Category Selection */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                    ফিড ক্যাটাগরি নির্বাচন <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => handleSwitchFeedingCategory("POULTRY")}
                      className={`h-[42px] px-3 rounded-xl border flex items-center justify-center gap-2 font-medium text-xs transition-all cursor-pointer ${
                        feedingCategory === "POULTRY"
                          ? "bg-orange-50 dark:bg-orange-950/50 border-orange-500 text-orange-700 dark:text-orange-300 shadow-xs"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      <Egg className="w-4 h-4 text-orange-600" />
                      <span>মুরগির ফিড (Poultry Feed)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchFeedingCategory("FISH")}
                      className={`h-[42px] px-3 rounded-xl border flex items-center justify-center gap-2 font-medium text-xs transition-all cursor-pointer ${
                        feedingCategory === "FISH"
                          ? "bg-sky-50 dark:bg-sky-950/50 border-sky-500 text-sky-700 dark:text-sky-300 shadow-xs"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      <Fish className="w-4 h-4 text-sky-600" />
                      <span>মাছের ফিড (Fish Feed)</span>
                    </button>
                  </div>
                </div>

                {/* Destination Dynamic Dropdown (Own Poultry Sheds) */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                    নিজস্ব শেডের নাম / নম্বর <span className="text-red-500">*</span>
                  </label>
                  <CustomSelect
                    options={shedOptions}
                    value={feedingDestination}
                    onChange={(v) => {
                      setFeedingDestination(String(v));
                      const match = shedOptions.find((s) => s.value === v);
                      setFeedingDestinationId(match?.id || "");
                    }}
                    placeholder="-- শেড নির্বাচন করুন --"
                  />
                </div>

                {/* Feeding Time / Shift */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                    খাবার প্রদানের সময়সূচি / বেলা <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {["সকাল (Morning)", "দুপুর (Noon)", "বিকাল (Afternoon)", "রাত (Night)"].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setFeedingTime(t)}
                        className={`h-[42px] px-2 rounded-xl border text-center font-bold text-xs transition-all cursor-pointer ${
                          feedingTime === t
                            ? "bg-sky-50 dark:bg-sky-950/50 border-[#1e3a5f] text-[#1e3a5f] dark:text-sky-300 shadow-xs"
                            : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Unit & Amount */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      পরিমাপের একক <span className="text-red-500">*</span>
                    </label>
                    <CustomSelect
                      options={[
                        { value: "kg", label: "কেজি (Kg)" },
                        { value: "gram", label: "গ্রাম (Gram)" },
                        { value: "bag", label: "বস্তা (Bag)" },
                        { value: "mon", label: "মণ (৪০ কেজি)" },
                      ]}
                      value={feedingUnit}
                      onChange={(v) => setFeedingUnit(v as "kg" | "gram" | "bag" | "mon")}
                      placeholder="একক নির্বাচন করুন"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      খাদ্যের পরিমাণ ({feedingUnit === "kg" ? "কেজি" : feedingUnit === "gram" ? "গ্রাম" : feedingUnit === "mon" ? "মণ" : "বস্তা"}) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.001"
                      placeholder="যেমন: ১০"
                      value={feedingAmount}
                      onChange={(e) => setFeedingAmount(e.target.value)}
                      required
                      className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-gray-900 dark:text-white focus:outline-[#1e3a5f] font-bold"
                    />
                  </div>
                </div>

                {/* Live Real-time Calculation Summary Box */}
                <div className="bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-[#1e3a5f]/70 rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between border-b border-sky-100 dark:border-[#1e3a5f]/50 pb-2">
                    <span className="text-[#1e3a5f] dark:text-sky-300 font-medium">ইনপুট খাবার:</span>
                    <span className="font-bold text-sky-950 dark:text-sky-100 font-mono">
                      {feedingAmount || 0} {feedingUnit === "kg" ? "কেজি" : feedingUnit === "gram" ? "গ্রাম" : feedingUnit === "mon" ? "মণ" : "বস্তা"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                    <div className="p-2 bg-white/70 dark:bg-slate-800/70 rounded-lg border border-sky-100 dark:border-[#132642]/40">
                      <span className="text-slate-500 block">মোট কেজি:</span>
                      <span className="font-bold text-[#1e3a5f] dark:text-sky-300 text-xs">
                        {computedFeedingValues.computedKg.toFixed(2)} কেজি
                      </span>
                    </div>
                    <div className="p-2 bg-white/70 dark:bg-slate-800/70 rounded-lg border border-sky-100 dark:border-[#132642]/40">
                      <span className="text-slate-500 block">বস্তায় রূপান্তর:</span>
                      <span className="font-bold text-[#1e3a5f] dark:text-sky-300 text-xs">
                        {computedFeedingValues.computedBags.toFixed(3)} বস্তা
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-xs pt-1 border-t border-sky-100 dark:border-[#1e3a5f]/50">
                    <span className="text-[#1e3a5f] dark:text-sky-300 font-medium">স্থানান্তরিত মোট ব্যয়:</span>
                    <span className="font-bold text-[#132642] dark:text-sky-200 font-mono text-sm">
                      {formatBdCurrency(computedFeedingValues.totalCost)}
                    </span>
                  </div>
                </div>

                {/* Feeding Date & Note */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">প্রদানের তারিখ</label>
                    <CustomDatePicker
                      value={feedingDate}
                      onChange={setFeedingDate}
                      placeholder="তারিখ নির্বাচন করুন"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">মন্তব্য / বিবরণ (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      placeholder="যেমন: নিয়মিত সকালের খাদ্য"
                      value={feedingNote}
                      onChange={(e) => setFeedingNote(e.target.value)}
                      className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-gray-900 dark:text-white focus:outline-[#1e3a5f]"
                    />
                  </div>
                </div>
              </div>

              {/* Sticky Flush Footer */}
              <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 z-10">
                <button
                  type="button"
                  onClick={() => setIsFeedingModalOpen(false)}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white font-semibold text-xs transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={feedingSubmitting}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  {feedingSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{editingIssue ? "পরিবর্তন সংরক্ষণ করুন" : "খাবার প্রদান সংরক্ষণ করুন"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Add Feed Stock Modal */}
      {isAddStockModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-[#132642] to-[#1e3a5f] px-6 py-4 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2">
                <Boxes className="w-5 h-5 text-sky-200" />
                <div>
                  <h3 className="font-bold text-base leading-tight">
                    {editingStockEntry ? "ফিড স্টক সম্পাদনা (Edit Feed Stock)" : "নতুন ফিড স্টক যোগ (Add Feed Stock)"}
                  </h3>
                  <p className="text-[11px] text-sky-100 font-normal">ফিড সরাসরি স্টকে যুক্ত করুন (বস্তা, কেজি বা গ্রাম)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddStockModalOpen(false)}
                className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-colors shadow-xs cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form Body */}
            <form onSubmit={handleAddStockSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-5 sm:p-6 overflow-y-auto flex-1 min-h-0 space-y-4 text-xs">
                {editingStockEntry && editingStockEntry.purchases_list && editingStockEntry.purchases_list.length > 1 && (
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <label className="block font-bold text-slate-700 dark:text-slate-300">
                      কোন ক্রয় চালানটি সম্পাদনা করবেন? ({editingStockEntry.purchases_list.length}টি চালান)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {editingStockEntry.purchases_list.map((pi) => (
                        <button
                          key={pi.id}
                          type="button"
                          onClick={() => populateStockFormFromPurchase(pi, editingStockEntry)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                            selectedEditPurchaseId === pi.id
                              ? "bg-[#1e3a5f] text-white border-[#1e3a5f]"
                              : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-500"
                          }`}
                        >
                          {pi.purchase_id} • {pi.bought_bags} বস্তা @ ৳{pi.cost_price}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {/* Category Selection */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                    ফিড ক্যাটাগরি <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => handleSelectAddStockCategory("POULTRY")}
                      className={`h-[42px] px-3 rounded-xl border flex items-center justify-center gap-2 font-medium text-xs transition-all cursor-pointer ${
                        addStockCategory === "POULTRY"
                          ? "bg-orange-50 dark:bg-orange-950/50 border-orange-500 text-orange-700 dark:text-orange-300 shadow-xs"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      <Egg className="w-4 h-4 text-orange-600" />
                      <span>মুরগির ফিড (Poultry Feed)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectAddStockCategory("FISH")}
                      className={`h-[42px] px-3 rounded-xl border flex items-center justify-center gap-2 font-medium text-xs transition-all cursor-pointer ${
                        addStockCategory === "FISH"
                          ? "bg-sky-50 dark:bg-sky-950/50 border-sky-500 text-sky-700 dark:text-sky-300 shadow-xs"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      <Fish className="w-4 h-4 text-sky-600" />
                      <span>মাছের ফিড (Fish Feed)</span>
                    </button>
                  </div>
                </div>

                {/* Feed Product Select with Quick Add (+) Button (Req 10) */}
                {!editingStockEntry && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      ফিড/পণ্য নির্বাচন করুন (Stock Synced)
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <CustomSelect
                          options={(data?.feed_products || [])
                            .filter((p) =>
                              addStockCategory === "FISH" ? p.target_type === "FISH" : p.target_type !== "FISH"
                            )
                            .map((p) => ({
                              value: String(p.id),
                              label: p.product_name,
                              subLabel: `বর্তমান স্টক: ${p.quantity} বস্তা (${p.bag_weight_kg} কেজি)`,
                            }))}
                          value={addStockProductId}
                          onChange={(v) => {
                            setAddStockProductId(String(v));
                            const matched = (data?.feed_products || []).find((p) => String(p.id) === String(v));
                            if (matched) {
                              setAddStockBagWeight(String(matched.bag_weight_kg || 50));
                              if (matched.cost_price > 0) setAddStockCostPrice(String(matched.cost_price));
                            }
                          }}
                          placeholder="ফিড পণ্য নির্বাচন করুন"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickFeedForm({
                            product_name: "",
                            category: addStockCategory,
                            bag_weight_kg: addStockCategory === "FISH" ? "25" : "50",
                            cost_price: addStockCostPrice || "3100",
                            sell_price: String((parseFloat(addStockCostPrice) || 3100) + 150),
                          });
                          setIsQuickFeedModalOpen(true);
                        }}
                        className="w-[42px] h-[42px] rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white flex items-center justify-center shrink-0 shadow-xs cursor-pointer transition-colors"
                        title="নতুন ফিড পণ্য তৈরি করুন"
                      >
                        <Plus className="w-5 h-5 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Supplier Select with Quick Add (+) Button */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                    সরবরাহকারী নির্বাচন করুন (Supplier) <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <CustomSelect
                        options={suppliersList.map((s) => ({
                          value: String(s.id),
                          label: s.name,
                          subLabel: `${s.company ? `${s.company} • ` : ""}${s.mobile || ""}`,
                          badge:
                            (s.purchase_payable_amount || 0) > 0
                              ? `বকেয়া: ${formatBdCurrency(s.purchase_payable_amount || 0)}`
                              : undefined,
                        }))}
                        value={addStockSupplierId}
                        onChange={(v) => setAddStockSupplierId(String(v))}
                        placeholder="-- সরবরাহকারী বেছে নিন --"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSupplierModalOpen(true)}
                      className="w-[42px] h-[42px] rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white flex items-center justify-center shrink-0 shadow-xs cursor-pointer transition-colors"
                      title="নতুন সরবরাহকারী যোগ করুন"
                    >
                      <Plus className="w-5 h-5 stroke-[2.5]" />
                    </button>
                  </div>
                </div>

                {/* Auto Carryover Banner if Supplier has Excess Egg Credit */}
                {supplierExcessCredit.taka > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 space-y-1">
                    <div className="font-bold text-xs flex items-center justify-between">
                      <span>পূর্বের অতিরিক্ত ডিম বিনিময়ের পাওনা রয়েছে!</span>
                      <span className="font-black text-amber-700 dark:text-amber-300">
                        {formatBdCurrency(supplierExcessCredit.taka)}
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-800/90 dark:text-amber-300/80 m-0">
                      এই ফিড স্টক সংরক্ষণ করলে পূর্বের অতিরিক্ত পাওনা ({supplierExcessCredit.eggs} পিস ডিম সমতুল্য) স্বয়ংক্রিয়ভাবে এই মাসের ফিড বিল থেকে কেটে শোধ হবে।
                    </p>
                  </div>
                )}

                {/* Unit, Amount & Compound Extra Kg (Req 6) */}
                <div className="grid grid-cols-12 gap-2.5">
                  <div className={addStockUnit === "mon" || addStockUnit === "bag" ? "col-span-5" : "col-span-6"}>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      স্টক একক (Unit) <span className="text-red-500">*</span>
                    </label>
                    <CustomSelect
                      options={[
                        { value: "bag", label: "বস্তা (Bag)" },
                        { value: "mon", label: "মণ (৪০ কেজি)" },
                        { value: "kg", label: "কেজি (Kg)" },
                        { value: "gram", label: "গ্রাম (Gram)" },
                      ]}
                      value={addStockUnit}
                      onChange={(v) => {
                        setAddStockUnit(v as "bag" | "kg" | "gram" | "mon");
                        if (v !== "mon" && v !== "bag") setAddStockExtraKg("");
                      }}
                      placeholder="একক নির্বাচন করুন"
                    />
                  </div>
                  <div className={addStockUnit === "mon" || addStockUnit === "bag" ? "col-span-4" : "col-span-6"}>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      পরিমাণ ({addStockUnit === "bag" ? "বস্তা" : addStockUnit === "mon" ? "মণ" : addStockUnit === "kg" ? "কেজি" : "গ্রাম"}) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="যেমন: ১০"
                      value={addStockAmount}
                      onChange={(e) => setAddStockAmount(e.target.value)}
                      required
                      className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-gray-900 dark:text-white focus:outline-[#1e3a5f] font-bold"
                    />
                  </div>
                  {(addStockUnit === "mon" || addStockUnit === "bag") && (
                    <div className="col-span-3">
                      <label className="block text-xs font-semibold text-amber-700 dark:text-amber-400 mb-1.5">
                        + কেজি
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="0"
                        value={addStockExtraKg}
                        onChange={(e) => setAddStockExtraKg(e.target.value)}
                        className="w-full h-[42px] px-2.5 rounded-xl bg-amber-50/40 dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-xs text-amber-800 dark:text-amber-300 font-bold"
                      />
                    </div>
                  )}
                </div>

                {/* Bag Weight & Cost Price */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      প্রতি বস্তার সাইজ (কেজি)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="1"
                      placeholder="৫০"
                      value={addStockBagWeight}
                      onChange={(e) => setAddStockBagWeight(e.target.value)}
                      className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-gray-900 dark:text-white focus:outline-[#1e3a5f]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      ক্রয় দর প্রতি বস্তা (৳)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="যেমন: ৩২০০"
                      value={addStockCostPrice}
                      onChange={(e) => setAddStockCostPrice(e.target.value)}
                      className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-gray-900 dark:text-white focus:outline-[#1e3a5f]"
                    />
                  </div>
                </div>

                {/* Paid Amount & Payment Method */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      নগদ পরিশোধ (Paid ৳)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="0 (বাকিতে/ডিম বিনিময়ে)"
                      value={addStockPaidAmount}
                      onChange={(e) => setAddStockPaidAmount(e.target.value)}
                      className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-gray-900 dark:text-white focus:outline-[#1e3a5f] font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      পেমেন্ট মাধ্যম
                    </label>
                    <CustomSelect
                      options={[
                        { value: "Cash", label: "নগদ (Cash)" },
                        { value: "bKash", label: "বিকাশ (bKash)" },
                        { value: "Nagad", label: "নগদ (Nagad)" },
                        { value: "Bank", label: "ব্যাংক (Bank)" },
                      ]}
                      value={addStockPaymentMethod}
                      onChange={(v) => setAddStockPaymentMethod(String(v))}
                      placeholder="মাধ্যম নির্বাচন করুন"
                    />
                  </div>
                </div>

                {/* Live Unit Conversion Summary Box */}
                <div className="bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-[#1e3a5f]/70 rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between border-b border-sky-100 dark:border-[#1e3a5f]/50 pb-2">
                    <span className="text-[#1e3a5f] dark:text-sky-300 font-medium">ইনপুট পরিমাণ:</span>
                    <span className="font-bold text-sky-950 dark:text-sky-100 font-mono">
                      {addStockAmount || 0} {addStockUnit === "bag" ? "বস্তা" : addStockUnit === "mon" ? "মণ" : addStockUnit === "kg" ? "কেজি" : "গ্রাম"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                    <div className="p-2 bg-white/70 dark:bg-slate-800/70 rounded-lg border border-sky-100 dark:border-[#132642]/40">
                      <span className="text-slate-500 block">মোট বস্তা রূপান্তর:</span>
                      <span className="font-bold text-[#1e3a5f] dark:text-sky-300 text-xs">
                        {computedStockInValues.computedBags.toFixed(2)} বস্তা
                      </span>
                    </div>
                    <div className="p-2 bg-white/70 dark:bg-slate-800/70 rounded-lg border border-sky-100 dark:border-[#132642]/40">
                      <span className="text-slate-500 block">মোট কেজি রূপান্তর:</span>
                      <span className="font-bold text-[#1e3a5f] dark:text-sky-300 text-xs">
                        {computedStockInValues.computedKg.toFixed(2)} কেজি
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1 pt-1 border-t border-sky-100 dark:border-[#1e3a5f]/50 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-[#1e3a5f] dark:text-sky-300 font-medium">মোট খাদ্য স্টক মূল্য:</span>
                      <span className="font-bold text-[#132642] dark:text-sky-200 font-mono text-sm">
                        {formatBdCurrency(computedStockInValues.totalCost)}
                      </span>
                    </div>
                    {supplierExcessCredit.taka > 0 && (
                      <div className="flex justify-between items-center text-amber-700 dark:text-amber-300 font-bold">
                        <span>পূর্বের ডিম পাওনা কর্তন:</span>
                        <span className="font-mono">
                          - {formatBdCurrency(Math.min(supplierExcessCredit.taka, Math.max(0, computedStockInValues.totalCost - (parseFloat(addStockPaidAmount) || 0))))}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-center text-rose-700 dark:text-rose-400 font-bold">
                      <span>সাপ্লায়ার বকেয়া (Due):</span>
                      <span className="font-mono">
                        {formatBdCurrency(
                          Math.max(
                            0,
                            computedStockInValues.totalCost -
                              (parseFloat(addStockPaidAmount) || 0) -
                              Math.min(
                                supplierExcessCredit.taka,
                                Math.max(0, computedStockInValues.totalCost - (parseFloat(addStockPaidAmount) || 0))
                              )
                          )
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Stock In Date & Note */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">স্টক ইন তারিখ</label>
                    <CustomDatePicker
                      value={addStockDate}
                      onChange={setAddStockDate}
                      placeholder="তারিখ নির্বাচন করুন"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">মন্তব্য (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      placeholder="স্টক ইন সোর্স বা নোট"
                      value={addStockNote}
                      onChange={(e) => setAddStockNote(e.target.value)}
                      className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-gray-900 dark:text-white focus:outline-[#1e3a5f]"
                    />
                  </div>
                </div>

                {!editingStockEntry && (
                  <label className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addStockAddToInventory}
                      onChange={(e) => setAddStockAddToInventory(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-[#1e3a5f]"
                    />
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 leading-snug">
                      গুদামের ফিড স্টকে যোগ করুন (সরাসরি মহাজন থেকে এনে বিক্রি করলে টিক তুলে দিন — শুধু মহাজনের হিসাব/বকেয়া যোগ হবে)
                    </span>
                  </label>
                )}
              </div>

              {/* Sticky Flush Footer */}
              <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 z-10">
                <button
                  type="button"
                  onClick={() => setIsAddStockModalOpen(false)}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white font-semibold text-xs transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={addStockSubmitting}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  {addStockSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>স্টক ইন সংরক্ষণ করুন (Save Stock)</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Issue Voucher Modal */}
      {viewIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white p-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center">
                  <Utensils className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm tracking-tight">খাবার বিতরণ ভাউচার (Feed Distribution Voucher)</h3>
                  <p className="text-[11px] text-sky-100 font-mono mt-0.5">{viewIssue.issue_no}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewIssue(null)}
                className="w-7 h-7 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">খাদ্যের নাম:</span>
                  <span className="font-bold text-slate-800 dark:text-white">{viewIssue.product_name || "ফিড পণ্য"}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">গন্তব্য / প্রাপক:</span>
                  <span className="whitespace-nowrap inline-flex items-center shrink-0 font-bold px-2 py-0.5 rounded-full text-[11px] bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-[#1e3a5f]">
                    {viewIssue.destination}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">হস্তান্তরের তারিখ:</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{viewIssue.date}</span>
                </div>
                {viewIssue.feeding_time && viewIssue.feeding_time !== "—" && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">খাবার প্রদানের বেলা:</span>
                    <span className="font-bold text-amber-700 dark:text-amber-400">{viewIssue.feeding_time}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
                  <span className="text-slate-500 block text-[11px]">স্থানান্তরিত বস্তা</span>
                  <span className="text-lg font-black text-slate-800 dark:text-white mt-1 block">
                    {viewIssue.bags} <span className="text-xs font-normal">বস্তা</span>
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">মোট {viewIssue.total_kg} কেজি</span>
                </div>
                <div className="p-3 rounded-xl bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200 dark:border-[#1e3a5f]/60">
                  <span className="text-[#1e3a5f] dark:text-sky-400 block text-[11px] font-bold">স্থানান্তরিত মোট ব্যয়</span>
                  <span className="text-lg font-black text-[#1e3a5f] dark:text-sky-300 mt-1 block">
                    {formatBdCurrency(viewIssue.total_cost)}
                  </span>
                  <span className="text-[11px] text-[#1e3a5f] dark:text-sky-400 font-mono">
                    ৳{viewIssue.unit_cost_per_kg.toFixed(2)} / কেজি
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end items-center shrink-0">
              <button
                type="button"
                onClick={() => setViewIssue(null)}
                className="h-[38px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Issue Confirmation Modal */}
      {deleteIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden flex flex-col">
            <div className="bg-rose-600 text-white p-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <Trash2 className="w-5 h-5" />
                <h3 className="font-bold text-sm">হস্তান্তর রেকর্ড বাতিল ও স্টক রিভার্স</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteIssue(null)}
                className="w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 text-xs text-slate-700 dark:text-slate-300 space-y-3">
              <p>
                আপনি কি নিশ্চিত যে চালান নম্বর <strong className="font-mono text-rose-600">{deleteIssue.issue_no}</strong>-এর হস্তান্তর বাতিল করতে চান?
              </p>
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 font-medium">
                বাতিল করলে <strong>{deleteIssue.bags} বস্তা ফিড</strong> স্বয়ংক্রিয়ভাবে সেন্ট্রাল ইনভেন্টরি স্টকে ফেরত যোগ হবে এবং সংশ্লিষ্ট খামার/শেডের বরাদ্দকৃত ব্যয় সমন্বয় হবে।
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDeleteIssue(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 font-semibold text-xs text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteIssue}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>হ্যাঁ, বাতিল নিশ্চিত করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Quick Add Feed Product Modal (+ button beside Feed Product select — Req 10) */}
      {isQuickFeedModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden">
            <div className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-amber-300" />
                <h3 className="font-bold text-sm m-0 text-white">নতুন ফিড পণ্য যোগ করুন</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickFeedModalOpen(false)}
                className="w-7 h-7 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleQuickCreateFeedProduct} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  ফিডের নাম <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={quickFeedForm.product_name}
                  onChange={(e) => setQuickFeedForm((p) => ({ ...p, product_name: e.target.value }))}
                  placeholder="যেমন: সিপি সোনালী স্টার্টার ফিড (৫০ কেজি)"
                  className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">ফিডের ধরন</label>
                  <CustomSelect
                    value={quickFeedForm.category}
                    onChange={(v) =>
                      setQuickFeedForm((p) => ({
                        ...p,
                        category: v as "POULTRY" | "FISH",
                        bag_weight_kg: v === "FISH" ? "25" : "50",
                      }))
                    }
                    options={[
                      { value: "POULTRY", label: "মুরগির ফিড (৯০%)" },
                      { value: "FISH", label: "মাছের ফিড (১০%)" },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">বস্তা ওজন (কেজি)</label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={quickFeedForm.bag_weight_kg}
                    onChange={(e) => setQuickFeedForm((p) => ({ ...p, bag_weight_kg: e.target.value }))}
                    className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">ক্রয় দর / বস্তা (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={quickFeedForm.cost_price}
                    onChange={(e) => setQuickFeedForm((p) => ({ ...p, cost_price: e.target.value }))}
                    className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">বিক্রয় দর / বস্তা (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={quickFeedForm.sell_price}
                    onChange={(e) => setQuickFeedForm((p) => ({ ...p, sell_price: e.target.value }))}
                    className="w-full h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsQuickFeedModalOpen(false)}
                  className="h-[38px] px-4 rounded-xl bg-red-600 text-white font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={quickFeedSubmitting}
                  className="h-[38px] px-5 rounded-xl bg-[#1e3a5f] text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {quickFeedSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>সংরক্ষণ ও নির্বাচন করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add Supplier Modal (opened from + button in Add Feed Stock) */}
      <SupplierModal
        isOpen={isSupplierModalOpen}
        onClose={() => setIsSupplierModalOpen(false)}
        onSupplierCreated={(created: SupplierData) => {
          setSuppliersList((prev) => [
            {
              id: Number(created.id),
              name: created.name,
              company: created.company,
              mobile: created.mobile,
              purchase_payable_amount: created.purchase_payable_amount || 0,
            },
            ...prev.filter((s) => s.id !== Number(created.id)),
          ]);
          setAddStockSupplierId(String(created.id));
          toast.success(`সরবরাহকারী "${created.name}" সফলভাবে যুক্ত হয়েছে!`, "সফল");
        }}
      />

      {/* 4. Dedicated Print-Only Voucher Layout */}
      {viewIssue && (
        <div className="print-only print-flex text-black bg-white">
          <div>
          <div className="border-b-2 border-[#1e3a5f] pb-2 mb-3 text-center space-y-1">
            <div className="flex justify-center">
              <BrandPrintLogo size="lg" />
            </div>
            <p className="text-[10.5px] text-slate-600 font-medium m-0">মেরিল রোড, সরদারপাড়া, পাবনা সদর, পাবনা • ০১৭৮৭-২২২৫৯৪</p>
            <h2 className="text-xs font-bold text-slate-800 m-0 uppercase tracking-wider">
              ফিড অভ্যন্তরীণ হস্তান্তর ভাউচার (FEED ISSUE VOUCHER)
            </h2>
            <div className="flex justify-center gap-4 text-[10px] text-slate-600">
              <span>ভাউচার নং: <strong className="text-slate-900 font-mono">{viewIssue.issue_no}</strong></span>
              <span>তারিখ: <strong>{new Date(viewIssue.date).toLocaleDateString("en-GB")}</strong></span>
            </div>
          </div>

          <table className="w-full text-left border-collapse text-xs mb-4">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-900 text-slate-900 font-bold">
                <th className="border border-slate-300 p-[10px]">ফিডের বিবরণ ও সাইজ</th>
                <th className="border border-slate-300 p-[10px]">গন্তব্য / ব্যাচ</th>
                <th className="border border-slate-300 text-center p-[10px]">বস্তা</th>
                <th className="border border-slate-300 text-center p-[10px]">মোট কেজি</th>
                <th className="border border-slate-300 text-right p-[10px]">কেজি প্রতি দর</th>
                <th className="border border-slate-300 text-right p-[10px]">স্থানান্তরিত ব্যয়</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-slate-300 font-bold p-[10px]">{viewIssue.product_name}</td>
                <td className="border border-slate-300 p-[10px]">{viewIssue.destination}</td>
                <td className="border border-slate-300 text-center font-bold p-[10px]">{viewIssue.bags} বস্তা</td>
                <td className="border border-slate-300 text-center p-[10px]">{viewIssue.total_kg} কেজি</td>
                <td className="border border-slate-300 text-right p-[10px]">৳{viewIssue.unit_cost_per_kg.toFixed(2)}</td>
                <td className="border border-slate-300 text-right font-bold p-[10px]">{formatBdCurrency(viewIssue.total_cost)}</td>
              </tr>
            </tbody>
          </table>
          </div>

          <div className="mt-auto pt-8 break-inside-avoid grid grid-cols-3 gap-8 text-center text-xs text-slate-700">
            <div className="border-t border-slate-400 pt-1">প্রস্তুতকারক</div>
            <div className="border-t border-slate-400 pt-1">গ্রহীতা</div>
            <div className="border-t border-slate-400 pt-1">অনুমোদনকারী</div>
          </div>
        </div>
      )}

      {/* Delete Feed Stock Confirmation Modal */}
      {deleteStockEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden">
            <div className="bg-gradient-to-r from-[#132642] to-[#1e3a5f] px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <AlertCircle className="w-5 h-5 text-amber-300" />
                <span>ফিড স্টক মুছে ফেলার নিশ্চিতকরণ</span>
              </div>
              <button
                type="button"
                onClick={() => setDeleteStockEntry(null)}
                className="w-7 h-7 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-700 dark:text-slate-300">
              {deleteStockEntry.purchases_list && deleteStockEntry.purchases_list.length > 1 && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <label className="block font-bold text-slate-700 dark:text-slate-300">
                    কোন চালানটি মুছে ফেলবেন?
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {deleteStockEntry.purchases_list.map((pi) => (
                      <button
                        key={pi.id}
                        type="button"
                        onClick={() => setSelectedDeletePurchaseId(pi.id)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          selectedDeletePurchaseId === pi.id
                            ? "bg-red-600 text-white border-red-600"
                            : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {pi.purchase_id} • {pi.bought_bags} বস্তা ({formatBdCurrency(pi.total_bill)})
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <p>
                আপনি কি নিশ্চিতভাবে{" "}
                <strong className="text-slate-900 dark:text-white">{deleteStockEntry.supplier_name}</strong>{" "}
                এর নির্বাচিত ফিড স্টক চালানটি মুছে ফেলতে চান?
              </p>
              <p className="text-rose-600 dark:text-rose-400 font-semibold">
                মুছে ফেললে স্টক ও সরবরাহকারীর হিসাব থেকে সমন্বয় হবে। (ডিম বিনিময় যুক্ত থাকলে মুছে ফেলা যাবে না।)
              </p>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteStockEntry(null)}
                disabled={deletingStock}
                className="h-[36px] px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleDeleteStockEntry}
                disabled={deletingStock}
                className="h-[36px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deletingStock && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>হ্যাঁ, মুছে ফেলুন</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}