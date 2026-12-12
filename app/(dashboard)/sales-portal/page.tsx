"use client";

import { Suspense, useEffect, useState, useRef, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { PosFullSkeleton } from "@/components/ui/table-skeleton";
import {
  Search,
  Plus,
  Trash2,
  Check,
  RotateCcw,
  ShoppingCart,
  Loader2,
  Printer,
  Egg,
  Boxes,
  Truck,
  ChevronDown,
  ChevronUp,
  Package,
  Activity,
} from "lucide-react";
import { usePosStore, CartItem, Customer } from "@/lib/pos-store";
import { formatBdCurrency } from "@/lib/utils";
import { ThermalReceiptModal } from "@/components/pos/thermal-receipt";
import { CustomerModal } from "@/components/pos/customer-modal";
import { useToast } from "@/components/ui/toast";
import { CustomSelect, SelectOption } from "@/components/ui/custom-select";

interface FeedProductRow {
  id: number;
  product_name: string;
  quantity: number;
  cost_price: number;
  sell_price: number;
  bag_weight_kg: number;
  target_type: "POULTRY" | "FISH" | string;
}

interface ChickenStockRow {
  id: number;
  flock_code: string;
  shed_name: string;
  breed: string;
  flock_purpose?: string;
  current_birds: number;
  sell_price_per_bird?: number;
  cost_price_per_bird?: number;
  age_display?: string;
  linked_product?: {
    id: number;
    sell_price: number;
    cost_price: number;
  } | null;
}

interface UnifiedEggStock {
  product_id: number;
  product_name: string;
  total_pieces: number;
  trays: number;
  hali: number;
  sell_price: number;
  cost_price: number;
}

interface GeneralProductRow {
  id: number;
  product_name: string;
  quantity: number;
  cost_price: number;
  sell_price: number;
  unit: string;
  category: string;
}

interface RowSaleDraft {
  qty: string;
  unit: string;
  rate: string;
  grade?: string;
}

const EGG_GRADE_OPTIONS = [
  { value: "বড় ডিম", label: "বড় ডিম (Large)" },
  { value: "হাই মিডিয়াম ডিম", label: "হাই মিডিয়াম (High Medium)" },
  { value: "মাঝারি ডিম", label: "মাঝারি ডিম (Medium)" },
  { value: "ছোট ডিম", label: "ছোট ডিম (Small)" },
  { value: "ডিম (সাধারণ)", label: "সাধারণ ডিম (Mixed)" },
];

function getEggUnitMultiplier(unit: string): number {
  const u = (unit || "").toLowerCase();
  if (u === "hali" || u === "হালি") return 4;
  if (u === "dozen" || u === "ডজন") return 12;
  if (u === "tray" || u === "khacha" || u === "খাঁচা" || u === "ট্রে") return 30;
  return 1;
}

function getUnitBanglaLabel(unit: string): string {
  const u = (unit || "").toLowerCase();
  if (u === "bag" || u === "বস্তা") return "বস্তা";
  if (u === "kg" || u === "কেজি") return "কেজি";
  if (u === "hali" || u === "হালি") return "হালি";
  if (u === "dozen" || u === "ডজন") return "ডজন";
  if (u === "tray" || u === "khacha" || u === "খাঁচা" || u === "ট্রে") return "খাঁচা";
  if (u === "bottle" || u === "বোতল") return "বোতল";
  return "পিস";
}

function SalesPortalContent() {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const {
    cart,
    selectedCustomer,
    discount,
    discountType,
    deliveryCharge,
    deliveryChargePayer,
    paidAmount,
    paymentMethod,
    transactionId,
    orderNote,
    addItem,
    removeItem,
    updateQty,
    updatePrice,
    setCustomer,
    setDiscount,
    setDeliveryCharge,
    setDeliveryChargePayer,
    setPaidAmount,
    setPaymentMethod,
    setTransactionId,
    setOrderNote,
    clearCart,
    getSubTotal,
    getCustomerDeliveryCharge,
    getGrandTotal,
    getDueAmount,
  } = usePosStore();

  const [feedProducts, setFeedProducts] = useState<FeedProductRow[]>([]);
  const [chickenStock, setChickenStock] = useState<ChickenStockRow[]>([]);
  const [unifiedEggStock, setUnifiedEggStock] = useState<UnifiedEggStock | null>(null);
  const [otherProducts, setOtherProducts] = useState<GeneralProductRow[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  // Own Vehicles, Drivers & Loaders for Inline Dispatch
  const [vehicles, setVehicles] = useState<Array<{ id: number; vehicle_no: string; vehicle_name: string; default_driver_id: number | null; default_driver_name: string | null }>>([]);
  const [vehicleStaff, setVehicleStaff] = useState<Array<{ id: number; name: string; mobile: string; staff_role: string }>>([]);
  const [dispatchExpanded, setDispatchExpanded] = useState(false);
  const [dispatchForm, setDispatchForm] = useState({
    vehicle_id: "",
    driver_id: "",
    driver_name: "",
    loader_names: "",
    destination: "",
    loading_cost: "0",
    driver_allowance: "0",
    fuel_cost: "0",
  });

  const [eggDraft, setEggDraft] = useState<RowSaleDraft>({
    qty: "1",
    unit: "Tray",
    rate: "286.5",
    grade: "বড় ডিম",
  });
  const [eggPieceRateInput, setEggPieceRateInput] = useState("9.55");
  const [rowDrafts, setRowDrafts] = useState<Record<string, RowSaleDraft>>({});

  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<"ALL" | "FEED" | "EGGS" | "CHICKS" | "MEDICINE">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<any>(null);

  useEffect(() => {
    const tab = (searchParams.get("tab") || "").toUpperCase();
    if (tab === "FEED" || tab === "EGGS" || tab === "CHICKS" || tab === "POULTRY" || tab === "MEDICINE" || tab === "ALL") {
      setSelectedCategory(tab === "POULTRY" ? "CHICKS" : (tab as any));
    }
  }, [searchParams]);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      const [prodsRes, flocksRes, eggsRes, custsRes, vehRes] = await Promise.all([
        fetch("/api/products?limit=all", { cache: "no-store" }),
        fetch("/api/egg/flocks", { cache: "no-store" }),
        fetch("/api/egg/collections", { cache: "no-store" }),
        fetch("/api/customers?page=1&limit=200", { cache: "no-store" }),
        fetch("/api/vehicles", { cache: "no-store" }),
      ]);

      const [prodsJson, flocksJson, eggsJson, custsJson, vehJson] = await Promise.all([
        prodsRes.json(),
        flocksRes.json(),
        eggsRes.json(),
        custsRes.json(),
        vehRes.json(),
      ]);

      // 1. Separate Feed Products vs Medicine / Other Products
      if (prodsJson.status === "success" && Array.isArray(prodsJson.data)) {
        const feeds: FeedProductRow[] = [];
        const others: GeneralProductRow[] = [];

        for (const p of prodsJson.data) {
          const sf = String(p.surface_finish || "");
          if (sf === "EGG_UNIFIED" || sf.startsWith("EGG_GRADE:") || sf.startsWith("FLOCK:")) continue;
          const name = String(p.product_name || "");
          const cat = String(p.category || p.categories?.category_name || "");
          const lower = `${name} ${cat}`.toLowerCase();

          if (p.feed_products || lower.includes("feed") || lower.includes("ফিড") || lower.includes("খাদ্য")) {
            const isFishFeed =
              p.feed_products?.target_type === "FISH" || lower.includes("fish") || lower.includes("মাছ");
            feeds.push({
              id: Number(p.id),
              product_name: name,
              quantity: parseFloat(p.quantity || "0") || 0,
              cost_price: parseFloat(p.cost_price || "0") || 0,
              sell_price: parseFloat(p.sell_price || p.cost_price || "0") || 0,
              bag_weight_kg: Number(p.feed_products?.bag_weight_kg || (isFishFeed ? 25 : 50)),
              target_type: isFishFeed ? "FISH" : "POULTRY",
            });
          } else {
            others.push({
              id: Number(p.id),
              product_name: name,
              quantity: parseFloat(p.quantity || "0") || 0,
              cost_price: parseFloat(p.cost_price || "0") || 0,
              sell_price: parseFloat(p.sell_price || p.cost_price || "0") || 0,
              unit: p.unit || p.units?.unit_name || "Pcs",
              category: cat || "ঔষধ ও অন্যান্য",
            });
          }
        }
        setFeedProducts(feeds);
        setOtherProducts(others);
      }

      // 2. Chicks Trading + Own Poultry Flocks
      if (flocksJson.status === "success" && Array.isArray(flocksJson.data)) {
        setChickenStock(
          flocksJson.data
            .map((f: any) => ({
              ...f,
              current_birds: Number(f.current_birds ?? f.current_birds_count ?? 0),
              sell_price_per_bird: Number(f.sell_price_per_bird || f.linked_product?.sell_price || 55),
              cost_price_per_bird: Number(f.cost_price_per_bird || f.linked_product?.cost_price || 0),
            }))
            .filter((f: ChickenStockRow) => f.current_birds > 0)
        );
      }

      // 3. Unified Egg Stock
      if (eggsJson.status === "success" && eggsJson.data) {
        const unified = eggsJson.data.unified_stock;
        const totalPieces = Number(unified?.total_pieces ?? eggsJson.data.summary?.current_egg_stock_pieces ?? 0);
        const sellPrice = Number(unified?.sell_price || 9.55);
        setUnifiedEggStock({
          product_id: Number(unified?.product_id || 0),
          product_name: unified?.product_name || "ডিম",
          total_pieces: totalPieces,
          trays: Math.floor(totalPieces / 30),
          hali: Math.floor(totalPieces / 4),
          sell_price: sellPrice,
          cost_price: Number(unified?.cost_price || 0),
        });
        setEggPieceRateInput(String(sellPrice));
        setEggDraft((prev) => ({
          ...prev,
          rate: String(Number((sellPrice * getEggUnitMultiplier(prev.unit)).toFixed(2))),
        }));
      }

      // 4. Customers
      if (custsJson.status === "success" && Array.isArray(custsJson.data)) {
        const formatted: Customer[] = custsJson.data.map((c: any) => ({
          id: Number(c.id),
          customer_id: c.customer_id || `CUST-${c.id}`,
          customer_name: c.customer_name || c.name || "Customer",
          mobile: c.mobile || "",
          address_details: c.address_details || c.address || "",
          previous_due_amount: parseFloat(c.due_amount || c.previous_due || c.previous_due_amount || 0),
        }));
        setCustomers(formatted);
        if (!selectedCustomer && formatted.length > 0) {
          setCustomer(formatted[0]);
        }
      }

      // 5. Own Vehicles & Staff
      if (vehJson.status === "success" && vehJson.data) {
        setVehicles(vehJson.data.vehicles || []);
        setVehicleStaff(vehJson.data.staff || []);
      }
    } catch (err) {
      console.error("Sales Portal fetch error:", err);
      toast.error("স্টক ডাটা লোড ব্যর্থ হয়েছে", "ত্রুটি");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const drivers = useMemo(() => vehicleStaff.filter((s) => s.staff_role === "DRIVER"), [vehicleStaff]);
  const loaders = useMemo(() => vehicleStaff.filter((s) => s.staff_role === "LOADER" || s.staff_role === "HELPER"), [vehicleStaff]);

  const filteredFeeds = useMemo(() => {
    if (!searchQuery.trim()) return feedProducts;
    const q = searchQuery.toLowerCase();
    return feedProducts.filter((p) => p.product_name.toLowerCase().includes(q));
  }, [feedProducts, searchQuery]);

  const filteredChicks = useMemo(() => {
    if (!searchQuery.trim()) return chickenStock;
    const q = searchQuery.toLowerCase();
    return chickenStock.filter(
      (f) => f.shed_name.toLowerCase().includes(q) || f.breed.toLowerCase().includes(q) || f.flock_code.toLowerCase().includes(q)
    );
  }, [chickenStock, searchQuery]);

  const filteredOthers = useMemo(() => {
    if (!searchQuery.trim()) return otherProducts;
    const q = searchQuery.toLowerCase();
    return otherProducts.filter((p) => p.product_name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
  }, [otherProducts, searchQuery]);

  // Row Draft Helpers
  const getFeedDraft = (row: FeedProductRow): RowSaleDraft => {
    const k = `FEED-${row.id}`;
    return rowDrafts[k] || { qty: "1", unit: "Bag", rate: String(row.sell_price || row.cost_price || 3200) };
  };

  const updateFeedDraft = (row: FeedProductRow, patch: Partial<RowSaleDraft>) => {
    const k = `FEED-${row.id}`;
    const prev = getFeedDraft(row);
    let nextRate = patch.rate !== undefined ? patch.rate : prev.rate;
    if (patch.unit && patch.unit !== prev.unit && patch.rate === undefined) {
      const bagPrice = row.sell_price || row.cost_price || 3200;
      nextRate =
        patch.unit === "Kg"
          ? String(Number((bagPrice / (row.bag_weight_kg || 50)).toFixed(2)))
          : String(bagPrice);
    }
    setRowDrafts((d) => ({ ...d, [k]: { ...prev, ...patch, rate: nextRate } }));
  };

  const getChickDraft = (row: ChickenStockRow): RowSaleDraft => {
    const k = `CHK-${row.id}`;
    return (
      rowDrafts[k] || {
        qty: row.flock_purpose === "CHICK_TRADING" ? "100" : "1",
        unit: "Piece",
        rate: String(row.sell_price_per_bird || 55),
      }
    );
  };

  const updateChickDraft = (row: ChickenStockRow, patch: Partial<RowSaleDraft>) => {
    const k = `CHK-${row.id}`;
    const prev = getChickDraft(row);
    setRowDrafts((d) => ({ ...d, [k]: { ...prev, ...patch } }));
  };

  const getOtherDraft = (row: GeneralProductRow): RowSaleDraft => {
    const k = `OTH-${row.id}`;
    return rowDrafts[k] || { qty: "1", unit: row.unit || "Pcs", rate: String(row.sell_price || 0) };
  };

  const updateOtherDraft = (row: GeneralProductRow, patch: Partial<RowSaleDraft>) => {
    const k = `OTH-${row.id}`;
    const prev = getOtherDraft(row);
    setRowDrafts((d) => ({ ...d, [k]: { ...prev, ...patch } }));
  };

  // Add to Cart Handlers
  const handleAddFeedToCart = (row: FeedProductRow) => {
    const d = getFeedDraft(row);
    const qty = parseFloat(d.qty || "0");
    const rate = parseFloat(d.rate || "0");
    if (qty <= 0 || rate <= 0) {
      toast.error("সঠিক পরিমাণ ও বিক্রয় দর লিখুন", "সতর্কতা");
      return;
    }
    const reqBags = d.unit === "Kg" ? qty / (row.bag_weight_kg || 50) : qty;
    if (reqBags > row.quantity + 0.001) {
      toast.error(`স্টকে আছে ${row.quantity.toFixed(2)} বস্তা!`, "স্টক সতর্কতা");
      return;
    }
    addItem(
      {
        cart_key: `FEED-${row.id}-${d.unit}`,
        product_id: row.id,
        product_name: row.product_name,
        barcode: `FEED-${row.id}`,
        cost_price: row.cost_price,
        selling_price: rate,
        base_price: row.sell_price,
        base_unit: "Bag",
        stock: row.quantity,
        unit: d.unit,
        category: row.target_type === "FISH" ? "মাছের ফিড" : "মুরগির ফিড",
        line_discount: 0,
        stock_source: {
          source_type: "FEED",
          source_id: row.id,
          bag_weight_kg: row.bag_weight_kg,
          target_type: row.target_type === "FISH" ? "FISH" : "POULTRY",
        },
      },
      qty
    );
    toast.success(`${row.product_name} (${qty} ${getUnitBanglaLabel(d.unit)}) কার্টে যুক্ত হয়েছে`);
  };

  const handleAddEggToCart = () => {
    if (!unifiedEggStock) return;
    const qty = parseFloat(eggDraft.qty || "0");
    const pieceRate = parseFloat(eggPieceRateInput || "0");
    const mult = getEggUnitMultiplier(eggDraft.unit);
    const unitRate = Number((pieceRate * mult).toFixed(2));
    if (qty <= 0 || pieceRate <= 0) {
      toast.error("সঠিক ডিমের পরিমাণ ও দর লিখুন", "সতর্কতা");
      return;
    }
    const reqPieces = Math.round(qty * mult);
    const inCartPieces = cart
      .filter((c) => c.stock_source?.source_type === "EGG")
      .reduce((s, c) => s + Math.round(c.quantity * getEggUnitMultiplier(c.unit)), 0);
    if (reqPieces > Math.max(0, unifiedEggStock.total_pieces - inCartPieces)) {
      toast.error(`স্টকে পর্যাপ্ত ডিম নেই! অবশিষ্ট: ${Math.max(0, unifiedEggStock.total_pieces - inCartPieces)} পিস`, "স্টক সতর্কতা");
      return;
    }

    const gradeName = eggDraft.grade || "বড় ডিম";
    const displayLabel =
      eggDraft.unit === "Tray"
        ? `${gradeName} (${qty}×৩০=${reqPieces} পিস @ ৳${pieceRate})`
        : gradeName;

    addItem(
      {
        cart_key: `EGG-${gradeName}-${eggDraft.unit}-${pieceRate}`,
        product_id: unifiedEggStock.product_id || 0,
        product_name: displayLabel,
        barcode: "EGG-UNIFIED",
        cost_price: unifiedEggStock.cost_price || 0,
        selling_price: unitRate,
        base_price: pieceRate,
        base_unit: "Piece",
        stock: unifiedEggStock.total_pieces,
        unit: eggDraft.unit,
        category: "ডিম",
        line_discount: 0,
        stock_source: {
          source_type: "EGG",
          source_id: 0,
          egg_grade: displayLabel,
        },
      },
      qty
    );
    toast.success(`${gradeName} (${qty} ${getUnitBanglaLabel(eggDraft.unit)}) কার্টে যুক্ত হয়েছে`);
  };

  const handleAddChickToCart = (row: ChickenStockRow) => {
    const d = getChickDraft(row);
    const qty = parseFloat(d.qty || "0");
    const rate = parseFloat(d.rate || "0");
    if (qty <= 0 || rate <= 0) {
      toast.error("সঠিক সংখ্যা ও দর লিখুন", "সতর্কতা");
      return;
    }
    if (d.unit === "Piece" && qty > row.current_birds) {
      toast.error(`স্টকে বর্তমান আছে ${row.current_birds} টি!`, "স্টক সতর্কতা");
      return;
    }
    const label = row.flock_purpose === "CHICK_TRADING" ? `বাচ্চা - ${row.breed}` : `${row.breed} (${row.shed_name})`;
    addItem(
      {
        cart_key: `CHICKEN-${row.id}-${d.unit}`,
        product_id: row.linked_product?.id || 0,
        product_name: label,
        barcode: row.flock_code,
        cost_price: row.cost_price_per_bird || 0,
        selling_price: rate,
        base_price: rate,
        base_unit: d.unit,
        stock: row.current_birds,
        unit: d.unit,
        category: row.flock_purpose === "CHICK_TRADING" ? "১ দিনের বাচ্চা" : "মুরগি",
        line_discount: 0,
        stock_source: {
          source_type: "CHICKEN",
          source_id: row.id,
        },
      },
      qty
    );
    toast.success(`${label} (${qty} ${getUnitBanglaLabel(d.unit)}) কার্টে যুক্ত হয়েছে`);
  };

  const handleAddOtherToCart = (row: GeneralProductRow) => {
    const d = getOtherDraft(row);
    const qty = parseFloat(d.qty || "0");
    const rate = parseFloat(d.rate || "0");
    if (qty <= 0 || rate <= 0) {
      toast.error("সঠিক পরিমাণ ও দর লিখুন", "সতর্কতা");
      return;
    }
    if (qty > row.quantity) {
      toast.error(`স্টকে বর্তমান আছে ${row.quantity} ${row.unit}!`, "স্টক সতর্কতা");
      return;
    }
    addItem(
      {
        cart_key: `PROD-${row.id}`,
        product_id: row.id,
        product_name: row.product_name,
        barcode: `PRD-${row.id}`,
        cost_price: row.cost_price,
        selling_price: rate,
        base_price: rate,
        base_unit: row.unit,
        stock: row.quantity,
        unit: row.unit,
        category: row.category,
        line_discount: 0,
        stock_source: { source_type: "PRODUCT", source_id: row.id },
      },
      qty
    );
    toast.success(`${row.product_name} কার্টে যুক্ত হয়েছে`);
  };

  const handleToggleLoader = (name: string) => {
    const list = dispatchForm.loader_names
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const next = list.includes(name) ? list.filter((x) => x !== name) : [...list, name];
    setDispatchForm((p) => ({ ...p, loader_names: next.join(", ") }));
  };

  const customerOptions: SelectOption[] = useMemo(
    () =>
      customers.map((c) => ({
        value: c.id,
        label: c.customer_name,
        subLabel: `${c.mobile || ""}${c.address_details ? ` • ${c.address_details}` : ""}`,
        badge: c.previous_due_amount > 0 ? `জের: ${formatBdCurrency(c.previous_due_amount)}` : undefined,
      })),
    [customers]
  );

  const handleSubmitOrder = async () => {
    if (cart.length === 0) {
      toast.error("কার্ট খালি! প্রথমে পণ্য যোগ করুন।", "সতর্কতা");
      return;
    }
    if (!selectedCustomer) {
      toast.error("অনুগ্রহ করে কাস্টমার নির্বাচন করুন।", "সতর্কতা");
      return;
    }

    try {
      setSubmittingOrder(true);
      const customerDelCharge = getCustomerDeliveryCharge();
      const officeDelCharge = deliveryChargePayer === "OFFICE" ? deliveryCharge : 0;
      const netPayable = getGrandTotal();
      const currentDue = getDueAmount();

      const mappedItems = cart.map((item) => ({
        product_id: item.product_id || 0,
        product_name: item.product_name,
        quantity: item.quantity,
        unit: item.unit || "Piece",
        price: item.cost_price || 0,
        unit_price: item.selling_price,
        selling_price: item.selling_price,
        stock_source: item.stock_source || null,
      }));

      const orderPayload: any = {
        customer_id: selectedCustomer.id,
        invoice_date: new Date().toISOString().split("T")[0],
        sub_total: getSubTotal(),
        discount_amount: discount,
        discount_type: discountType,
        delivery_charge: customerDelCharge,
        delivery_charge_payer: deliveryChargePayer,
        office_delivery_charge: officeDelCharge,
        return_adjustment_amount: 0,
        net_payable: netPayable,
        paid_amount: paidAmount,
        due_amount: currentDue,
        previous_due_amount: selectedCustomer.previous_due_amount || 0,
        payment_method: paymentMethod,
        transaction_id: transactionId || null,
        order_note: orderNote.trim() || null,
        products: mappedItems,
        items: mappedItems,
      };

      if (dispatchForm.vehicle_id) {
        orderPayload.vehicle_dispatch = {
          vehicle_id: Number(dispatchForm.vehicle_id),
          driver_id: dispatchForm.driver_id ? Number(dispatchForm.driver_id) : null,
          driver_name: dispatchForm.driver_name,
          loader_names: dispatchForm.loader_names,
          destination: dispatchForm.destination || selectedCustomer.address_details || selectedCustomer.customer_name,
          loading_cost: Number(dispatchForm.loading_cost || 0),
          driver_allowance: Number(dispatchForm.driver_allowance || 0),
          fuel_cost: Number(dispatchForm.fuel_cost || 0),
        };
      }

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orderPayload),
      });
      const json = await res.json();

      if (res.ok && (json.status === "success" || json.success)) {
        toast.success(
          json.trip_no
            ? `ক্যাশ মেমো #${json.order_no} ও গাড়ি ট্রিপ #${json.trip_no} সম্পন্ন হয়েছে!`
            : `ক্যাশ মেমো #${json.order_no} সফলভাবে সম্পন্ন হয়েছে!`,
          "অভিনন্দন"
        );
        const orderId = json.invoice_id || json.order_id;
        if (orderId) {
          const rRes = await fetch(`/api/invoice-print-receipt?id=${orderId}`);
          const rJson = await rRes.json();
          if (rJson.status === "success" && rJson.rows) {
            setCompletedOrder(rJson.rows);
            setIsReceiptModalOpen(true);
          }
        }
        clearCart();
        setDispatchForm({
          vehicle_id: "",
          driver_id: "",
          driver_name: "",
          loader_names: "",
          destination: "",
          loading_cost: "0",
          driver_allowance: "0",
          fuel_cost: "0",
        });
        setDispatchExpanded(false);
        await loadInitialData();
      } else {
        toast.error(json.message || "অর্ডার সম্পন্ন করতে ব্যর্থ হয়েছে", "ত্রুটি");
      }
    } catch (err: any) {
      toast.error(err?.message || "সার্ভার এরর", "ত্রুটি");
    } finally {
      setSubmittingOrder(false);
    }
  };

  if (loading && feedProducts.length === 0 && !unifiedEggStock) {
    return <PosFullSkeleton />;
  }

  const subtotal = getSubTotal();
  const netPayable = getGrandTotal();
  const prevDue = selectedCustomer?.previous_due_amount || 0;
  const totalWithPrev = prevDue + netPayable;
  const finalBalanceDue = Math.max(0, totalWithPrev - paidAmount);

  return (
    <div className="h-[calc(100vh-76px)] flex flex-col bg-[#faf7f2] dark:bg-[#090e1a] text-slate-800 dark:text-slate-100 select-none overflow-hidden">
      {/* 1. TOP BAR */}
      <section className="bg-white dark:bg-[#111827] border border-[#d6d0c4] dark:border-[#263449] rounded-2xl py-2 px-3 sm:px-4 mb-2 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f] dark:bg-amber-500/15 dark:text-amber-400 flex items-center justify-center shrink-0">
            <ShoppingCart className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-black text-[#1e3a5f] dark:text-white leading-tight m-0">
              বিক্রয় পোর্টাল — মেসার্স ইমাম হাসমী
            </h1>
            <p className="text-[10px] text-slate-500 m-0">
              ফিড (মুরগি/মাছ), ডিম, ১ দিনের বাচ্চা, ঔষধ ও নিজস্ব গাড়ি ডেলিভারি বিলিং
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-64 sm:w-80">
            <CustomSelect
              options={customerOptions}
              value={selectedCustomer?.id}
              onChange={(val) => {
                const c = customers.find((x) => x.id === Number(val));
                if (c) {
                  setCustomer(c);
                  setDispatchForm((p) => ({ ...p, destination: c.address_details || p.destination }));
                }
              }}
              placeholder="কাস্টমার নির্বাচন করুন..."
              searchThreshold={0}
              triggerClassName="h-[36px] text-xs font-bold"
            />
          </div>
          <button
            type="button"
            onClick={() => setIsCustomerModalOpen(true)}
            className="h-[36px] px-3 rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-amber-300" />
            <span>নতুন কাস্টমার</span>
          </button>
        </div>
      </section>

      {/* 2. MAIN TWO-COLUMN 100VH WORKSPACE */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2.5 min-h-0 overflow-hidden">
        {/* LEFT: CATALOG / STOCK TABLES (7 cols) */}
        <div className="lg:col-span-7 flex flex-col min-h-0 bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden">
          {/* Category Tabs + Search */}
          <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 shrink-0 bg-[#faf7f2]/70 dark:bg-slate-900/50">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {[
                { id: "ALL", label: "সব পণ্য" },
                { id: "FEED", label: `🌾 ফিড (${feedProducts.length})` },
                { id: "EGGS", label: `🥚 ডিম` },
                { id: "CHICKS", label: `🐥 বাচ্চা ও মুরগি (${chickenStock.length})` },
                { id: "MEDICINE", label: `💊 ঔষধ ও অন্যান্য (${otherProducts.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedCategory(t.id as any)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer transition-all ${
                    selectedCategory === t.id
                      ? "bg-[#1e3a5f] text-white shadow-xs"
                      : "bg-white dark:bg-slate-800 border border-[#d6d0c4] dark:border-[#263449] text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="relative sm:w-52 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="পণ্য খুঁজুন..."
                className="w-full h-[34px] pl-8 pr-3 rounded-xl bg-white dark:bg-slate-900 border border-[#d6d0c4] dark:border-[#263449] text-xs"
              />
            </div>
          </div>

          {/* Scrollable Product Rows */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-3 custom-scrollbar">
            {/* A. FEED SECTION (90% Poultry Feed + 10% Fish Feed) */}
            {(selectedCategory === "ALL" || selectedCategory === "FEED") && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-black text-[#1e3a5f] dark:text-amber-300 flex items-center gap-1.5">
                    <Boxes className="w-4 h-4 text-amber-600" />
                    মুরগি ও মাছের ফিড স্টক
                  </span>
                </div>
                <div className="border border-[#d6d0c4] dark:border-[#263449] rounded-xl overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="table-header-brand">
                        <th className="p-2 text-left">ফিডের নাম</th>
                        <th className="p-2 text-center">মজুত</th>
                        <th className="p-2 text-center w-20">পরিমাণ</th>
                        <th className="p-2 text-center w-24">একক</th>
                        <th className="p-2 text-center w-24">দর (৳)</th>
                        <th className="p-2 text-center w-16">যোগ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredFeeds.map((f) => {
                        const d = getFeedDraft(f);
                        return (
                          <tr key={f.id} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/50">
                            <td className="p-2">
                              <div className="font-bold text-slate-900 dark:text-white">{f.product_name}</div>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  f.target_type === "FISH"
                                    ? "bg-sky-100 text-sky-800"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {f.target_type === "FISH" ? "মাছের ফিড" : "মুরগির ফিড"} • {f.bag_weight_kg} কেজি/বস্তা
                              </span>
                            </td>
                            <td className="p-2 text-center whitespace-nowrap font-bold text-[#1e3a5f] dark:text-sky-300">
                              {f.quantity.toFixed(1)} বস্তা
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="0.5"
                                step="any"
                                value={d.qty}
                                onChange={(e) => updateFeedDraft(f, { qty: e.target.value })}
                                className="w-full h-[32px] px-2 rounded-lg border border-[#d6d0c4] dark:border-[#263449] text-center font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5">
                              <select
                                value={d.unit}
                                onChange={(e) => updateFeedDraft(f, { unit: e.target.value })}
                                className="w-full h-[32px] px-1.5 rounded-lg border border-[#d6d0c4] dark:border-[#263449] text-xs font-bold bg-white dark:bg-slate-900"
                              >
                                <option value="Bag">বস্তা</option>
                                <option value="Kg">কেজি</option>
                              </select>
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="1"
                                step="any"
                                value={d.rate}
                                onChange={(e) => updateFeedDraft(f, { rate: e.target.value })}
                                className="w-full h-[32px] px-2 rounded-lg border border-[#d6d0c4] dark:border-[#263449] text-right font-mono font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleAddFeedToCart(f)}
                                className="h-[32px] px-2.5 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold cursor-pointer"
                              >
                                +
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* B. EGGS SECTION (Image 3 style: Grade + Trays x 30 x per-piece rate!) */}
            {(selectedCategory === "ALL" || selectedCategory === "EGGS") && unifiedEggStock && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-black text-[#1e3a5f] dark:text-amber-300 flex items-center gap-1.5">
                    <Egg className="w-4 h-4 text-amber-600" />
                    ডিম বিক্রয় (নিজস্ব খামার + বিনিময় স্টক: {unifiedEggStock.total_pieces.toLocaleString()} পিস / {unifiedEggStock.trays.toLocaleString()} খাঁচা)
                  </span>
                </div>
                <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end text-xs">
                    <div>
                      <label className="block text-[10.5px] font-bold mb-1">ডিমের ধরন / গ্রেড</label>
                      <select
                        value={eggDraft.grade || "বড় ডিম"}
                        onChange={(e) => setEggDraft((p) => ({ ...p, grade: e.target.value }))}
                        className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] bg-white dark:bg-slate-900 font-bold"
                      >
                        {EGG_GRADE_OPTIONS.map((g) => (
                          <option key={g.value} value={g.value}>
                            {g.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold mb-1">একক</label>
                      <select
                        value={eggDraft.unit}
                        onChange={(e) => setEggDraft((p) => ({ ...p, unit: e.target.value }))}
                        className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] bg-white dark:bg-slate-900 font-bold"
                      >
                        <option value="Tray">খাঁচা (৩০ পিস)</option>
                        <option value="Piece">পিস</option>
                        <option value="Hali">হালি (৪ পিস)</option>
                        <option value="Dozen">ডজন (১২ পিস)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold mb-1">পরিমাণ ({getUnitBanglaLabel(eggDraft.unit)})</label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={eggDraft.qty}
                        onChange={(e) => setEggDraft((p) => ({ ...p, qty: e.target.value }))}
                        className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] bg-white dark:bg-slate-900 text-center font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold mb-1">প্রতি পিস দর (৳)</label>
                      <input
                        type="number"
                        min="0.1"
                        step="0.05"
                        value={eggPieceRateInput}
                        onChange={(e) => setEggPieceRateInput(e.target.value)}
                        className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] bg-white dark:bg-slate-900 text-right font-mono font-bold"
                      />
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={handleAddEggToCart}
                        className="w-full h-[34px] rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                      >
                        + কার্টে যোগ
                      </button>
                    </div>
                  </div>
                  <div className="text-[11px] font-bold text-amber-900 dark:text-amber-300 flex justify-between">
                    <span>
                      হিসাব: {eggDraft.qty || 0} {getUnitBanglaLabel(eggDraft.unit)} ={" "}
                      {Math.round((parseFloat(eggDraft.qty || "0") || 0) * getEggUnitMultiplier(eggDraft.unit)).toLocaleString()} পিস × ৳{eggPieceRateInput}
                    </span>
                    <span className="font-mono">
                      মোট:{" "}
                      {formatBdCurrency(
                        (parseFloat(eggDraft.qty || "0") || 0) *
                          getEggUnitMultiplier(eggDraft.unit) *
                          (parseFloat(eggPieceRateInput || "0") || 0)
                      )}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* C. DAY-OLD CHICKS & POULTRY SECTION */}
            {(selectedCategory === "ALL" || selectedCategory === "CHICKS") && filteredChicks.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-black text-[#1e3a5f] dark:text-amber-300 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-teal-600" />
                    ১ দিনের বাচ্চা ও মুরগির স্টক
                  </span>
                </div>
                <div className="border border-[#d6d0c4] dark:border-[#263449] rounded-xl overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="table-header-brand">
                        <th className="p-2 text-left">জাত ও শেড / স্টক</th>
                        <th className="p-2 text-center">মজুত</th>
                        <th className="p-2 text-center w-20">সংখ্যা</th>
                        <th className="p-2 text-center w-24">দর (৳/পিস)</th>
                        <th className="p-2 text-center w-16">যোগ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredChicks.map((c) => {
                        const d = getChickDraft(c);
                        return (
                          <tr key={c.id} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/50">
                            <td className="p-2">
                              <div className="font-bold text-slate-900 dark:text-white">{c.breed}</div>
                              <div className="text-[10px] text-slate-500">
                                {c.flock_purpose === "CHICK_TRADING" ? "🐥 বাচ্চা বিক্রয় স্টক" : `🏠 ${c.shed_name}`}
                              </div>
                            </td>
                            <td className="p-2 text-center font-bold">{c.current_birds.toLocaleString()} টি</td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="1"
                                value={d.qty}
                                onChange={(e) => updateChickDraft(c, { qty: e.target.value })}
                                className="w-full h-[32px] px-2 rounded-lg border border-[#d6d0c4] text-center font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="1"
                                step="any"
                                value={d.rate}
                                onChange={(e) => updateChickDraft(c, { rate: e.target.value })}
                                className="w-full h-[32px] px-2 rounded-lg border border-[#d6d0c4] text-right font-mono font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleAddChickToCart(c)}
                                className="h-[32px] px-2.5 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold cursor-pointer"
                              >
                                +
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* D. MEDICINE & OTHER PRODUCTS */}
            {(selectedCategory === "ALL" || selectedCategory === "MEDICINE") && filteredOthers.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-black text-[#1e3a5f] dark:text-amber-300 flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-rose-600" />
                    ঔষধ, ট্রে ও অন্যান্য পণ্য
                  </span>
                </div>
                <div className="border border-[#d6d0c4] dark:border-[#263449] rounded-xl overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="table-header-brand">
                        <th className="p-2 text-left">পণ্যের নাম</th>
                        <th className="p-2 text-center">মজুত</th>
                        <th className="p-2 text-center w-20">পরিমাণ</th>
                        <th className="p-2 text-center w-24">দর (৳)</th>
                        <th className="p-2 text-center w-16">যোগ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredOthers.map((p) => {
                        const d = getOtherDraft(p);
                        return (
                          <tr key={p.id} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/50">
                            <td className="p-2">
                              <div className="font-bold text-slate-900 dark:text-white">{p.product_name}</div>
                              <div className="text-[10px] text-slate-400">{p.category}</div>
                            </td>
                            <td className="p-2 text-center font-bold">
                              {p.quantity} {p.unit}
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="1"
                                value={d.qty}
                                onChange={(e) => updateOtherDraft(p, { qty: e.target.value })}
                                className="w-full h-[32px] px-2 rounded-lg border border-[#d6d0c4] text-center font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="1"
                                step="any"
                                value={d.rate}
                                onChange={(e) => updateOtherDraft(p, { rate: e.target.value })}
                                className="w-full h-[32px] px-2 rounded-lg border border-[#d6d0c4] text-right font-mono font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleAddOtherToCart(p)}
                                className="h-[32px] px-2.5 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold cursor-pointer"
                              >
                                +
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: CART + VEHICLE DISPATCH + PINNED CHECKOUT (5 cols) */}
        <div className="lg:col-span-5 flex flex-col min-h-0 bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden">
          {/* Sticky Cart Header */}
          <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-amber-300" />
              <span className="text-xs font-black">বিক্রয় কার্ট ({cart.length} আইটেম)</span>
            </div>
            <button
              type="button"
              onClick={() => clearCart()}
              className="text-[11px] font-bold text-amber-200 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>রিসেট</span>
            </button>
          </div>

          {/* Independently Scrollable Cart Items */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-2 custom-scrollbar">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs py-8">
                <ShoppingCart className="w-8 h-8 opacity-30 mb-2" />
                <p className="font-bold">কার্ট খালি আছে</p>
                <p className="text-[11px]">বাম পাশ থেকে ফিড, ডিম, বাচ্চা বা ঔষধ যোগ করুন</p>
              </div>
            ) : (
              cart.map((item) => {
                const key = item.cart_key || String(item.product_id);
                return (
                  <div
                    key={key}
                    className="p-2.5 rounded-xl bg-[#faf7f2] dark:bg-slate-800/70 border border-[#d6d0c4] dark:border-[#263449] text-xs space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-slate-900 dark:text-white leading-tight">{item.product_name}</div>
                      <button
                        type="button"
                        onClick={() => removeItem(key)}
                        className="text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0.1"
                          step="any"
                          value={item.quantity}
                          onChange={(e) => updateQty(key, parseFloat(e.target.value) || 0)}
                          className="w-16 h-[28px] px-1.5 rounded-lg border border-[#d6d0c4] bg-white dark:bg-slate-900 text-center font-bold"
                        />
                        <span className="text-[11px] font-semibold text-slate-500">{getUnitBanglaLabel(item.unit)}</span>
                        <span className="text-slate-400">×</span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={item.selling_price}
                          onChange={(e) => updatePrice(key, parseFloat(e.target.value) || 0)}
                          className="w-20 h-[28px] px-1.5 rounded-lg border border-[#d6d0c4] bg-white dark:bg-slate-900 text-right font-mono font-bold"
                        />
                      </div>
                      <div className="font-mono font-black text-[#1e3a5f] dark:text-amber-300">
                        {formatBdCurrency(item.quantity * item.selling_price)}
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {/* Inline Own Vehicle & Loader Dispatch Accordion */}
            <div className="rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 overflow-hidden">
              <button
                type="button"
                onClick={() => setDispatchExpanded((o) => !o)}
                className="w-full px-3 py-2 flex items-center justify-between text-xs font-black text-[#1e3a5f] dark:text-amber-300 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-amber-600" />
                  <span>
                    নিজস্ব গাড়ি, ড্রাইভার ও লোডার নির্ধারণ
                    {dispatchForm.vehicle_id && " (নির্বাচিত ✓)"}
                  </span>
                </span>
                {dispatchExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {dispatchExpanded && (
                <div className="px-3 pb-3 pt-1 space-y-2 text-[11px] border-t border-amber-200 dark:border-amber-800/40">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold mb-0.5">কোন গাড়ি</label>
                      <select
                        value={dispatchForm.vehicle_id}
                        onChange={(e) => {
                          const vId = e.target.value;
                          const v = vehicles.find((x) => String(x.id) === vId);
                          setDispatchForm((p) => ({
                            ...p,
                            vehicle_id: vId,
                            driver_id: v?.default_driver_id ? String(v.default_driver_id) : p.driver_id,
                            driver_name: v?.default_driver_name || p.driver_name,
                          }));
                        }}
                        className="w-full h-[32px] px-2 rounded-lg border border-[#d6d0c4] bg-white dark:bg-slate-900 font-bold"
                      >
                        <option value="">-- গাড়ি নেই --</option>
                        {vehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.vehicle_no} ({v.vehicle_name})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold mb-0.5">কোন ড্রাইভার</label>
                      <select
                        value={dispatchForm.driver_id}
                        onChange={(e) => {
                          const d = drivers.find((x) => String(x.id) === e.target.value);
                          setDispatchForm((p) => ({ ...p, driver_id: e.target.value, driver_name: d?.name || "" }));
                        }}
                        className="w-full h-[32px] px-2 rounded-lg border border-[#d6d0c4] bg-white dark:bg-slate-900 font-bold"
                      >
                        <option value="">-- ড্রাইভার --</option>
                        {drivers.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold mb-0.5">কে মাল গাড়িতে লোড করছে (লোডার)</label>
                    <div className="flex flex-wrap gap-1 mb-1">
                      {loaders.map((l) => {
                        const active = dispatchForm.loader_names.includes(l.name);
                        return (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => handleToggleLoader(l.name)}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                              active ? "bg-[#1e3a5f] text-white" : "bg-white border border-amber-300 text-slate-700"
                            }`}
                          >
                            {active ? "✓ " : "+ "}
                            {l.name}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      value={dispatchForm.loader_names}
                      onChange={(e) => setDispatchForm((p) => ({ ...p, loader_names: e.target.value }))}
                      placeholder="লোডারদের নাম লিখুন"
                      className="w-full h-[30px] px-2 rounded-lg border border-[#d6d0c4] bg-white dark:bg-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold mb-0.5">কোথায় যাবে (গন্তব্য)</label>
                      <input
                        type="text"
                        value={dispatchForm.destination}
                        onChange={(e) => setDispatchForm((p) => ({ ...p, destination: e.target.value }))}
                        placeholder="গন্তব্যের ঠিকানা"
                        className="w-full h-[30px] px-2 rounded-lg border border-[#d6d0c4] bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-0.5">লোডিং / ড্রাইভার / তেল খরচ</label>
                      <div className="grid grid-cols-3 gap-1">
                        <input
                          type="number"
                          min="0"
                          placeholder="লোড"
                          value={dispatchForm.loading_cost}
                          onChange={(e) => setDispatchForm((p) => ({ ...p, loading_cost: e.target.value }))}
                          className="h-[30px] px-1 rounded border border-[#d6d0c4] bg-white dark:bg-slate-900 text-center"
                          title="লোডিং খরচ"
                        />
                        <input
                          type="number"
                          min="0"
                          placeholder="ভাতা"
                          value={dispatchForm.driver_allowance}
                          onChange={(e) => setDispatchForm((p) => ({ ...p, driver_allowance: e.target.value }))}
                          className="h-[30px] px-1 rounded border border-[#d6d0c4] bg-white dark:bg-slate-900 text-center"
                          title="ড্রাইভার ভাতা"
                        />
                        <input
                          type="number"
                          min="0"
                          placeholder="তেল"
                          value={dispatchForm.fuel_cost}
                          onChange={(e) => setDispatchForm((p) => ({ ...p, fuel_cost: e.target.value }))}
                          className="h-[30px] px-1 rounded border border-[#d6d0c4] bg-white dark:bg-slate-900 text-center"
                          title="তেল খরচ"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* PINNED BOTTOM CHECKOUT CONTROLS (Always visible, 100vh rule) */}
          <div className="p-3 border-t-2 border-[#1e3a5f]/20 bg-[#faf7f2] dark:bg-slate-900/90 space-y-2 shrink-0 text-xs">
            {/* Delivery Charge + Payer Toggle (Customer vs Office) */}
            <div className="grid grid-cols-12 gap-1.5 items-center">
              <div className="col-span-5">
                <label className="block text-[10px] font-bold text-slate-500">গাড়ি ভাড়া / ডেলিভারি (৳)</label>
                <input
                  type="number"
                  min="0"
                  value={deliveryCharge || ""}
                  onChange={(e) => setDeliveryCharge(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="w-full h-[32px] px-2 rounded-lg border border-[#d6d0c4] bg-white dark:bg-slate-800 font-mono font-bold"
                />
              </div>
              <div className="col-span-7">
                <label className="block text-[10px] font-bold text-slate-500">ডেলিভারি চার্জ কে দিবে?</label>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setDeliveryChargePayer("CUSTOMER")}
                    className={`h-[32px] rounded-lg text-[10.5px] font-bold cursor-pointer transition-all ${
                      deliveryChargePayer === "CUSTOMER"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "bg-white dark:bg-slate-800 border border-[#d6d0c4] text-slate-600"
                    }`}
                  >
                    কাস্টমার দিবে
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryChargePayer("OFFICE")}
                    className={`h-[32px] rounded-lg text-[10.5px] font-bold cursor-pointer transition-all ${
                      deliveryChargePayer === "OFFICE"
                        ? "bg-amber-600 text-white shadow-xs"
                        : "bg-white dark:bg-slate-800 border border-[#d6d0c4] text-slate-600"
                    }`}
                  >
                    অফিস দিবে
                  </button>
                </div>
              </div>
            </div>

            {/* Discount + Payment Method + Paid Amount */}
            <div className="grid grid-cols-3 gap-1.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-500">ছাড় (৳)</label>
                <input
                  type="number"
                  min="0"
                  value={discount || ""}
                  onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="w-full h-[32px] px-2 rounded-lg border border-[#d6d0c4] bg-white dark:bg-slate-800 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500">পরিশোধ মাধ্যম</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full h-[32px] px-1.5 rounded-lg border border-[#d6d0c4] bg-white dark:bg-slate-800 font-bold"
                >
                  <option value="Cash">নগদ (Cash)</option>
                  <option value="Bank">ব্যাংক জমা</option>
                  <option value="bKash">বিকাশ</option>
                  <option value="Nagad">নগদ MFS</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500">জমা / পরিশোধ (৳)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={paidAmount || ""}
                  onChange={(e) => setPaidAmount(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="w-full h-[32px] px-2 rounded-lg border border-emerald-500 bg-white dark:bg-slate-800 font-mono font-black text-emerald-700"
                />
              </div>
            </div>

            {/* Summary Totals Box */}
            <div className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-[#d6d0c4] dark:border-[#263449] space-y-0.5 text-[11px]">
              <div className="flex justify-between">
                <span>বর্তমান বিল: <strong>{formatBdCurrency(subtotal)}</strong></span>
                <span>পূর্বের জের: <strong>{formatBdCurrency(prevDue)}</strong></span>
              </div>
              {deliveryCharge > 0 && (
                <div className="flex justify-between text-[10.5px]">
                  <span>ডেলিভারি চার্জ:</span>
                  {deliveryChargePayer === "OFFICE" ? (
                    <span className="font-bold text-amber-700">৳0 (অফিস হতে কর্তন: {formatBdCurrency(deliveryCharge)})</span>
                  ) : (
                    <span className="font-bold text-emerald-700">+{formatBdCurrency(deliveryCharge)} (কাস্টমার)</span>
                  )}
                </div>
              )}
              <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-slate-700 text-xs font-black">
                <span className="text-[#1e3a5f] dark:text-amber-300">মোট: {formatBdCurrency(totalWithPrev)}</span>
                <span className="text-rose-600">পাওনা: {formatBdCurrency(finalBalanceDue)}</span>
              </div>
            </div>

            {/* Submit & Full Paid Buttons */}
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setPaidAmount(netPayable)}
                className="h-[40px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-[#0f1f38] font-black text-xs cursor-pointer shrink-0"
              >
                নগদ ফুল পেইড
              </button>
              <button
                type="button"
                disabled={submittingOrder || cart.length === 0}
                onClick={handleSubmitOrder}
                className="flex-1 h-[40px] rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:opacity-95 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                {submittingOrder ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 text-amber-300" />}
                <span>ক্যাশ মেমো সম্পন্ন করুন</span>
              </button>
              {completedOrder && (
                <button
                  type="button"
                  onClick={() => setIsReceiptModalOpen(true)}
                  className="h-[40px] px-3 rounded-xl border border-[#1e3a5f] text-[#1e3a5f] dark:text-amber-300 font-bold text-xs flex items-center cursor-pointer"
                  title="সর্বশেষ মেমো প্রিন্ট করুন"
                >
                  <Printer className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      <CustomerModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        onCustomerCreated={(newCust) => {
          setCustomers((prev) => [newCust, ...prev]);
          setCustomer(newCust);
          setIsCustomerModalOpen(false);
        }}
      />

      {isReceiptModalOpen && completedOrder && (
        <ThermalReceiptModal
          receiptData={completedOrder}
          onClose={() => setIsReceiptModalOpen(false)}
        />
      )}
    </div>
  );
}

export default function SalesPortalPage() {
  return (
    <Suspense fallback={<PosFullSkeleton />}>
      <SalesPortalContent />
    </Suspense>
  );
}
