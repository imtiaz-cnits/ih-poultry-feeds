"use client";
import { BrandPrintLogo } from "@/components/brand-print-logo";
import { PrintModalPortal } from "@/components/print-modal-portal";

import { useEffect, useState } from "react";
import {
  Truck,
  Plus,
  Search,
  Receipt,
  Printer,
  X,
  Loader2,
  Trash2,
  ArrowRight,
  Eye,
  CheckCircle,
  AlertCircle,
  FileText,
  Calendar,
  RotateCcw,
  Pencil,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { formatBdCurrency, formatBdDate } from "@/lib/utils";
import { formatBoxAndPcs, formatTileOrItemQty, formatUnitBangla } from "@/lib/tiles-calculator";
import { CustomDatePicker } from "@/components/ui/date-picker";
import { CustomSelect } from "@/components/ui/custom-select";
import { useToast } from "@/components/ui/toast";
import { Pagination, DeleteConfirmModal, TableSkeleton , PageSkeleton } from "@/components/ui";
import { SupplierModal } from "@/components/suppliers/supplier-modal";
import { SharePrintButton } from "@/components/share-print-button";
import { AddProductModal } from "@/components/pos/add-product-modal";

interface PurchaseItem {
  product_id: number;
  product_name: string;
  quantity: number;
  cost_price: number;
  unit: string;
  selected_unit?: string;
  tile_size?: string | null;
  sqft_per_box?: number | null;
  pcs_per_box?: number | null;
  grade?: string | null;
  category?: string | null;
}

function getProductCategoryType(p: { product_name?: string; category?: string }): "EGGS" | "FISH" | "CHICKEN" | "FEED" | "CORN" | "OTHER" {
  const name = (p.product_name || "").toLowerCase();
  const cat = (p.category || "").toLowerCase();
  if (name.includes("feed") || name.includes("ফিড") || name.includes("খাবার") || cat.includes("feed")) return "FEED";
  if (name.includes("corn") || name.includes("maize") || name.includes("ভুট্টা") || cat.includes("corn") || cat.includes("ভুট্টা")) return "CORN";
  if (name.includes("dim") || name.includes("ডিম") || cat.includes("egg") || cat.includes("ডিম")) return "EGGS";
  if (name.includes("mach") || name.includes("মাছ") || name.includes("fish") || cat.includes("fish") || cat.includes("মাছ")) return "FISH";
  if (name.includes("murgi") || name.includes("মুরগি") || name.includes("বাচ্চা") || name.includes("chick") || cat.includes("chicken") || cat.includes("chick") || cat.includes("poultry")) return "CHICKEN";
  return "OTHER";
}

function getAllowedUnits(type: "EGGS" | "FISH" | "CHICKEN" | "FEED" | "CORN" | "OTHER", defaultUnit?: string): string[] {
  if (type === "EGGS") return ["পিস", "হালি", "ডজন", "খাঁচা"];
  if (type === "FISH") return ["কেজি", "মণ", "গ্রাম", "পিস"];
  if (type === "CHICKEN") return ["পিস", "কেজি"];
  if (type === "FEED" || type === "CORN") return ["বস্তা", "মণ", "কেজি", "গ্রাম"];
  return [defaultUnit || "পিস", "বস্তা", "মণ", "কেজি", "গ্রাম", "বোতল", "পিস"].filter((v, i, a) => a.indexOf(v) === i);
}

interface Purchase {
  id: number;
  purchase_id: string;
  referance_no?: string | null;
  date?: string | null;
  grand_subtotal: number;
  delivery_charge: number;
  paid_amount: number;
  due_amount: number;
  supplier: {
    id: number;
    name: string;
    company: string;
    mobile: string;
  } | null;
  total_items: number;
  details: Array<{
    id: number;
    product_name: string;
    quantity: number;
    cost_price: number;
    subtotal: number;
    unit: string;
    tile_size?: string | null;
    sqft_per_box?: number | null;
    pcs_per_box?: number | null;
    grade?: string | null;
  }>;
  payments: Array<{
    id: number;
    paid_amount: number;
    payment_method: string;
    payment_status: string;
    transaction_id?: string | null;
  }>;
}

interface Supplier {
  id: number;
  name: string;
  company: string;
  mobile: string;
  purchase_payable_amount: number;
  supplier_status?: string;
}

interface Product {
  id: number;
  product_name: string;
  cost_price: number;
  quantity: number;
  unit: string;
  tile_size?: string | null;
  sqft_per_box?: number | null;
  pcs_per_box?: number | null;
  grade?: string | null;
  primary_code?: string;
  display_codes?: string;
  brand?: string;
  category?: string;
}

export default function PurchasesPage() {
  const { toast } = useToast();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Modals
  const [isNewPurchaseOpen, setIsNewPurchaseOpen] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<Purchase | null>(null);
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [selectedPurchase, setSelectedPurchase] = useState<Purchase | null>(null);

  // Metadata for Quick Product Modal
  const [categories, setCategories] = useState<Array<{ id: number; category_name: string }>>([]);
  const [brands, setBrands] = useState<Array<{ id: number; name: string }>>([]);
  const [units, setUnits] = useState<Array<{ id: number; unit_name: string }>>([]);

  // Delete Confirm Modal State
  const [purchaseToDelete, setPurchaseToDelete] = useState<Purchase | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // New purchase form
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [deliveryCharge, setDeliveryCharge] = useState("0");
  const [paidAmount, setPaidAmount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [transactionId, setTransactionId] = useState("");

  // Cart items for new purchase
  const [newItems, setNewItems] = useState<PurchaseItem[]>([]);
  const [selectedProdId, setSelectedProdId] = useState("");
  const [tempQty, setTempQty] = useState("1");
  const [tempUnit, setTempUnit] = useState("Pcs");
  const [tempCost, setTempCost] = useState("");

  const getProductUnitOptions = (prodName: string, category?: string | null, defaultUnit?: string): string[] => {
    const type = getProductCategoryType({ product_name: prodName, category: category || "" });
    if (type === "FEED" || type === "CORN") {
      return ["বস্তা", "মণ", "কেজি", "গ্রাম"];
    }
    if (type === "EGGS") {
      return ["পিস", "হালি", "ডজন", "খাঁচা"];
    }
    if (type === "FISH") {
      return ["কেজি", "মণ", "গ্রাম", "পিস"];
    }
    if (type === "CHICKEN") {
      return ["পিস", "কেজি"];
    }
    return [formatUnitBangla(defaultUnit || "পিস"), "মণ", "কেজি", "গ্রাম", "বস্তা", "বোতল", "পিস"].filter((v, i, a) => a.indexOf(v) === i);
  };

  const handleUpdateRowQty = (index: number, newQty: number) => {
    setNewItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], quantity: Math.max(0, newQty) };
      return copy;
    });
  };

  const handleUpdateRowCost = (index: number, newCost: number) => {
    setNewItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], cost_price: Math.max(0, newCost) };
      return copy;
    });
  };

  const handleUpdateRowUnit = (index: number, newUnit: string) => {
    setNewItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], unit: newUnit };
      return copy;
    });
  };

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchProducts = async () => {
    try {
      const res = await fetch("/api/products?limit=all");
      const json = await res.json();
      if (json.status === "success" && Array.isArray(json.data)) {
        setProducts(json.data);
      }
    } catch (e) {
      console.error("Error fetching products:", e);
    }
  };

  const fetchSuppliers = async () => {
    try {
      const res = await fetch("/api/suppliers");
      const json = await res.json();
      if (json.status === "success" && Array.isArray(json.data)) {
        setSuppliers(json.data);
      }
    } catch (e) {
      console.error("Error fetching suppliers:", e);
    }
  };

  const fetchMetadata = async () => {
    try {
      const [catRes, brandRes, unitRes] = await Promise.allSettled([
        fetch("/api/categories").then((r) => r.json()),
        fetch("/api/brands").then((r) => r.json()),
        fetch("/api/units").then((r) => r.json()),
      ]);
      if (catRes.status === "fulfilled" && catRes.value.status === "success" && Array.isArray(catRes.value.data)) {
        setCategories(catRes.value.data);
      }
      if (brandRes.status === "fulfilled" && brandRes.value.status === "success" && Array.isArray(brandRes.value.data)) {
        setBrands(brandRes.value.data);
      }
      if (unitRes.status === "fulfilled" && unitRes.value.status === "success" && Array.isArray(unitRes.value.data)) {
        setUnits(unitRes.value.data);
      }
    } catch (e) {
      console.error("Error fetching metadata:", e);
    }
  };

  const loadData = async (silent?: boolean | unknown) => {
    try {
      if (silent !== true) setLoading(true);
      const [purRes, supRes, prodRes] = await Promise.allSettled([
        fetch(`/api/purchases?search=${encodeURIComponent(search)}`).then((r) => r.json()),
        fetch("/api/suppliers").then((r) => r.json()),
        fetch("/api/products?limit=all").then((r) => r.json()),
      ]);

      if (purRes.status === "fulfilled" && purRes.value.status === "success") {
        setPurchases(purRes.value.data);
      }
      if (supRes.status === "fulfilled" && supRes.value.status === "success") {
        setSuppliers(supRes.value.data);
      }
      if (prodRes.status === "fulfilled" && prodRes.value.status === "success") {
        setProducts(prodRes.value.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setHasLoaded(true);
    }
  };

  useEffect(() => {
    fetchMetadata();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData(hasLoaded);
    }, hasLoaded ? 250 : 0);
    return () => clearTimeout(timer);
  }, [search]);

  // Ensure fresh products & suppliers whenever the stock in modal opens
  useEffect(() => {
    if (isNewPurchaseOpen) {
      fetchProducts();
      fetchSuppliers();
      fetchMetadata();
    }
  }, [isNewPurchaseOpen]);

  const handleDeletePurchase = (p: Purchase) => {
    setDeleteError(null);
    setPurchaseToDelete(p);
  };

  const handleOpenEdit = (p: Purchase) => {
    setEditingPurchase(p);
    setSelectedSupplierId(String(p.supplier?.id || ""));
    setReferenceNo(p.referance_no || "");
    setPurchaseDate(p.date ? p.date.split("T")[0] : new Date().toISOString().split("T")[0]);
    setDeliveryCharge(String(p.delivery_charge || 0));
    setPaidAmount(String(p.paid_amount || 0));
    setPaymentMethod(p.payments?.[0]?.payment_method || "Cash");
    setTransactionId(p.payments?.[0]?.transaction_id || "");
    setErrorMsg(null);

    const mappedItems: PurchaseItem[] = (p.details || []).map((d) => ({
      product_id: (d as any).product_id || (d as any).id,
      product_name: d.product_name,
      quantity: d.quantity,
      cost_price: d.cost_price,
      unit: d.unit || "Pcs",
      tile_size: d.tile_size,
      sqft_per_box: d.sqft_per_box,
      pcs_per_box: d.pcs_per_box,
      grade: d.grade,
    }));
    setNewItems(mappedItems);
    setIsNewPurchaseOpen(true);
  };

  const confirmDeletePurchase = async () => {
    if (!purchaseToDelete) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/purchases/${purchaseToDelete.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.status === "success") {
        toast.success("Purchase record deleted and stock reverted successfully!");
        setPurchaseToDelete(null);
        setCurrentPage(1);
        loadData();
      } else {
        setDeleteError(data?.message || `Failed to delete purchase record (Status ${res.status})`);
      }
    } catch (err: any) {
      setDeleteError(err?.message || "Communication error deleting purchase");
    } finally {
      setIsDeleting(false);
    }
  };

  // Handle adding product line to new purchase dynamically
  const handleAddLineItem = () => {
    if (!selectedProdId) {
      toast.error("অনুগ্রহ করে যোগ করার জন্য একটি পণ্য নির্বাচন করুন", "সতর্কতা");
      return;
    }
    const prod = products.find((p) => String(p.id) === String(selectedProdId));
    if (!prod) {
      toast.error("নির্বাচিত পণ্যটি পাওয়া যায়নি। তালিকা থেকে পুনরায় নির্বাচন করুন।", "সতর্কতা");
      return;
    }

    const qty = parseFloat(tempQty) || 0;
    if (qty <= 0) {
      toast.error("পণ্যের পরিমাণ অবশ্যই ০-এর বেশি হতে হবে", "সতর্কতা");
      return;
    }

    const cost = tempCost !== "" ? parseFloat(tempCost) || 0 : prod.cost_price;
    const chosenUnit = tempUnit || prod.unit || "Pcs";

    const existingIndex = newItems.findIndex((i) => i.product_id === prod.id && i.unit === chosenUnit);
    if (existingIndex > -1) {
      const copy = [...newItems];
      copy[existingIndex].quantity += qty;
      copy[existingIndex].cost_price = cost;
      setNewItems(copy);
      toast.success(`${prod.product_name}-এর পরিমাণ বৃদ্ধি করা হয়েছে (${copy[existingIndex].quantity} ${chosenUnit})`);
    } else {
      setNewItems([
        ...newItems,
        {
          product_id: prod.id,
          product_name: prod.product_name,
          tile_size: prod.tile_size,
          sqft_per_box: prod.sqft_per_box,
          pcs_per_box: prod.pcs_per_box,
          category: prod.category,
          grade: prod.grade,
          quantity: qty,
          cost_price: cost,
          unit: chosenUnit,
        },
      ]);
      toast.success(`${prod.product_name} সফলভাবে তালিকায় যোগ করা হয়েছে`);
    }

    setSelectedProdId("");
    setTempQty("1");
    setTempCost("");
  };

  const handleProductCreated = (newProd: any) => {
    const mappedProduct: Product = {
      id: Number(newProd.id),
      product_name: newProd.product_name,
      cost_price: Number(newProd.cost_price || 0),
      quantity: Number(newProd.quantity || 0),
      unit: newProd.unit || "Pcs",
      tile_size: newProd.tile_size || null,
      sqft_per_box: newProd.sqft_per_box ? Number(newProd.sqft_per_box) : null,
      pcs_per_box: newProd.pcs_per_box ? Number(newProd.pcs_per_box) : null,
      grade: newProd.grade || null,
      primary_code: newProd.primary_code || (Array.isArray(newProd.product_code) ? newProd.product_code[0] : newProd.product_code) || "",
      brand: newProd.brand || "N/A",
      category: newProd.category || "N/A",
    };

    setProducts((prev) => [mappedProduct, ...prev.filter((p) => p.id !== mappedProduct.id)]);
    setSelectedProdId(String(mappedProduct.id));
    setTempCost(String(mappedProduct.cost_price));
    setTempQty("1");
    toast.success(`নতুন পণ্য "${mappedProduct.product_name}" সফলভাবে তৈরি হয়েছে এবং নির্বাচন করা হয়েছে!`);
  };

  const handleRemoveLineItem = (prodId: number) => {
    setNewItems(newItems.filter((i) => i.product_id !== prodId));
  };

  const handleUpdateItemQty = (idx: number, qty: number) => {
    setNewItems((prev) => {
      const copy = [...prev];
      if (copy[idx]) {
        copy[idx] = { ...copy[idx], quantity: Math.max(0, qty) };
      }
      return copy;
    });
  };

  const handleUpdateItemCost = (idx: number, cost: number) => {
    setNewItems((prev) => {
      const copy = [...prev];
      if (copy[idx]) {
        copy[idx] = { ...copy[idx], cost_price: Math.max(0, cost) };
      }
      return copy;
    });
  };

  const handleUpdateItemUnit = (idx: number, unit: string) => {
    setNewItems((prev) => {
      const copy = [...prev];
      if (copy[idx]) {
        copy[idx] = { ...copy[idx], unit };
      }
      return copy;
    });
  };

  // Calculations for new purchase
  const subTotal = newItems.reduce((sum, item) => sum + item.cost_price * item.quantity, 0);
  const delivery = parseFloat(deliveryCharge) || 0;
  const grandTotal = subTotal + delivery;
  const paid = parseFloat(paidAmount) || 0;
  const due = Math.max(0, grandTotal - paid);

  // Submit New Purchase
  const handleSubmitPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplierId) {
      toast.error("অনুগ্রহ করে সরবরাহকারী নির্বাচন করুন", "সতর্কতা");
      setErrorMsg("অনুগ্রহ করে সরবরাহকারী নির্বাচন করুন");
      return;
    }
    if (newItems.length === 0) {
      toast.error("অনুগ্রহ করে ক্রয়ের তালিকায় অন্তত একটি পণ্য যোগ করুন", "সতর্কতা");
      setErrorMsg("অনুগ্রহ করে ক্রয়ের তালিকায় অন্তত একটি পণ্য যোগ করুন");
      return;
    }

    try {
      setSaving(true);
      setErrorMsg(null);

      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const url = editingPurchase ? `/api/purchases/${editingPurchase.id}` : "/api/purchases";
      const method = editingPurchase ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({
          supplier_id: selectedSupplierId,
          referance_no: referenceNo,
          date: purchaseDate,
          grand_subtotal: subTotal,
          delivery_charge: delivery,
          paid_amount: paid,
          due_amount: due,
          payment_method: paymentMethod,
          transaction_id: transactionId,
          items: newItems.map((i) => {
            const catType = getProductCategoryType({ product_name: i.product_name, category: i.category || undefined });
            const selUnit = (i.unit || "").trim();
            const selUnitLower = selUnit.toLowerCase();
            let effQty = i.quantity;
            let effCost = i.cost_price;

            if (catType === "EGGS") {
              if (selUnit === "হালি" || selUnitLower === "hali") {
                effQty = i.quantity * 4;
                effCost = effQty > 0 ? (i.cost_price * i.quantity) / effQty : i.cost_price / 4;
              } else if (selUnit === "ডজন" || selUnitLower === "dozen") {
                effQty = i.quantity * 12;
                effCost = effQty > 0 ? (i.cost_price * i.quantity) / effQty : i.cost_price / 12;
              } else if (selUnit === "খাঁচা" || selUnitLower === "tray" || selUnitLower === "khacha") {
                effQty = i.quantity * 30;
                effCost = effQty > 0 ? (i.cost_price * i.quantity) / effQty : i.cost_price / 30;
              }
            } else if (catType === "FEED" || catType === "CORN") {
              const weightMatch = (i.product_name || "").match(/(\d+)\s*(?:কেজি|kg)/i);
              const bagWeightKg = weightMatch ? Number(weightMatch[1]) : 50;
              const matchedProd = products.find((x) => Number(x.id) === Number(i.product_id));
              const dbUnitLower = String(matchedProd?.unit || "").toLowerCase();
              const isBagStock = dbUnitLower.includes("bag") || dbUnitLower.includes("বস্তা") || !dbUnitLower.includes("kg");

              if (isBagStock) {
                if (selUnit === "মণ" || selUnitLower === "mon" || selUnitLower === "maund") {
                  effQty = Number(((i.quantity * 40) / bagWeightKg).toFixed(3));
                  effCost = effQty > 0 ? (i.cost_price * i.quantity) / effQty : i.cost_price;
                } else if (selUnit === "কেজি" || selUnitLower === "kg") {
                  effQty = Number((i.quantity / bagWeightKg).toFixed(3));
                  effCost = effQty > 0 ? (i.cost_price * i.quantity) / effQty : i.cost_price;
                } else if (selUnit === "গ্রাম" || selUnitLower === "gram") {
                  effQty = Number((i.quantity / 1000 / bagWeightKg).toFixed(3));
                  effCost = effQty > 0 ? (i.cost_price * i.quantity) / effQty : i.cost_price;
                }
              } else {
                if (selUnit === "মণ" || selUnitLower === "mon" || selUnitLower === "maund") {
                  effQty = i.quantity * 40;
                  effCost = effQty > 0 ? (i.cost_price * i.quantity) / effQty : i.cost_price / 40;
                } else if (selUnit === "বস্তা" || selUnitLower === "bag") {
                  effQty = i.quantity * bagWeightKg;
                  effCost = effQty > 0 ? (i.cost_price * i.quantity) / effQty : i.cost_price / bagWeightKg;
                } else if (selUnit === "গ্রাম" || selUnitLower === "gram") {
                  effQty = i.quantity / 1000;
                  effCost = effQty > 0 ? (i.cost_price * i.quantity) / effQty : i.cost_price * 1000;
                }
              }
            } else if (catType === "FISH") {
              if (selUnit === "মণ" || selUnitLower === "mon" || selUnitLower === "maund") {
                effQty = i.quantity * 40;
                effCost = effQty > 0 ? (i.cost_price * i.quantity) / effQty : i.cost_price / 40;
              } else if (selUnit === "গ্রাম" || selUnitLower === "gram") {
                effQty = i.quantity / 1000;
                effCost = effQty > 0 ? (i.cost_price * i.quantity) / effQty : i.cost_price * 1000;
              }
            }

            return {
              product_id: i.product_id,
              quantity: effQty,
              cost_price: effCost,
              input_quantity: i.quantity,
              input_unit: selUnit || "পিস",
              input_cost_price: i.cost_price,
              subtotal: i.cost_price * i.quantity,
            };
          }),
        }),
      });

      const data = await res.json();
      if (data.status === "success") {
        toast.success(editingPurchase ? "ক্রয় ও স্টক ইন সফলভাবে আপডেট করা হয়েছে!" : "ক্রয় ও স্টক ইন সফলভাবে সংরক্ষিত হয়েছে!", "সফল");
        setIsNewPurchaseOpen(false);
        setEditingPurchase(null);
        setNewItems([]);
        setSelectedSupplierId("");
        setReferenceNo("");
        setPaidAmount("0");
        setDeliveryCharge("0");
        setCurrentPage(1);
        loadData();
      } else {
        const msg = data.message || "ক্রয় ও স্টক ইন সংরক্ষণ করতে ব্যর্থ হয়েছে";
        toast.error(msg, "ত্রুটি");
        setErrorMsg(msg);
      }
    } catch (err: any) {
      const msg = err?.message || "সার্ভার এরর: ক্রয় ও স্টক ইন সংরক্ষণ করা সম্ভব হয়নি";
      toast.error(msg, "ত্রুটি");
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  const filteredPurchases = purchases.filter((p) => {
    const term = search.toLowerCase();
    return (
      p.purchase_id?.toLowerCase().includes(term) ||
      p.referance_no?.toLowerCase().includes(term) ||
      p.supplier?.name?.toLowerCase().includes(term) ||
      p.supplier?.company?.toLowerCase().includes(term) ||
      p.supplier?.mobile?.includes(term)
    );
  });

  const startIndex = (currentPage - 1) * pageSize;
  const displayedPurchases = filteredPurchases.slice(startIndex, startIndex + pageSize);

  const totalPurchasesCost = purchases.reduce((sum, p) => sum + p.grand_subtotal, 0);
  const totalPurchasesDue = purchases.reduce((sum, p) => sum + p.due_amount, 0);

  if (loading && !hasLoaded) {

    return <PageSkeleton />;

  }

  return (
    <div className="space-y-4">
      {/* 1. Header & Summary Cards */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-3 sm:p-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#1e3a5f] dark:bg-sky-950/50 dark:text-sky-400 border border-sky-100 dark:border-slate-800 flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white m-0 leading-tight">
              পণ্য ক্রয় ও ইনওয়ার্ড রেজিস্টার
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              পোল্ট্রি ও মৎস্য পণ্য ক্রয়, সরবরাহকারী চালান এবং ইনওয়ার্ড স্টক হিসাব
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
          {/* Total Inward Value */}
          <div className="flex-1 sm:flex-initial py-1 sm:py-0 px-2 sm:px-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-[#132642]/40 flex flex-col sm:flex-row sm:items-center sm:gap-2 min-w-0 sm:h-[38px] justify-center">
            <span className="text-[10px] sm:text-[11px] font-bold text-[#1e3a5f] dark:text-sky-400 uppercase truncate">
              মোট ক্রয় (INWARD):
            </span>
            <span className="text-[11px] sm:text-xs font-black text-[#1e3a5f] dark:text-sky-300 whitespace-nowrap">
              {formatBdCurrency(totalPurchasesCost)}
            </span>
          </div>

          {/* Total Purchase Due */}
          <div className="flex-1 sm:flex-initial py-1 sm:py-0 px-2 sm:px-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 flex flex-col sm:flex-row sm:items-center sm:gap-2 min-w-0 sm:h-[38px] justify-center">
            <span className="text-[10px] sm:text-[11px] font-bold text-amber-700 dark:text-amber-400 uppercase truncate">
              বকেয়া দেনা:
            </span>
            <span className="text-[11px] sm:text-xs font-black text-amber-800 dark:text-amber-300 whitespace-nowrap">
              {formatBdCurrency(totalPurchasesDue)}
            </span>
          </div>

          <button
            onClick={() => {
              setEditingPurchase(null);
              setNewItems([]);
              setSelectedSupplierId("");
              setReferenceNo("");
              setPaidAmount("0");
              setDeliveryCharge("0");
              setErrorMsg(null);
              setIsNewPurchaseOpen(true);
            }}
            className="h-[38px] px-2.5 sm:px-3.5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer shrink-0"
            title="নতুন ক্রয় এন্ট্রি করুন"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">নতুন ক্রয়</span>
          </button>
        </div>
      </div>

      {/* 2. Search & Filter Bar */}
      <div className="flex items-center justify-between gap-3 bg-white dark:bg-[#0f172a] p-3 rounded-2xl border border-[#cbd5e1] dark:border-[#334155]">
        <div className="relative flex-1 max-w-md">
          <input
            type="text"
            placeholder="ক্রয় আইডি, চালান/মেমো বা সরবরাহকারীর নাম দিয়ে খুঁজুন..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full h-[38px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-[#1e293b] border border-[#cbd5e1] dark:border-[#334155] text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] font-medium"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>
        <span className="text-xs font-bold text-slate-500">
          মোট: {filteredPurchases.length} টি ক্রয় চালান
        </span>
      </div>

      {/* 3. Desktop Table (Strict Marss Corp Rule: Solid Emerald Header #274c77) */}
      <div className="hidden md:block bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="table-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white font-bold">
                <th className="p-[10px] text-center w-[45px]">ক্র: নং</th>
                <th className="p-[10px]">ক্রয় আইডি ও তারিখ</th>
                <th className="p-[10px]">সরবরাহকারী</th>
                <th className="p-[10px]">চালান / মেমো নং</th>
                <th className="p-[10px] text-center">আইটেম সংখ্যা</th>
                <th className="p-[10px] text-right">মোট টাকা</th>
                <th className="p-[10px] text-right">পরিশোধিত</th>
                <th className="p-[10px] text-right">বকেয়া দেনা</th>
                <th className="p-[10px] text-center w-20">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={9} className="p-0"><TableSkeleton rows={6} columns={9} /></td></tr>
              ) : filteredPurchases.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-[10px] py-10 text-center text-slate-400 font-bold">
                    কোনো ক্রয়ের তথ্য পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                displayedPurchases.map((p, idx) => (
                  <tr
                    key={p.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="p-[10px] text-center font-bold text-slate-500">
                      {startIndex + idx + 1}
                    </td>
                    <td className="p-[10px]">
                      <div className="font-bold text-slate-800 dark:text-slate-100 font-mono text-xs">
                        {p.purchase_id}
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                        <Calendar className="w-3 h-3" />
                        <span>{formatBdDate(p.date)}</span>
                      </div>
                    </td>
                    <td className="p-[10px]">
                      <div className="font-bold text-slate-800 dark:text-slate-200 break-words">
                        {p.supplier ? (
                          <Link
                            href={`/suppliers/${p.supplier.id}`}
                            className="hover:text-[#1e3a5f] dark:hover:text-sky-400 transition-colors cursor-pointer"
                          >
                            {p.supplier.name}
                          </Link>
                        ) : (
                          "N/A"
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 break-words">{p.supplier?.company}</div>
                    </td>
                    <td className="p-[10px] font-mono text-slate-600 dark:text-slate-300">
                      {p.referance_no || "—"}
                    </td>
                    <td className="p-[10px] text-center">
                      <span className="whitespace-nowrap inline-flex items-center shrink-0 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-bold text-[11px] text-slate-700 dark:text-slate-300">
                        {p.total_items} Pcs
                      </span>
                    </td>
                    <td className="p-[10px] text-right font-black text-slate-900 dark:text-white">
                      {formatBdCurrency(p.grand_subtotal + p.delivery_charge)}
                    </td>
                    <td className="p-[10px] text-right font-bold text-[#1e3a5f] dark:text-sky-400">
                      {formatBdCurrency(p.paid_amount)}
                    </td>
                    <td className="p-[10px] text-right">
                      <span
                        className={`whitespace-nowrap inline-flex items-center shrink-0 font-black ${p.due_amount > 0 ? "text-rose-600 dark:text-rose-400" : "text-[#1e3a5f] dark:text-sky-400"
                          }`}
                      >
                        {formatBdCurrency(p.due_amount)}
                      </span>
                    </td>
                    <td className="p-[10px] text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <Link
                          href={`/purchases/${p.id}`}
                          className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
                          title="View Purchase Bill"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#1e3a5f] dark:text-sky-400" />
                        </Link>

                        <button
                          type="button"
                          onClick={() => handleOpenEdit(p)}
                          className="w-7 h-7 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 text-[#1e3a5f] dark:text-sky-400 flex items-center justify-center transition-colors cursor-pointer"
                          title="Edit Purchase"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeletePurchase(p)}
                          className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                          title="Delete Purchase"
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

        {/* Pagination Controls Desktop */}
        <Pagination
          currentPage={currentPage}
          totalItems={filteredPurchases.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          pageSizeOptions={[20, 50, 100, 200, 500]}
        />
      </div>

      {/* 4. Mobile Card View */}
      <div className="block md:hidden space-y-2.5">
        {displayedPurchases.map((p) => (
          <div
            key={p.id}
            className="bg-white dark:bg-[#0f172a] p-3.5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] shadow-xs space-y-2"
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="font-mono font-bold text-xs text-slate-900 dark:text-white">
                  {p.purchase_id}
                </span>
                <p className="text-[11px] font-semibold text-[#1e3a5f]">
                  {p.supplier?.name} ({p.supplier?.company})
                </p>
              </div>
              <span className="text-[10px] text-slate-400">{formatBdDate(p.date)}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-[#1e293b] p-2 rounded-xl">
              <div>
                <span className="text-[10px] text-slate-400 block">Total Inward:</span>
                <span className="font-bold">
                  {formatBdCurrency(p.grand_subtotal + p.delivery_charge)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 block">বকেয়া টাকা:</span>
                <span
                  className={`font-black ${p.due_amount > 0 ? "text-rose-600" : "text-[#1e3a5f]"
                    }`}
                >
                  {formatBdCurrency(p.due_amount)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedPurchase(p)}
                className="h-[30px] w-full text-center px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-[#1e3a5f]" />
                <span>View</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenEdit(p)}
                className="h-[30px] w-full text-center px-2.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-[#1e3a5f] dark:text-sky-400 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>

              <button
                type="button"
                onClick={() => handleDeletePurchase(p)}
                className="h-[30px] w-full text-center px-2.5 rounded-lg bg-rose-50 text-rose-600 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        ))}

        {/* Pagination Controls Mobile */}
        <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-[#cbd5e1] dark:border-[#334155] overflow-hidden">
          <Pagination
            currentPage={currentPage}
            totalItems={filteredPurchases.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
            pageSizeOptions={[20, 50, 100, 200, 500]}
          />
        </div>
      </div>

      {/* 5. NEW PURCHASE (STOCK IN) MODAL */}
      {isNewPurchaseOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-3 sm:p-6 animate-in fade-in duration-200">
          <div className="w-full max-w-4xl bg-white dark:bg-[#0f172a] rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] dark:border-[#334155] max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="modal-header-brand bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold tracking-wide uppercase m-0 text-white">
                  {editingPurchase ? "পণ্য ক্রয় ও স্টক ইন সম্পাদন (Edit Purchase)" : "নতুন পণ্য ক্রয় ও স্টক ইন"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNewPurchaseOpen(false)}
                className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSubmitPurchase} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
              {errorMsg && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 text-red-600 text-xs rounded-xl font-medium">
                  {errorMsg}
                </div>
              )}

              {/* Meta: Supplier, Memo No, Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-[#1e293b] p-3.5 rounded-xl border border-[#cbd5e1] dark:border-[#334155]">
                <div className="space-y-1 min-w-0">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    সরবরাহকারী / মহাজন (Supplier) <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-1.5 w-full min-w-0">
                    <div className="flex-1 min-w-0">
                      <CustomSelect
                        options={suppliers
                          .filter((s) => (s.supplier_status || "ACTIVE") !== "CLOSED" || String(s.id) === selectedSupplierId)
                          .map((s) => ({
                            value: s.id,
                            label: `${s.name} (${s.company})`,
                            subLabel: `Due: ৳${s.purchase_payable_amount}`,
                          }))}
                        value={selectedSupplierId}
                        onChange={(val) => setSelectedSupplierId(String(val))}
                        placeholder="সরবরাহকারী নির্বাচন করুন..."
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSupplierModalOpen(true)}
                      className="w-[42px] h-[42px] bg-[#1e3a5f] hover:bg-[#132642] text-white rounded-xl flex items-center justify-center shrink-0 shadow-xs cursor-pointer active:scale-95 transition-all"
                      title="নতুন সরবরাহকারী যুক্ত করুন"
                    >
                      <Plus className="w-5 h-5 text-white stroke-[2.5]" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1 min-w-0">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    রেফারেন্স / মেমো নং
                  </label>
                  <input
                    type="text"
                    placeholder="যেমন: INV-90412"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    className="w-full h-[40px] px-3 text-xs bg-white dark:bg-[#0f172a] border border-[#cbd5e1] dark:border-[#334155] rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-[#1e3a5f]"
                  />
                </div>

                <div className="space-y-1 min-w-0">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    ক্রয়ের তারিখ
                  </label>
                  <CustomDatePicker
                    value={purchaseDate}
                    onChange={(d) => setPurchaseDate(d)}
                  />
                </div>
              </div>

              {/* Item Picker Row */}
              <div className="bg-sky-50/50 dark:bg-sky-950/20 p-3.5 rounded-xl border border-sky-200 dark:border-[#1e3a5f]/40 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-[#1e3a5f] dark:text-sky-400 uppercase tracking-wider">
                    ইনওয়ার্ড স্টকে পণ্য যোগ করুন
                  </div>
                  <span className="text-[11px] text-slate-500 font-medium">
                    মোট পণ্য: {products.length} টি
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        পণ্য নির্বাচন করুন <span className="text-red-500">*</span>
                      </label>
                      <Link
                        href="/products"
                        className="text-[11px] font-bold text-[#1e3a5f] dark:text-sky-400 hover:underline flex items-center gap-0.5"
                      >
                        পণ্য তালিকা / এডিট <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                    <div className="flex items-center gap-1.5 w-full min-w-0">
                      <div className="flex-1 min-w-0">
                        <CustomSelect
                          options={products.map((p) => {
                            const stockDisplay = `${p.quantity} ${formatUnitBangla(p.unit || "পিস")}`;
                            const codeStr = p.primary_code ? ` • ${p.primary_code}` : "";
                            const brandStr = p.brand && p.brand !== "N/A" ? ` • ${p.brand}` : "";
                            return {
                              value: String(p.id),
                              label: p.product_name,
                              subLabel: `Stock: ${stockDisplay}${codeStr}${brandStr}`,
                            };
                          })}
                          value={selectedProdId}
                          onChange={(val) => {
                            setSelectedProdId(String(val));
                            const p = products.find((x) => String(x.id) === String(val));
                            if (p) {
                              setTempCost(String(p.cost_price));
                              const uOpts = getProductUnitOptions(p.product_name, p.category, p.unit);
                              setTempUnit(uOpts[0] || "Pcs");
                            }
                          }}
                          placeholder={products.length === 0 ? "পণ্য লোড হচ্ছে..." : "যোগ করতে পণ্য নির্বাচন করুন..."}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsProductModalOpen(true)}
                        className="w-[42px] h-[42px] bg-[#1e3a5f] hover:bg-[#132642] text-white rounded-xl flex items-center justify-center shrink-0 shadow-xs cursor-pointer active:scale-95 transition-all"
                        title="নতুন পণ্য তৈরি করুন (Add New Product)"
                      >
                        <Plus className="w-5 h-5 text-white stroke-[2.5]" />
                      </button>
                    </div>
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      পরিমাণ (Qty) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      placeholder="পরিমাণ"
                      value={tempQty}
                      onChange={(e) => setTempQty(e.target.value)}
                      className="w-full h-[42px] px-2 text-center text-xs font-bold bg-white dark:bg-[#0f172a] border border-[#cbd5e1] dark:border-[#334155] rounded-xl focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      একক (Unit) <span className="text-red-500">*</span>
                    </label>
                    <CustomSelect
                      options={(() => {
                        const selP = products.find((x) => String(x.id) === String(selectedProdId));
                        const opts = selP
                          ? getProductUnitOptions(selP.product_name, selP.category, selP.unit)
                          : ["পিস", "হালি", "খাঁচা", "কেজি", "মণ", "গ্রাম", "বস্তা"];
                        return opts.map((u) => ({ value: u, label: u }));
                      })()}
                      value={tempUnit}
                      onChange={(val) => setTempUnit(String(val))}
                      placeholder="একক"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      ক্রয় দর (৳) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="ক্রয় দর"
                      value={tempCost}
                      onChange={(e) => setTempCost(e.target.value)}
                      className="w-full h-[42px] px-2 text-right text-xs font-bold text-[#1e3a5f] bg-white dark:bg-[#0f172a] border border-[#cbd5e1] dark:border-[#334155] rounded-xl focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-1 space-y-1">
                    <label className="block text-xs font-bold text-transparent select-none invisible sm:visible">
                      অ্যাকশন
                    </label>
                    <button
                      type="button"
                      onClick={handleAddLineItem}
                      className="w-full h-[42px] rounded-xl bg-[#1e3a5f] hover:bg-[#1e3a5f] text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer shadow-xs active:scale-95 transition-all"
                      title="তালিকায় যোগ করুন"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      <span className="sm:hidden">যোগ করুন</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div className="rounded-xl border border-[#cbd5e1] dark:border-[#334155] overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 dark:bg-[#1e293b] font-bold text-slate-700 dark:text-slate-300">
                    <tr>
                      <th className="p-[10px]">পণ্যের নাম</th>
                      <th className="p-[10px] text-center w-36">পরিমাণ ও একক</th>
                      <th className="p-[10px] text-right w-32">ক্রয় দর (৳)</th>
                      <th className="p-[10px] text-right w-28">মোট টাকা</th>
                      <th className="p-[10px] text-center w-12">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {newItems.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-[10px] py-8 text-center text-slate-400 font-bold">
                          কোনো আইটেম যুক্ত করা হয়নি। উপরে পণ্য যোগ করুন।
                        </td>
                      </tr>
                    ) : (
                      newItems.map((item, idx) => {
                        const unitOpts = getProductUnitOptions(item.product_name, item.category, item.unit);
                        return (
                          <tr key={`${item.product_id}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="p-[10px] font-bold text-slate-800 dark:text-slate-100 break-words">
                              <div>{item.product_name}</div>
                            </td>
                            <td className="p-[10px] text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <input
                                  type="number"
                                  min="0.01"
                                  step="any"
                                  value={item.quantity}
                                  onChange={(e) => handleUpdateRowQty(idx, parseFloat(e.target.value) || 0)}
                                  className="w-16 h-[34px] px-1 text-center font-bold text-xs bg-white dark:bg-[#0f172a] border border-[#cbd5e1] dark:border-[#334155] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#1e3a5f]"
                                />
                                <div className="w-22 min-w-[80px]">
                                  <CustomSelect
                                    options={unitOpts.map((u) => ({ value: u, label: u }))}
                                    value={item.unit}
                                    onChange={(val) => handleUpdateRowUnit(idx, String(val))}
                                    placeholder="একক"
                                    triggerClassName="h-[34px]! py-1! px-2! text-xs font-bold rounded-lg"
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="p-[10px] text-right font-medium">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={item.cost_price}
                                onChange={(e) => handleUpdateRowCost(idx, parseFloat(e.target.value) || 0)}
                                className="w-24 h-[34px] px-2 text-right font-bold text-xs text-[#1e3a5f] dark:text-sky-400 bg-white dark:bg-[#0f172a] border border-[#cbd5e1] dark:border-[#334155] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#1e3a5f] ml-auto"
                              />
                            </td>
                            <td className="p-[10px] text-right font-black text-slate-900 dark:text-white">
                              {formatBdCurrency(item.cost_price * item.quantity)}
                            </td>
                            <td className="p-[10px] text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveLineItem(item.product_id)}
                                className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                                title="মুছে ফেলুন"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Totals & Payments Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 dark:bg-[#1e293b] p-3.5 rounded-xl border border-[#cbd5e1] dark:border-[#334155]">
                {/* Left: পেমেন্ট মাধ্যম (পরিশোধের মাধ্যম) & Trx */}
                <div className="space-y-2">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      পেমেন্ট পদ্ধতি
                    </label>
                    <CustomSelect
                      options={[
                        { value: "Cash", label: "নগদ (Cash)" },
                        { value: "Bank", label: "ব্যাংক (Bank Transfer)" },
                        { value: "bKash", label: "বিকাশ (bKash)" },
                        { value: "Nagad", label: "নগদ (Nagad)" },
                        { value: "Card", label: "কার্ড (Card)" },
                      ]}
                      value={paymentMethod}
                      onChange={(val) => setPaymentMethod(String(val))}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      ট্রানজেকশন / চেক নং
                    </label>
                    <input
                      type="text"
                      placeholder="ঐচ্ছিক রেফারেন্স / চেক নং"
                      value={transactionId}
                      onChange={(e) => setTransactionId(e.target.value)}
                      className="w-full h-[38px] px-3 text-xs bg-white dark:bg-[#0f172a] border border-[#cbd5e1] dark:border-[#334155] rounded-xl font-mono focus:outline-none"
                    />
                  </div>
                </div>

                {/* Right: Financial Breakdown */}
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>সর্বমোট বিল:</span>
                    <strong className="font-bold">{formatBdCurrency(subTotal)}</strong>
                  </div>
                  <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                    <span>ডেলিভারি / পরিবহন খরচ:</span>
                    <input
                      type="number"
                      min="0"
                      value={deliveryCharge}
                      onChange={(e) => setDeliveryCharge(e.target.value)}
                      className="w-24 h-[28px] px-2 text-right font-bold rounded border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#0f172a]"
                    />
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-slate-200 dark:border-slate-800">
                    <span className="font-bold text-slate-800 dark:text-white uppercase">
                      মোট প্রদেয়:
                    </span>
                    <strong className="font-black text-sm text-slate-900 dark:text-white">
                      {formatBdCurrency(grandTotal)}
                    </strong>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-[#1e3a5f]">পরিশোধিত টাকা:</span>
                    <input
                      type="number"
                      min="0"
                      value={paidAmount}
                      onChange={(e) => setPaidAmount(e.target.value)}
                      className="w-28 h-[28px] px-2 text-right font-black text-[#1e3a5f] rounded border-2 border-[#1e3a5f] bg-white dark:bg-[#0f172a]"
                    />
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-slate-200 dark:border-slate-800">
                    <span className="font-bold text-rose-600 uppercase">বকেয়া টাকা:</span>
                    <strong className="font-black text-rose-600 text-sm">
                      {formatBdCurrency(due)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              </div>

              {/* Sticky Flush Footer */}
              <div className="shrink-0 bg-slate-50 dark:bg-[#1e293b] px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 z-10">
                <button
                  type="button"
                  onClick={() => setIsNewPurchaseOpen(false)}
                  disabled={saving}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-[38px] px-5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0c1b30] hover:to-[#132642] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingPurchase ? "ক্রয় ও স্টক ইন আপডেট করুন" : "ক্রয় ও স্টক ইন সংরক্ষণ করুন"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. VIEW & PRINT PURCHASE VOUCHER MODAL */}
      {selectedPurchase && (() => {
        const voucherSheet = (
          <div className="bg-white text-slate-900 space-y-4 flex flex-col justify-between print:min-h-[calc(297mm-16mm)]">
            <div className="space-y-4">
              {/* Voucher Header */}
              <div className="text-center pb-3 border-b-2 border-[#1e3a5f]">
                <div className="flex justify-center mb-1.5">
                  <BrandPrintLogo size="lg" />
                </div>
                <p className="text-[11px] text-slate-600">মেরিল রোড, সরদারপাড়া, পাবনা সদর, পাবনা • ০১৭৮৭-২২২৫৯৪</p>
                <h3 className="text-xs font-bold uppercase tracking-wider mt-1 text-[#1e3a5f]">
                  পণ্য গ্রহণ ও ক্রয় ভাউচার
                </h3>
              </div>

              {/* Meta */}
              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 print:bg-white p-3 rounded-xl print:rounded-none border border-slate-200">
                <div>
                  <span className="text-slate-500 block text-[10px]">ক্রয় ভাউচার:</span>
                  <strong className="font-mono">{selectedPurchase.purchase_id}</strong>
                  <span className="text-slate-500 block text-[10px] mt-1">রেফারেন্স / চালান:</span>
                  <span>{selectedPurchase.referance_no || "N/A"}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">সরবরাহকারী:</span>
                  <strong>{selectedPurchase.supplier?.name}</strong>
                  <span className="text-slate-500 block text-[10px] mt-1">তারিখ:</span>
                  <span>{selectedPurchase.date}</span>
                </div>
              </div>

              {/* Line Items */}
              <div className="rounded-xl print:rounded-none border border-slate-300 overflow-hidden print:overflow-visible">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#1e3a5f] text-white font-bold">
                    <tr>
                      <th className="p-[10px]">পণ্যের বিবরণ</th>
                      <th className="p-[10px] text-center w-20">পরিমাণ</th>
                      <th className="p-[10px] text-right w-24">দর (৳)</th>
                      <th className="p-[10px] text-right w-28">মোট টাকা</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {selectedPurchase.details.map((d) => (
                      <tr key={d.id}>
                        <td className="p-[10px] font-medium break-words">
                          {d.product_name}
                        </td>
                        <td className="p-[10px] text-center font-bold">
                          {formatTileOrItemQty(d.quantity, d)}
                        </td>
                        <td className="p-[10px] text-right">{d.cost_price.toFixed(2)}</td>
                        <td className="p-[10px] text-right font-bold">
                          {d.subtotal.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Financial Summary */}
              <div className="bg-slate-50 print:bg-white border border-slate-200 p-3 rounded-xl print:rounded-none space-y-1 text-xs">
                <div className="flex justify-between">
                  <span>সাবটোটাল:</span>
                  <strong>{formatBdCurrency(selectedPurchase.grand_subtotal)}</strong>
                </div>
                {selectedPurchase.delivery_charge > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>ডেলিভারি খরচ:</span>
                    <span>+{formatBdCurrency(selectedPurchase.delivery_charge)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold pt-1 border-t border-slate-200">
                  <span>সর্বমোট বিল:</span>
                  <span>
                    {formatBdCurrency(
                      selectedPurchase.grand_subtotal + selectedPurchase.delivery_charge
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-[#1e3a5f] font-bold">
                  <span>পরিশোধিত:</span>
                  <span>{formatBdCurrency(selectedPurchase.paid_amount)}</span>
                </div>
                <div className="flex justify-between text-rose-600 font-bold">
                  <span>বকেয়া:</span>
                  <span>{formatBdCurrency(selectedPurchase.due_amount)}</span>
                </div>
              </div>
            </div>

            {/* Bottom Signatures */}
            <div className="mt-auto pt-8 break-inside-avoid space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-10 pt-6 text-center font-semibold text-slate-700">
                <div className="border-t border-dotted border-slate-500 pt-1">
                  সরবরাহকারীর স্বাক্ষর
                </div>
                <div className="border-t border-dotted border-slate-500 pt-1">
                  অনুমোদনকারীর স্বাক্ষর
                </div>
              </div>
              <div className="text-center text-[10px] text-slate-400 pt-2 border-t border-dashed border-slate-200">
                © {new Date().getFullYear()} IH POULTRY FEEDS (মেসার্স ইমাম হাসমী) | Software By: CodeNext IT
              </div>
            </div>
          </div>
        );

        return (
          <>
            <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
              <div className="w-full max-w-xl bg-white text-slate-900 rounded-[16px] shadow-2xl overflow-hidden border border-[#cbd5e1] max-h-[90vh] flex flex-col">
                <div className="bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-white" />
                    <h3 className="text-sm font-bold tracking-wide uppercase m-0 text-white">
                      Purchase Voucher: {selectedPurchase.purchase_id}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <SharePrintButton
                      title={`ক্রয় ভাউচার — ${selectedPurchase.purchase_id}`}
                      text={`মেসার্স ইমাম হাসমী (IH Poultry Feeds)\nক্রয় ভাউচার: ${selectedPurchase.purchase_id}\nসরবরাহকারী: ${selectedPurchase.supplier?.name || "N/A"}\nমোট বিল: ${formatBdCurrency(selectedPurchase.grand_subtotal || 0)}\nপরিশোধ: ${formatBdCurrency(selectedPurchase.paid_amount || 0)}\nবকেয়া: ${formatBdCurrency(selectedPurchase.due_amount || 0)}`}
                      label="শেয়ার"
                      variant="ghost"
                      size="sm"
                    />
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="h-[30px] text-center px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0f1f38] text-xs font-black flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Voucher</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPurchase(null)}
                      className="w-[28px] h-[28px] rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition-colors shadow-xs"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-6">
                  {voucherSheet}
                </div>
              </div>
            </div>

            <PrintModalPortal isOpen={true}>{voucherSheet}</PrintModalPortal>
          </>
        );
      })()}

      {/* 7. DELETE CONFIRMATION MODAL */}
      <DeleteConfirmModal
        isOpen={!!purchaseToDelete}
        onClose={() => {
          if (!isDeleting) {
            setPurchaseToDelete(null);
            setDeleteError(null);
          }
        }}
        onConfirm={confirmDeletePurchase}
        title="Delete Purchase Record"
        itemName={purchaseToDelete ? `${purchaseToDelete.purchase_id} (${purchaseToDelete.supplier?.name || "Supplier"})` : ""}
        description="Are you sure you want to delete this purchase inward record? Product stock will be decremented and supplier payable due balances will be safely reversed. Purchases with returns cannot be deleted."
        loading={isDeleting}
        error={deleteError}
      />

      {/* 8. NEW SUPPLIER MODAL */}
      <SupplierModal
        isOpen={isSupplierModalOpen}
        onClose={() => setIsSupplierModalOpen(false)}
        onSupplierCreated={(newSupp) => {
          setSuppliers((prev) => [
            {
              id: newSupp.id,
              name: newSupp.name,
              company: newSupp.company,
              mobile: newSupp.mobile || "",
              purchase_payable_amount: newSupp.purchase_payable_amount || 0,
            },
            ...prev,
          ]);
          setSelectedSupplierId(String(newSupp.id));
          toast.success("নতুন সরবরাহকারী সফলভাবে যুক্ত হয়েছে!");
        }}
      />

      {/* 9. ADD PRODUCT MODAL (SALES PORTAL STYLE) */}
      <AddProductModal
        isOpen={isProductModalOpen}
        onClose={() => setIsProductModalOpen(false)}
        onProductCreated={handleProductCreated}
      />
    </div>
  );
}
