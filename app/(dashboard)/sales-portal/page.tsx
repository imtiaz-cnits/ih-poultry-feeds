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
  ArrowLeft,
  AlertTriangle,
  Wheat,
  X,
} from "lucide-react";
import { usePosStore, Customer } from "@/lib/pos-store";
import { formatBdCurrency } from "@/lib/utils";
import { formatUnitBangla } from "@/lib/tiles-calculator";
import { ThermalReceiptModal } from "@/components/pos/thermal-receipt";
import { CustomerModal } from "@/components/pos/customer-modal";
import { useToast } from "@/components/ui/toast";
import { CustomSelect, SelectOption } from "@/components/ui/custom-select";
import { BRAND } from "@/lib/brand";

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
  is_corn?: boolean;
  bag_weight_kg?: number;
}

interface EggStockOption {
  id: number;
  product_name: string;
  pieces: number;
  trays: number;
  cost_price: number;
  sell_price: number;
}

interface RowSaleDraft {
  qty: string;
  unit: string;
  rate: string;
  grade?: string;
}

const EGG_UNIT_OPTIONS: SelectOption[] = [
  { value: "Tray", label: "খাঁচা (৩০ পিস)" },
  { value: "Piece", label: "পিস" },
  { value: "Hali", label: "হালি (৪ পিস)" },
  { value: "Dozen", label: "ডজন (১২ পিস)" },
];

const FEED_UNIT_OPTIONS: SelectOption[] = [
  { value: "Bag", label: "বস্তা" },
  { value: "Kg", label: "কেজি" },
  { value: "Maund", label: "মণ (৪০ কেজি)" },
];

const PAYMENT_METHOD_OPTIONS: SelectOption[] = [
  { value: "Cash", label: "নগদ (Cash)" },
  { value: "Bank", label: "ব্যাংক জমা" },
  { value: "bKash", label: "বিকাশ" },
  { value: "Nagad", label: "নগদ MFS" },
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
  if (u === "maund" || u === "mon" || u === "মণ") return "মণ";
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
    clearCart,
    getSubTotal,
    getCustomerDeliveryCharge,
    getGrandTotal,
    getDueAmount,
  } = usePosStore();

  const [feedProducts, setFeedProducts] = useState<FeedProductRow[]>([]);
  const [cornProducts, setCornProducts] = useState<GeneralProductRow[]>([]);
  const [chickenStock, setChickenStock] = useState<ChickenStockRow[]>([]);
  const [unifiedEggStock, setUnifiedEggStock] = useState<UnifiedEggStock | null>(null);
  const [eggStockOptions, setEggStockOptions] = useState<EggStockOption[]>([]);
  const [selectedEggId, setSelectedEggId] = useState<string>("");
  const [otherProducts, setOtherProducts] = useState<GeneralProductRow[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  // Own Vehicles, Drivers & Loaders for Inline Dispatch & Egg Loading
  const [vehicles, setVehicles] = useState<
    Array<{
      id: number;
      vehicle_no: string;
      vehicle_name: string;
      default_driver_id: number | null;
      default_driver_name: string | null;
    }>
  >([]);
  const [vehicleStaff, setVehicleStaff] = useState<
    Array<{ id: number; name: string; mobile: string; staff_role: string }>
  >([]);
  const [dispatchExpanded, setDispatchExpanded] = useState(false);
  const [dispatchForm, setDispatchForm] = useState({
    vehicle_id: "",
    driver_id: "",
    driver_name: "",
    driver_mobile: "",
    loader_id: "",
    loader_names: "",
    destination: "",
    loading_cost: "0",
    driver_allowance: "0",
    fuel_cost: "0",
  });

  const [eggDraft, setEggDraft] = useState<RowSaleDraft>({
    qty: "1",
    unit: "Tray",
    rate: "0",
    grade: "",
  });
  const [eggPieceRateInput, setEggPieceRateInput] = useState("0");
  const [rowDrafts, setRowDrafts] = useState<Record<string, RowSaleDraft>>({});

  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);

  // Quick-add modal state for Vehicle / Driver / Loader directly from Cart Dispatch
  const [quickAddType, setQuickAddType] = useState<"VEHICLE" | "DRIVER" | "LOADER" | null>(null);
  const [savingQuickAdd, setSavingQuickAdd] = useState(false);
  const [quickVehicleForm, setQuickVehicleForm] = useState({
    vehicle_no: "",
    vehicle_name: "",
    vehicle_type: "PICKUP",
    capacity_info: "",
  });
  const [quickStaffForm, setQuickStaffForm] = useState({
    name: "",
    mobile: "",
    license_no: "",
    per_trip_rate: "0",
  });
  const [selectedCategory, setSelectedCategory] = useState<
    "ALL" | "FEED" | "EGGS" | "CHICKS" | "CORN" | "MEDICINE"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Mobile floating navbar view switch ("catalog" | "cart")
  const [mobileView, setMobileView] = useState<"catalog" | "cart">("catalog");

  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<any>(null);

  useEffect(() => {
    const tab = (searchParams.get("tab") || "").toUpperCase();
    if (
      tab === "FEED" ||
      tab === "EGGS" ||
      tab === "CHICKS" ||
      tab === "POULTRY" ||
      tab === "CORN" ||
      tab === "MEDICINE" ||
      tab === "ALL"
    ) {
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
        fetch("/api/customers?page=1&limit=300&status=ACTIVE", { cache: "no-store" }),
        fetch("/api/vehicles", { cache: "no-store" }),
      ]);

      const [prodsJson, flocksJson, eggsJson, custsJson, vehJson] = await Promise.all([
        prodsRes.json(),
        flocksRes.json(),
        eggsRes.json(),
        custsRes.json(),
        vehRes.json(),
      ]);

      // 1. Separate Feed (Poultry first — 90% Poultry / 10% Fish), Corn (Cash-Only), Chicks/Poultry, Medicine/Other
      // Strictly show ONLY real DB items with stock > 0!
      const extraChickProducts: ChickenStockRow[] = [];
      if (prodsJson.status === "success" && Array.isArray(prodsJson.data)) {
        const feeds: FeedProductRow[] = [];
        const corns: GeneralProductRow[] = [];
        const others: GeneralProductRow[] = [];

        for (const p of prodsJson.data) {
          const sf = String(p.surface_finish || "");
          if (sf === "EGG_UNIFIED" || sf.startsWith("EGG_GRADE:") || sf.startsWith("FLOCK:")) continue;
          const qtyVal = parseFloat(p.quantity || "0") || 0;
          if (qtyVal <= 0) continue;

          const name = String(p.product_name || "");
          const cat = String(p.category || p.categories?.category_name || "");
          const lower = `${name} ${cat}`.toLowerCase();
          const weightMatch = name.match(/(\d+(?:\.\d+)?)\s*(?:কেজি|kg)/i);
          const parsedBagKg = weightMatch ? Number(weightMatch[1]) : 50;

          if (lower.includes("ভুট্টা") || lower.includes("corn") || lower.includes("maize")) {
            corns.push({
              id: Number(p.id),
              product_name: name,
              quantity: qtyVal,
              cost_price: parseFloat(p.cost_price || "0") || 0,
              sell_price: parseFloat(p.sell_price || "0") || parseFloat(p.cost_price || "0") || 0,
              unit: formatUnitBangla(p.unit || p.units?.unit_name || "বস্তা"),
              category: cat || "ভুট্টা (Corn)",
              is_corn: true,
              bag_weight_kg: parsedBagKg,
            });
          } else if (p.feed_products || lower.includes("feed") || lower.includes("ফিড") || lower.includes("খাদ্য")) {
            const isFishFeed =
              p.feed_products?.target_type === "FISH" || lower.includes("fish") || lower.includes("মাছ");
            feeds.push({
              id: Number(p.id),
              product_name: name,
              quantity: qtyVal,
              cost_price: parseFloat(p.cost_price || "0") || 0,
              sell_price: parseFloat(p.sell_price || "0") || parseFloat(p.cost_price || "0") || 0,
              bag_weight_kg: Number(p.feed_products?.bag_weight_kg || (isFishFeed ? 25 : 50)),
              target_type: isFishFeed ? "FISH" : "POULTRY",
            });
          } else if (lower.includes("বাচ্চা") || lower.includes("chick") || lower.includes("মুরগি") || lower.includes("poultry")) {
            extraChickProducts.push({
              id: Number(p.id) + 1000000,
              flock_code: Array.isArray(p.product_code) ? p.product_code[0] : `PRD-${p.id}`,
              shed_name: cat || "বাচ্চা ও মুরগি",
              breed: name,
              flock_purpose: "CHICK_TRADING",
              current_birds: Math.floor(qtyVal),
              cost_price_per_bird: parseFloat(p.cost_price || "0") || 0,
              sell_price_per_bird: parseFloat(p.sell_price || "0") || parseFloat(p.cost_price || "0") || 0,
              linked_product: {
                id: Number(p.id),
                sell_price: parseFloat(p.sell_price || "0") || parseFloat(p.cost_price || "0") || 0,
                cost_price: parseFloat(p.cost_price || "0") || 0,
              },
            });
          } else {
            others.push({
              id: Number(p.id),
              product_name: name,
              quantity: qtyVal,
              cost_price: parseFloat(p.cost_price || "0") || 0,
              sell_price: parseFloat(p.sell_price || "0") || parseFloat(p.cost_price || "0") || 0,
              unit: formatUnitBangla(p.unit || p.units?.unit_name || "পিস"),
              category: cat || "ঔষধ ও অন্যান্য",
            });
          }
        }
        // Sort Poultry Feed FIRST (90% primary focus), Fish Feed after
        feeds.sort((a, b) => {
          if (a.target_type === b.target_type) return a.product_name.localeCompare(b.product_name);
          return a.target_type === "POULTRY" ? -1 : 1;
        });
        setFeedProducts(feeds);
        setCornProducts(corns);
        setOtherProducts(others);
      }

      // 2. Chicks Trading Flocks Only (Mirrored 1:1 from /chicken stock page — own egg-laying sheds excluded)
      if (flocksJson.status === "success" && Array.isArray(flocksJson.data)) {
        const tradableFlocks: ChickenStockRow[] = flocksJson.data
          .filter(
            (f: any) =>
              f.flock_purpose === "CHICK_TRADING" &&
              Number(f.current_birds ?? f.current_birds_count ?? 0) > 0
          )
          .map((f: any) => ({
            ...f,
            current_birds: Number(f.current_birds ?? f.current_birds_count ?? 0),
            sell_price_per_bird: Number(f.sell_price_per_bird || f.linked_product?.sell_price || f.cost_price_per_bird || 0),
            cost_price_per_bird: Number(f.cost_price_per_bird || f.linked_product?.cost_price || 0),
          }));
        const unlinkedExtras = extraChickProducts.filter(
          (ex) => !tradableFlocks.some((tf) => tf.linked_product?.id === ex.linked_product?.id)
        );
        setChickenStock([...tradableFlocks, ...unlinkedExtras]);
      } else {
        setChickenStock(extraChickProducts);
      }

      // 3. Real DB Egg Stock Products
      if (eggsJson.status === "success" && eggsJson.data) {
        const unified = eggsJson.data.unified_stock;
        const dbGrades: EggStockOption[] = Array.isArray(eggsJson.data.grade_products)
          ? eggsJson.data.grade_products
              .map((g: any) => ({
                id: Number(g.id),
                product_name: g.product_name || "ডিম",
                pieces: Math.max(0, Math.round(Number(g.pieces || 0))),
                trays: Math.floor(Math.max(0, Number(g.pieces || 0)) / 30),
                cost_price: Number(g.cost_price || 0),
                sell_price: Number(g.sell_price || g.cost_price || 0),
              }))
              .filter((g: EggStockOption) => g.pieces > 0)
          : [];

        const totalPieces = Number(unified?.total_pieces ?? eggsJson.data.summary?.current_egg_stock_pieces ?? 0);
        const fallbackUnified =
          dbGrades.length === 0 && totalPieces > 0
            ? [
                {
                  id: Number(unified?.product_id || 0),
                  product_name: unified?.product_name || "ডিম",
                  pieces: totalPieces,
                  trays: Math.floor(totalPieces / 30),
                  cost_price: Number(unified?.cost_price || 0),
                  sell_price: Number(unified?.sell_price || 0),
                },
              ]
            : [];

        const finalEggList = dbGrades.length > 0 ? dbGrades : fallbackUnified;
        setEggStockOptions(finalEggList);

        const defaultEgg = finalEggList[0] || null;
        if (defaultEgg) {
          setSelectedEggId(String(defaultEgg.id));
          setUnifiedEggStock({
            product_id: defaultEgg.id,
            product_name: defaultEgg.product_name,
            total_pieces: totalPieces,
            trays: Math.floor(totalPieces / 30),
            hali: Math.floor(totalPieces / 4),
            sell_price: defaultEgg.sell_price,
            cost_price: defaultEgg.cost_price,
          });
          setEggPieceRateInput(String(defaultEgg.sell_price));
          setEggDraft((prev) => ({
            ...prev,
            grade: defaultEgg.product_name,
            rate: String(Number((defaultEgg.sell_price * getEggUnitMultiplier(prev.unit)).toFixed(2))),
          }));
        } else {
          setSelectedEggId("");
          setUnifiedEggStock(null);
        }
      }

      // 4. Active Customers only for new Sales (Closed customers are managed on /customers & /customer-dues)
      if (custsJson.status === "success" && Array.isArray(custsJson.data)) {
        const formatted: Customer[] = custsJson.data
          .filter((c: any) => (c.customer_status || "ACTIVE") !== "CLOSED")
          .map((c: any) => ({
            id: Number(c.id),
            customer_id: c.customer_id || `CUST-${c.id}`,
            customer_name: c.customer_name || c.name || "Customer",
            mobile: c.mobile || "",
            address_details: c.address_details || c.address || "",
            previous_due_amount: parseFloat(c.due_amount || c.previous_due || c.previous_due_amount || 0),
            customer_status: c.customer_status || "ACTIVE",
            credit_limit: Number(c.credit_limit || BRAND.DEFAULT_DUE_LIMIT),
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
      setHasLoaded(true);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const drivers = useMemo(() => vehicleStaff.filter((s) => s.staff_role === "DRIVER"), [vehicleStaff]);
  const loaders = useMemo(
    () => vehicleStaff.filter((s) => s.staff_role === "LOADER" || s.staff_role === "HELPER"),
    [vehicleStaff]
  );

  const vehicleOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "-- গাড়ি নেই --" },
      ...vehicles.map((v) => ({
        value: String(v.id),
        label: v.vehicle_no,
        subLabel: v.vehicle_name,
      })),
    ],
    [vehicles]
  );

  const driverOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "-- ড্রাইভার নেই --" },
      ...drivers.map((d) => ({
        value: String(d.id),
        label: d.name,
        subLabel: d.mobile,
      })),
    ],
    [drivers]
  );

  const loaderOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "-- মূল লোডার নির্বাচন --" },
      ...loaders.map((l) => ({
        value: String(l.id),
        label: l.name,
        subLabel: l.mobile,
      })),
    ],
    [loaders]
  );

  const filteredFeeds = useMemo(() => {
    if (!searchQuery.trim()) return feedProducts;
    const q = searchQuery.toLowerCase();
    return feedProducts.filter((p) => p.product_name.toLowerCase().includes(q));
  }, [feedProducts, searchQuery]);

  const filteredCorns = useMemo(() => {
    if (!searchQuery.trim()) return cornProducts;
    const q = searchQuery.toLowerCase();
    return cornProducts.filter((p) => p.product_name.toLowerCase().includes(q));
  }, [cornProducts, searchQuery]);

  const filteredChicks = useMemo(() => {
    if (!searchQuery.trim()) return chickenStock;
    const q = searchQuery.toLowerCase();
    return chickenStock.filter(
      (f) =>
        f.shed_name.toLowerCase().includes(q) ||
        f.breed.toLowerCase().includes(q) ||
        f.flock_code.toLowerCase().includes(q)
    );
  }, [chickenStock, searchQuery]);

  const filteredOthers = useMemo(() => {
    if (!searchQuery.trim()) return otherProducts;
    const q = searchQuery.toLowerCase();
    return otherProducts.filter(
      (p) => p.product_name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    );
  }, [otherProducts, searchQuery]);

  // Detect Egg items & Cash-only (Chicks / Corn) items in cart
  const hasEggInCart = useMemo(() => cart.some((c) => c.stock_source?.source_type === "EGG"), [cart]);
  const hasCashOnlyItems = useMemo(
    () =>
      cart.some(
        (c) =>
          c.is_cash_only ||
          c.stock_source?.source_type === "CHICKEN" ||
          (c.category || "").includes("ভুট্টা") ||
          (c.category || "").toLowerCase().includes("corn") ||
          (c.category || "").includes("বাচ্চা")
      ),
    [cart]
  );

  // Row Draft Helpers
  const getFeedDraft = (row: FeedProductRow): RowSaleDraft => {
    const k = `FEED-${row.id}`;
    return rowDrafts[k] || { qty: "1", unit: "Bag", rate: String(row.sell_price || row.cost_price || 0) };
  };

  const updateFeedDraft = (row: FeedProductRow, patch: Partial<RowSaleDraft>) => {
    const k = `FEED-${row.id}`;
    const prev = getFeedDraft(row);
    let nextRate = patch.rate !== undefined ? patch.rate : prev.rate;
    if (patch.unit && patch.unit !== prev.unit && patch.rate === undefined) {
      const bagPrice = row.sell_price || row.cost_price || 0;
      const bagKg = row.bag_weight_kg || 50;
      nextRate =
        patch.unit === "Kg"
          ? String(Number((bagPrice / bagKg).toFixed(2)))
          : patch.unit === "Maund"
          ? String(Number(((bagPrice / bagKg) * 40).toFixed(2)))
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
        rate: String(row.sell_price_per_bird || row.cost_price_per_bird || 0),
      }
    );
  };

  const getCornDraft = (row: GeneralProductRow): RowSaleDraft => {
    const k = `CORN-${row.id}`;
    return rowDrafts[k] || { qty: "1", unit: "Bag", rate: String(row.sell_price || row.cost_price || 0) };
  };

  const updateCornDraft = (row: GeneralProductRow, patch: Partial<RowSaleDraft>) => {
    const k = `CORN-${row.id}`;
    const prev = getCornDraft(row);
    let nextRate = patch.rate !== undefined ? patch.rate : prev.rate;
    if (patch.unit && patch.unit !== prev.unit && patch.rate === undefined) {
      const bagPrice = row.sell_price || row.cost_price || 0;
      const bagKg = row.bag_weight_kg || 50;
      nextRate =
        patch.unit === "Kg"
          ? String(Number((bagPrice / bagKg).toFixed(2)))
          : patch.unit === "Maund"
          ? String(Number(((bagPrice / bagKg) * 40).toFixed(2)))
          : String(bagPrice);
    }
    setRowDrafts((d) => ({ ...d, [k]: { ...prev, ...patch, rate: nextRate } }));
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
    const bagKg = row.bag_weight_kg || 50;
    const reqBags =
      d.unit === "Maund"
        ? (qty * 40) / bagKg
        : d.unit === "Kg"
        ? qty / bagKg
        : qty;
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

  const selectedEggProduct = useMemo(() => {
    if (eggStockOptions.length === 0) return null;
    return eggStockOptions.find((e) => String(e.id) === String(selectedEggId)) || eggStockOptions[0];
  }, [eggStockOptions, selectedEggId]);

  const handleAddEggToCart = () => {
    if (!selectedEggProduct) return;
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
      .filter((c) => c.stock_source?.source_type === "EGG" && Number(c.product_id) === selectedEggProduct.id)
      .reduce((s, c) => s + Math.round(c.quantity * getEggUnitMultiplier(c.unit)), 0);
    if (reqPieces > Math.max(0, selectedEggProduct.pieces - inCartPieces)) {
      toast.error(
        `স্টকে পর্যাপ্ত ডিম নেই! "${selectedEggProduct.product_name}" অবশিষ্ট: ${Math.max(0, selectedEggProduct.pieces - inCartPieces)} পিস`,
        "স্টক সতর্কতা"
      );
      return;
    }

    const gradeName = selectedEggProduct.product_name;
    const displayLabel =
      eggDraft.unit === "Tray"
        ? `${gradeName} (${qty}×৩০=${reqPieces} পিস @ ৳${pieceRate})`
        : gradeName;

    addItem(
      {
        cart_key: `EGG-${selectedEggProduct.id}-${eggDraft.unit}-${pieceRate}`,
        product_id: selectedEggProduct.id,
        product_name: displayLabel,
        barcode: `EGG-${selectedEggProduct.id}`,
        cost_price: selectedEggProduct.cost_price || 0,
        selling_price: unitRate,
        base_price: pieceRate,
        base_unit: "Piece",
        stock: selectedEggProduct.pieces,
        unit: eggDraft.unit,
        category: "ডিম",
        line_discount: 0,
        stock_source: {
          source_type: "EGG",
          source_id: selectedEggProduct.id,
          egg_grade: displayLabel,
        },
      },
      qty
    );
    setDispatchExpanded(true);
    toast.success(`${gradeName} কার্টে যুক্ত হয়েছে — ড্রাইভার ও ডিম লোডার নির্বাচন করুন`);
  };

  const handleAddCornToCart = (row: GeneralProductRow) => {
    const d = getCornDraft(row);
    const qty = parseFloat(d.qty || "0");
    const rate = parseFloat(d.rate || "0");
    if (qty <= 0 || rate <= 0) {
      toast.error("সঠিক পরিমাণ ও বিক্রয় দর লিখুন", "সতর্কতা");
      return;
    }
    const bagKg = row.bag_weight_kg || 50;
    const reqBags =
      d.unit === "Maund"
        ? (qty * 40) / bagKg
        : d.unit === "Kg"
        ? qty / bagKg
        : qty;
    if (reqBags > row.quantity + 0.001) {
      toast.error(`স্টকে পর্যাপ্ত ভুট্টা নেই! বর্তমান: ${row.quantity} বস্তা`, "স্টক সতর্কতা");
      return;
    }
    addItem(
      {
        cart_key: `CORN-${row.id}-${d.unit}`,
        product_id: row.id,
        product_name: row.product_name,
        barcode: `CORN-${row.id}`,
        cost_price: row.cost_price,
        selling_price: rate,
        base_price: row.sell_price,
        base_unit: d.unit,
        stock: row.quantity,
        unit: d.unit,
        category: "ভুট্টা (Corn - নগদ)",
        line_discount: 0,
        is_cash_only: true,
        stock_source: {
          source_type: "CORN",
          source_id: row.id,
          bag_weight_kg: bagKg,
        },
      },
      qty
    );
    toast.success(`${row.product_name} কার্টে যুক্ত হয়েছে (ভুট্টা — নগদ বিক্রয়)`);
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
    const label =
      row.flock_purpose === "CHICK_TRADING" ? `বাচ্চা - ${row.breed}` : `${row.breed} (${row.shed_name})`;
    const isDirectProd = row.id >= 1000000 && row.linked_product?.id;
    addItem(
      {
        cart_key: isDirectProd ? `PROD-${row.linked_product!.id}` : `CHICKEN-${row.id}-${d.unit}`,
        product_id: row.linked_product?.id || 0,
        product_name: label,
        barcode: row.flock_code,
        cost_price: row.cost_price_per_bird || 0,
        selling_price: rate,
        base_price: rate,
        base_unit: d.unit,
        stock: row.current_birds,
        unit: d.unit,
        category: row.flock_purpose === "CHICK_TRADING" ? "১ দিনের বাচ্চা (নগদ)" : "মুরগি",
        line_discount: 0,
        is_cash_only: true,
        stock_source: isDirectProd
          ? { source_type: "PRODUCT", source_id: row.linked_product!.id }
          : { source_type: "CHICKEN", source_id: row.id },
      },
      qty
    );
    toast.success(`${label} (${qty} টি) কার্টে যুক্ত হয়েছে (ক্যাশ বিক্রয়)`);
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
        category: row.is_corn ? "ভুট্টা (Corn - নগদ)" : row.category,
        line_discount: 0,
        is_cash_only: Boolean(row.is_corn),
        stock_source: { source_type: "PRODUCT", source_id: row.id },
      },
      qty
    );
    toast.success(
      row.is_corn
        ? `${row.product_name} কার্টে যুক্ত হয়েছে (ভুট্টা — নগদ বিক্রয়)`
        : `${row.product_name} কার্টে যুক্ত হয়েছে`
    );
  };

  const handleQuickCreateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickVehicleForm.vehicle_no.trim() || !quickVehicleForm.vehicle_name.trim()) {
      toast.error("গাড়ির নম্বর এবং নাম আবশ্যক", "সতর্কতা");
      return;
    }
    try {
      setSavingQuickAdd(true);
      const res = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(quickVehicleForm),
      });
      const json = await res.json();
      if (res.ok && json.status === "success" && json.data?.id) {
        const newV = {
          id: Number(json.data.id),
          vehicle_no: quickVehicleForm.vehicle_no.trim(),
          vehicle_name: quickVehicleForm.vehicle_name.trim(),
          default_driver_id: null,
          default_driver_name: null,
        };
        setVehicles((prev) => [newV, ...prev]);
        setDispatchForm((p) => ({ ...p, vehicle_id: String(newV.id) }));
        setQuickVehicleForm({ vehicle_no: "", vehicle_name: "", vehicle_type: "PICKUP", capacity_info: "" });
        setQuickAddType(null);
        toast.success("নতুন গাড়ি সংরক্ষিত ও সিলেক্ট হয়েছে!", "সফল");
      } else {
        toast.error(json.message || "গাড়ি যোগ ব্যর্থ হয়েছে", "ত্রুটি");
      }
    } finally {
      setSavingQuickAdd(false);
    }
  };

  const handleQuickCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickAddType || quickAddType === "VEHICLE") return;
    if (!quickStaffForm.name.trim() || !quickStaffForm.mobile.trim()) {
      toast.error("নাম এবং মোবাইল নম্বর আবশ্যক", "সতর্কতা");
      return;
    }
    const role = quickAddType === "LOADER" ? "LOADER" : "DRIVER";
    try {
      setSavingQuickAdd(true);
      const res = await fetch("/api/vehicles/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: quickStaffForm.name.trim(),
          mobile: quickStaffForm.mobile.trim(),
          staff_role: role,
          license_no: quickStaffForm.license_no.trim(),
          per_trip_rate: Number(quickStaffForm.per_trip_rate || 0),
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success" && json.data?.id) {
        const newStaff = {
          id: Number(json.data.id),
          name: quickStaffForm.name.trim(),
          mobile: quickStaffForm.mobile.trim(),
          staff_role: role,
        };
        setVehicleStaff((prev) => [newStaff, ...prev]);
        if (role === "DRIVER") {
          setDispatchForm((p) => ({
            ...p,
            driver_id: String(newStaff.id),
            driver_name: newStaff.name,
            driver_mobile: newStaff.mobile,
          }));
        } else {
          setDispatchForm((p) => ({
            ...p,
            loader_id: String(newStaff.id),
            loader_names: newStaff.name,
          }));
        }
        setQuickStaffForm({ name: "", mobile: "", license_no: "", per_trip_rate: "0" });
        setQuickAddType(null);
        toast.success(`${role === "LOADER" ? "নতুন লোডার" : "নতুন ড্রাইভার"} সংরক্ষিত ও সিলেক্ট হয়েছে!`, "সফল");
      } else {
        toast.error(json.message || "সংরক্ষণ ব্যর্থ হয়েছে", "ত্রুটি");
      }
    } finally {
      setSavingQuickAdd(false);
    }
  };

  const customerOptions: SelectOption[] = useMemo(
    () =>
      customers.map((c) => {
        const limit = Number(c.credit_limit || BRAND.DEFAULT_DUE_LIMIT);
        const overLimit = c.previous_due_amount >= limit;
        return {
          value: c.id,
          label: c.customer_name,
          subLabel: `${c.mobile || ""}${c.address_details ? ` • ${c.address_details}` : ""}`,
          badge: overLimit
            ? `লিমিট ক্রস: ${formatBdCurrency(c.previous_due_amount)}`
            : c.previous_due_amount > 0
            ? `জের: ${formatBdCurrency(c.previous_due_amount)}`
            : undefined,
        };
      }),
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

      // If vehicle selected OR driver/loader filled with a fallback first vehicle
      const effectiveVehicleId =
        dispatchForm.vehicle_id ||
        ((dispatchForm.driver_id || dispatchForm.loader_names.trim()) && vehicles.length > 0
          ? String(vehicles[0].id)
          : "");

      if (effectiveVehicleId) {
        orderPayload.vehicle_dispatch = {
          vehicle_id: Number(effectiveVehicleId),
          driver_id: dispatchForm.driver_id ? Number(dispatchForm.driver_id) : null,
          driver_name: dispatchForm.driver_name,
          driver_mobile: dispatchForm.driver_mobile,
          loader_id: dispatchForm.loader_id ? Number(dispatchForm.loader_id) : null,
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
          driver_mobile: "",
          loader_id: "",
          loader_names: "",
          destination: "",
          loading_cost: "0",
          driver_allowance: "0",
          fuel_cost: "0",
        });
        setDispatchExpanded(false);
        setMobileView("catalog");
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

  if (loading && !hasLoaded) {
    return <PosFullSkeleton />;
  }

  const subtotal = getSubTotal();
  const netPayable = getGrandTotal();
  const prevDue = selectedCustomer?.previous_due_amount || 0;
  const totalWithPrev = prevDue + netPayable;
  const finalBalanceDue = Math.max(0, totalWithPrev - paidAmount);
  const customerLimit = Number(selectedCustomer?.credit_limit || BRAND.DEFAULT_DUE_LIMIT);
  const isOverDueLimit = Boolean(selectedCustomer && finalBalanceDue >= customerLimit);

  return (
    <div className="flex-1 min-h-0 h-full flex flex-col bg-[#faf7f2] dark:bg-[#090e1a] text-slate-800 dark:text-slate-100 select-none overflow-hidden">
      {/* 1. COMPACT TOP CUSTOMER BAR */}
      <section className="bg-white dark:bg-[#111827] border border-[#d6d0c4] dark:border-[#263449] rounded-2xl py-2 px-3 mb-2 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#1e3a5f] text-white border border-[#132642] flex items-center justify-center shrink-0 shadow-xs">
            <ShoppingCart className="w-4.5 h-4.5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-black text-[#1e3a5f] dark:text-white leading-tight m-0 truncate">
              বিক্রয় পোর্টাল — মেসার্স ইমাম হাসমী
            </h1>
            <p className="text-[10px] text-slate-500 m-0 truncate">
              ফিড (৯০% পোল্ট্রি / ১০% ফিশ), ডিম, ১ দিনের বাচ্চা, ভুট্টা, ঔষধ ও নিজস্ব গাড়ি ডেলিভারি
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <div className="flex-1 sm:flex-none sm:w-80 min-w-[200px]">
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
              searchThreshold={5}
              triggerClassName="h-[38px] text-xs font-bold"
            />
          </div>
          <button
            type="button"
            onClick={() => setIsCustomerModalOpen(true)}
            className="h-[38px] px-3 rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-amber-300" />
            <span>নতুন কাস্টমার</span>
          </button>
        </div>
      </section>

      {/* Due Limit Alert Banner (15 Lakh Limit!) */}
      {isOverDueLimit && (
        <div className="mb-2 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center justify-between gap-2 shrink-0">
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            সতর্কতা: &ldquo;{selectedCustomer?.customer_name}&rdquo; এর মোট বকেয়া ({formatBdCurrency(finalBalanceDue)}) লিমিট ({formatBdCurrency(customerLimit)}) অতিক্রম করেছে!
          </span>
          <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black shrink-0">
            ১৫ লক্ষ+ বকেয়া অ্যালার্ট
          </span>
        </div>
      )}

      {/* 2. MAIN TWO-COLUMN STRICT 100VH WORKSPACE */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2.5 min-h-0 overflow-hidden">
        {/* LEFT: CATALOG / STOCK TABLES (7 cols on Desktop; full height on Mobile when mobileView === "catalog") */}
        <div
          className={`lg:col-span-7 flex-col min-h-0 bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden ${
            mobileView === "catalog" ? "flex" : "hidden lg:flex"
          }`}
        >
          {/* Category Tabs + Search */}
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 shrink-0 bg-[#faf7f2]/70 dark:bg-slate-900/50">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 custom-scrollbar">
              {[
                { id: "ALL", label: "সব পণ্য" },
                { id: "FEED", label: `🌾 ফিড (${feedProducts.length})` },
                { id: "EGGS", label: `🥚 ডিম (${eggStockOptions.length})` },
                { id: "CHICKS", label: `🐥 বাচ্চা (${chickenStock.length})` },
                { id: "CORN", label: `🌽 ভুট্টা (${cornProducts.length})` },
                { id: "MEDICINE", label: `💊 ঔষধ (${otherProducts.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedCategory(t.id as any)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer transition-all shrink-0 ${
                    selectedCategory === t.id
                      ? "bg-[#1e3a5f] text-white shadow-xs"
                      : "bg-white dark:bg-slate-800 border border-[#d6d0c4] dark:border-[#263449] text-slate-700 dark:text-slate-300 hover:border-[#1e3a5f]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="relative sm:w-48 shrink-0">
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

          {/* Independently Scrollable Product Rows (extra bottom padding on mobile for floating Cart bar!) */}
          <div className="flex-1 overflow-y-auto p-2.5 pb-20 lg:pb-3 space-y-3 custom-scrollbar">
            {/* A. FEED SECTION (90% Poultry Feed FIRST + 10% Fish Feed) */}
            {(selectedCategory === "ALL" || selectedCategory === "FEED") && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-black text-[#1e3a5f] dark:text-amber-300 flex items-center gap-1.5">
                    <Boxes className="w-4 h-4 text-amber-600" />
                    ফিড স্টক (৯০% মুরগির ফিড ও ১০% মাছের ফিড)
                  </span>
                </div>
                {/* Mobile Compact Box View (< md) */}
                <div className="md:hidden space-y-2">
                  {filteredFeeds.map((f) => {
                    const d = getFeedDraft(f);
                    return (
                      <div
                        key={`m-feed-${f.id}`}
                        className="p-2.5 rounded-xl bg-[#faf7f2]/80 dark:bg-slate-900/70 border border-[#d6d0c4] dark:border-[#263449] space-y-2 shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-slate-900 dark:text-white leading-snug">
                              {f.product_name}
                            </div>
                            <span
                              className={`inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                f.target_type === "FISH"
                                  ? "bg-sky-100 text-[#1e3a5f]"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {f.target_type === "FISH" ? "মাছের ফিড" : "মুরগির ফিড"} • {f.bag_weight_kg} কেজি
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-slate-800 border border-sky-200 dark:border-slate-700 text-[11px] font-black text-[#1e3a5f] dark:text-sky-300 whitespace-nowrap shrink-0">
                            {f.quantity.toFixed(1)} বস্তা
                          </span>
                        </div>
                        <div className="grid grid-cols-12 gap-1.5 items-end">
                          <div className="col-span-3">
                            <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">পরিমাণ</label>
                            <input
                              type="number"
                              min="0.5"
                              step="any"
                              value={d.qty}
                              onChange={(e) => updateFeedDraft(f, { qty: e.target.value })}
                              className="w-full h-[34px] px-1.5 rounded-lg border border-[#d6d0c4] dark:border-[#263449] text-center text-xs font-bold bg-white dark:bg-slate-900"
                            />
                          </div>
                          <div className="col-span-4">
                            <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">একক</label>
                            <CustomSelect
                              options={FEED_UNIT_OPTIONS}
                              value={d.unit}
                              onChange={(val) => updateFeedDraft(f, { unit: String(val) })}
                              triggerClassName="h-[34px] px-2 text-xs font-bold"
                              matchTriggerWidth
                            />
                          </div>
                          <div className="col-span-3">
                            <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">দর (৳)</label>
                            <input
                              type="number"
                              min="1"
                              step="any"
                              value={d.rate}
                              onChange={(e) => updateFeedDraft(f, { rate: e.target.value })}
                              className="w-full h-[34px] px-1.5 rounded-lg border border-[#d6d0c4] dark:border-[#263449] text-right font-mono text-xs font-bold bg-white dark:bg-slate-900"
                            />
                          </div>
                          <div className="col-span-2">
                            <button
                              type="button"
                              onClick={() => handleAddFeedToCart(f)}
                              className="w-full h-[34px] rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-black text-sm flex items-center justify-center cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table View (>= md) */}
                <div className="hidden md:block border border-[#d6d0c4] dark:border-[#263449] rounded-xl overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="table-header-brand">
                        <th className="p-2 text-left">ফিডের নাম</th>
                        <th className="p-2 text-center">মজুত</th>
                        <th className="p-2 text-center w-20">পরিমাণ</th>
                        <th className="p-2 text-center w-28">একক</th>
                        <th className="p-2 text-center w-24">দর (৳)</th>
                        <th className="p-2 text-center w-14">যোগ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredFeeds.map((f) => {
                        const d = getFeedDraft(f);
                        return (
                          <tr key={f.id} className="hover:bg-sky-50/40 dark:hover:bg-slate-800/50">
                            <td className="p-2">
                              <div className="font-bold text-slate-900 dark:text-white">{f.product_name}</div>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  f.target_type === "FISH"
                                    ? "bg-sky-100 text-[#1e3a5f]"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {f.target_type === "FISH" ? "মাছের ফিড (১০%)" : "মুরগির ফিড (৯০%)"} • {f.bag_weight_kg} কেজি/বস্তা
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
                                className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] dark:border-[#263449] text-center font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5">
                              <CustomSelect
                                options={FEED_UNIT_OPTIONS}
                                value={d.unit}
                                onChange={(val) => updateFeedDraft(f, { unit: String(val) })}
                                triggerClassName="h-[34px] px-2 text-xs font-bold"
                                matchTriggerWidth
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="1"
                                step="any"
                                value={d.rate}
                                onChange={(e) => updateFeedDraft(f, { rate: e.target.value })}
                                className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] dark:border-[#263449] text-right font-mono font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleAddFeedToCart(f)}
                                className="h-[34px] px-3 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold cursor-pointer"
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

            {/* B. EGGS SECTION (Real DB Egg Stocks + Trays x 30 x per-piece rate) */}
            {(selectedCategory === "ALL" || selectedCategory === "EGGS") && selectedEggProduct && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-black text-[#1e3a5f] dark:text-amber-300 flex items-center gap-1.5">
                    <Egg className="w-4 h-4 text-amber-600" />
                    ডিম বিক্রয় ({selectedEggProduct.product_name}: {selectedEggProduct.pieces.toLocaleString()} পিস / {selectedEggProduct.trays.toLocaleString()} খাঁচা)
                  </span>
                </div>
                <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end text-xs">
                    <div>
                      <label className="block text-[10.5px] font-bold mb-1">ডিমের স্টক নির্বাচন</label>
                      <CustomSelect
                        options={eggStockOptions.map((eg) => ({
                          value: String(eg.id),
                          label: eg.product_name,
                          subLabel: `${eg.pieces.toLocaleString()} পিস (${eg.trays} খাঁচা)`,
                        }))}
                        value={String(selectedEggProduct.id)}
                        onChange={(val) => {
                          const nextId = String(val);
                          setSelectedEggId(nextId);
                          const matched = eggStockOptions.find((e) => String(e.id) === nextId);
                          if (matched) {
                            setEggPieceRateInput(String(matched.sell_price));
                            setEggDraft((p) => ({
                              ...p,
                              grade: matched.product_name,
                              rate: String(Number((matched.sell_price * getEggUnitMultiplier(p.unit)).toFixed(2))),
                            }));
                          }
                        }}
                        triggerClassName="h-[36px] text-xs font-bold"
                        searchThreshold={5}
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold mb-1">একক</label>
                      <CustomSelect
                        options={EGG_UNIT_OPTIONS}
                        value={eggDraft.unit}
                        onChange={(val) => setEggDraft((p) => ({ ...p, unit: String(val) }))}
                        triggerClassName="h-[36px] text-xs font-bold"
                        matchTriggerWidth
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-bold mb-1">পরিমাণ ({getUnitBanglaLabel(eggDraft.unit)})</label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={eggDraft.qty}
                        onChange={(e) => setEggDraft((p) => ({ ...p, qty: e.target.value }))}
                        className="w-full h-[36px] px-2 rounded-xl border border-[#d6d0c4] bg-white dark:bg-slate-900 text-center font-bold"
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
                        className="w-full h-[36px] px-2 rounded-xl border border-[#d6d0c4] bg-white dark:bg-slate-900 text-right font-mono font-bold"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <button
                        type="button"
                        onClick={handleAddEggToCart}
                        className="w-full h-[36px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                      >
                        + কার্টে যোগ
                      </button>
                    </div>
                  </div>
                  <div className="text-[11px] font-bold text-amber-900 dark:text-amber-300 flex justify-between flex-wrap gap-1">
                    <span>
                      হিসাব: {eggDraft.qty || 0} {getUnitBanglaLabel(eggDraft.unit)} ={" "}
                      {Math.round(
                        (parseFloat(eggDraft.qty || "0") || 0) * getEggUnitMultiplier(eggDraft.unit)
                      ).toLocaleString()}{" "}
                      পিস × ৳{eggPieceRateInput}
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

            {/* C. DAY-OLD CHICKS & POULTRY SECTION (Cash Only — No Exchange!) */}
            {(selectedCategory === "ALL" || selectedCategory === "CHICKS") && filteredChicks.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                  <span className="text-xs font-black text-[#1e3a5f] dark:text-amber-300 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-[#1e3a5f]" />
                    ১ দিনের বাচ্চা ও মুরগির স্টক
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold">
                    বাচ্চা ক্যাশ বিক্রয় — এক্সচেঞ্জ প্রযোজ্য নয়
                  </span>
                </div>
                {/* Mobile Compact Box View (< md) */}
                <div className="md:hidden space-y-2">
                  {filteredChicks.map((c) => {
                    const d = getChickDraft(c);
                    return (
                      <div
                        key={`m-chk-${c.id}`}
                        className="p-2.5 rounded-xl bg-[#faf7f2]/80 dark:bg-slate-900/70 border border-[#d6d0c4] dark:border-[#263449] space-y-2 shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-slate-900 dark:text-white leading-snug">{c.breed}</div>
                            <div className="text-[10px] text-slate-500">
                              {c.flock_purpose === "CHICK_TRADING"
                                ? "🐥 ১ দিনের বাচ্চা (ক্যাশ)"
                                : `🏠 ${c.shed_name} (নিজস্ব লেয়ার)`}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-slate-800 border border-sky-200 dark:border-slate-700 text-[11px] font-black text-[#1e3a5f] dark:text-sky-300 whitespace-nowrap shrink-0">
                            {c.current_birds.toLocaleString()} টি
                          </span>
                        </div>
                        <div className="grid grid-cols-12 gap-1.5 items-end">
                          <div className="col-span-4">
                            <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">সংখ্যা</label>
                            <input
                              type="number"
                              min="1"
                              value={d.qty}
                              onChange={(e) => updateChickDraft(c, { qty: e.target.value })}
                              className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] text-center text-xs font-bold bg-white dark:bg-slate-900"
                            />
                          </div>
                          <div className="col-span-5">
                            <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">দর (৳/পিস)</label>
                            <input
                              type="number"
                              min="1"
                              step="any"
                              value={d.rate}
                              onChange={(e) => updateChickDraft(c, { rate: e.target.value })}
                              className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] text-right font-mono text-xs font-bold bg-white dark:bg-slate-900"
                            />
                          </div>
                          <div className="col-span-3">
                            <button
                              type="button"
                              onClick={() => handleAddChickToCart(c)}
                              className="w-full h-[34px] rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-black text-xs flex items-center justify-center cursor-pointer"
                            >
                              + যোগ
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table View (>= md) */}
                <div className="hidden md:block border border-[#d6d0c4] dark:border-[#263449] rounded-xl overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="table-header-brand">
                        <th className="p-2 text-left">জাত ও শেড / স্টক</th>
                        <th className="p-2 text-center">মজুত</th>
                        <th className="p-2 text-center w-20">সংখ্যা</th>
                        <th className="p-2 text-center w-24">দর (৳/পিস)</th>
                        <th className="p-2 text-center w-14">যোগ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredChicks.map((c) => {
                        const d = getChickDraft(c);
                        return (
                          <tr key={c.id} className="hover:bg-sky-50/40 dark:hover:bg-slate-800/50">
                            <td className="p-2">
                              <div className="font-bold text-slate-900 dark:text-white">{c.breed}</div>
                              <div className="text-[10px] text-slate-500">
                                {c.flock_purpose === "CHICK_TRADING"
                                  ? "🐥 ১ দিনের বাচ্চা (ক্যাশ বিক্রয়)"
                                  : `🏠 ${c.shed_name} (নিজস্ব লেয়ার)`}
                              </div>
                            </td>
                            <td className="p-2 text-center font-bold">{c.current_birds.toLocaleString()} টি</td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="1"
                                value={d.qty}
                                onChange={(e) => updateChickDraft(c, { qty: e.target.value })}
                                className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] text-center font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="1"
                                step="any"
                                value={d.rate}
                                onChange={(e) => updateChickDraft(c, { rate: e.target.value })}
                                className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] text-right font-mono font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleAddChickToCart(c)}
                                className="h-[34px] px-3 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold cursor-pointer"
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

            {/* D. CORN (ভুট্টা) SECTION — Dedicated Sector, Cash Only, No Exchange! */}
            {(selectedCategory === "ALL" || selectedCategory === "CORN") && filteredCorns.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                  <span className="text-xs font-black text-[#1e3a5f] dark:text-amber-300 flex items-center gap-1.5">
                    <Wheat className="w-4 h-4 text-amber-600" />
                    ভুট্টা স্টক (Corn)
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold">
                    ভুট্টা ক্যাশ বিক্রয় — এক্সচেঞ্জ প্রযোজ্য নয়
                  </span>
                </div>
                {/* Mobile Compact Box View (< md) */}
                <div className="md:hidden space-y-2">
                  {filteredCorns.map((p) => {
                    const d = getCornDraft(p);
                    return (
                      <div
                        key={`m-corn-${p.id}`}
                        className="p-2.5 rounded-xl bg-amber-50/40 dark:bg-slate-900/70 border border-amber-300/70 dark:border-[#263449] space-y-2 shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-slate-900 dark:text-white leading-snug">{p.product_name}</div>
                            <div className="text-[10px] text-amber-700 font-semibold">🌽 ভুট্টা • ক্যাশ বিক্রয়</div>
                          </div>
                          <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 text-[11px] font-black whitespace-nowrap shrink-0">
                            {p.quantity} {p.unit}
                          </span>
                        </div>
                        <div className="grid grid-cols-12 gap-1.5 items-end">
                          <div className="col-span-3">
                            <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">পরিমাণ</label>
                            <input
                              type="number"
                              min="0.1"
                              step="any"
                              value={d.qty}
                              onChange={(e) => updateCornDraft(p, { qty: e.target.value })}
                              className="w-full h-[34px] px-1.5 rounded-lg border border-[#d6d0c4] text-center text-xs font-bold bg-white dark:bg-slate-900"
                            />
                          </div>
                          <div className="col-span-4">
                            <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">একক</label>
                            <CustomSelect
                              options={FEED_UNIT_OPTIONS}
                              value={d.unit}
                              onChange={(val) => updateCornDraft(p, { unit: String(val) })}
                              triggerClassName="h-[34px] px-2 text-xs font-bold"
                              matchTriggerWidth
                            />
                          </div>
                          <div className="col-span-3">
                            <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">দর (৳)</label>
                            <input
                              type="number"
                              min="1"
                              step="any"
                              value={d.rate}
                              onChange={(e) => updateCornDraft(p, { rate: e.target.value })}
                              className="w-full h-[34px] px-1.5 rounded-lg border border-[#d6d0c4] text-right font-mono text-xs font-bold bg-white dark:bg-slate-900"
                            />
                          </div>
                          <div className="col-span-2">
                            <button
                              type="button"
                              onClick={() => handleAddCornToCart(p)}
                              className="w-full h-[34px] rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-black text-xs flex items-center justify-center cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table View (>= md) */}
                <div className="hidden md:block border border-[#d6d0c4] dark:border-[#263449] rounded-xl overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="table-header-brand">
                        <th className="p-2 text-left">ভুট্টার বিবরণ</th>
                        <th className="p-2 text-center">মজুত</th>
                        <th className="p-2 text-center w-20">পরিমাণ</th>
                        <th className="p-2 text-center w-28">একক</th>
                        <th className="p-2 text-center w-24">দর (৳)</th>
                        <th className="p-2 text-center w-14">যোগ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredCorns.map((p) => {
                        const d = getCornDraft(p);
                        return (
                          <tr key={p.id} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/50">
                            <td className="p-2">
                              <div className="font-bold text-slate-900 dark:text-white">{p.product_name}</div>
                              <div className="text-[10px] text-amber-700 font-semibold">🌽 ভুট্টা • ক্যাশ বিক্রয়</div>
                            </td>
                            <td className="p-2 text-center font-bold">
                              {p.quantity} {p.unit}
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="0.1"
                                step="any"
                                value={d.qty}
                                onChange={(e) => updateCornDraft(p, { qty: e.target.value })}
                                className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] text-center font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5">
                              <CustomSelect
                                options={FEED_UNIT_OPTIONS}
                                value={d.unit}
                                onChange={(val) => updateCornDraft(p, { unit: String(val) })}
                                triggerClassName="h-[34px] px-2 text-xs font-bold"
                                matchTriggerWidth
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="1"
                                step="any"
                                value={d.rate}
                                onChange={(e) => updateCornDraft(p, { rate: e.target.value })}
                                className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] text-right font-mono font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleAddCornToCart(p)}
                                className="h-[34px] px-3 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold cursor-pointer"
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

            {/* E. MEDICINE & OTHER PRODUCTS */}
            {(selectedCategory === "ALL" || selectedCategory === "MEDICINE") && filteredOthers.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-black text-[#1e3a5f] dark:text-amber-300 flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-rose-600" />
                    ঔষধ, ট্রে ও অন্যান্য পণ্য
                  </span>
                </div>
                {/* Mobile Compact Box View (< md) */}
                <div className="md:hidden space-y-2">
                  {filteredOthers.map((p) => {
                    const d = getOtherDraft(p);
                    return (
                      <div
                        key={`m-oth-${p.id}`}
                        className="p-2.5 rounded-xl bg-[#faf7f2]/80 dark:bg-slate-900/70 border border-[#d6d0c4] dark:border-[#263449] space-y-2 shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-slate-900 dark:text-white leading-snug">{p.product_name}</div>
                            <div className="text-[10px] text-slate-500">{p.category}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-slate-800 border border-sky-200 dark:border-slate-700 text-[11px] font-black text-[#1e3a5f] dark:text-sky-300 whitespace-nowrap shrink-0">
                            {p.quantity} {p.unit}
                          </span>
                        </div>
                        <div className="grid grid-cols-12 gap-1.5 items-end">
                          <div className="col-span-4">
                            <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">পরিমাণ</label>
                            <input
                              type="number"
                              min="1"
                              value={d.qty}
                              onChange={(e) => updateOtherDraft(p, { qty: e.target.value })}
                              className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] text-center text-xs font-bold bg-white dark:bg-slate-900"
                            />
                          </div>
                          <div className="col-span-5">
                            <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">দর (৳)</label>
                            <input
                              type="number"
                              min="1"
                              step="any"
                              value={d.rate}
                              onChange={(e) => updateOtherDraft(p, { rate: e.target.value })}
                              className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] text-right font-mono text-xs font-bold bg-white dark:bg-slate-900"
                            />
                          </div>
                          <div className="col-span-3">
                            <button
                              type="button"
                              onClick={() => handleAddOtherToCart(p)}
                              className="w-full h-[34px] rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-black text-xs flex items-center justify-center cursor-pointer"
                            >
                              + যোগ
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table View (>= md) */}
                <div className="hidden md:block border border-[#d6d0c4] dark:border-[#263449] rounded-xl overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="table-header-brand">
                        <th className="p-2 text-left">পণ্যের নাম</th>
                        <th className="p-2 text-center">মজুত</th>
                        <th className="p-2 text-center w-20">পরিমাণ</th>
                        <th className="p-2 text-center w-24">দর (৳)</th>
                        <th className="p-2 text-center w-14">যোগ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredOthers.map((p) => {
                        const d = getOtherDraft(p);
                        return (
                          <tr key={p.id} className="hover:bg-sky-50/40 dark:hover:bg-slate-800/50">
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
                                className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] text-center font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min="1"
                                step="any"
                                value={d.rate}
                                onChange={(e) => updateOtherDraft(p, { rate: e.target.value })}
                                className="w-full h-[34px] px-2 rounded-lg border border-[#d6d0c4] text-right font-mono font-bold bg-white dark:bg-slate-900"
                              />
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleAddOtherToCart(p)}
                                className="h-[34px] px-3 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold cursor-pointer"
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

        {/* RIGHT: CART + VEHICLE/EGG LOADING DISPATCH + PINNED CHECKOUT (5 cols on Desktop; full view on Mobile when mobileView === "cart") */}
        <div
          className={`lg:col-span-5 flex-col min-h-0 bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden ${
            mobileView === "cart" ? "flex" : "hidden lg:flex"
          }`}
        >
          {/* Sticky Cart Header (with Mobile Back-to-Portal button!) */}
          <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileView("catalog")}
                className="lg:hidden px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>পোর্টালে ফিরুন</span>
              </button>
              <ShoppingCart className="w-4 h-4 text-amber-300 hidden lg:block" />
              <span className="text-xs font-black truncate">বিক্রয় কার্ট ({cart.length} আইটেম)</span>
            </div>
            <button
              type="button"
              onClick={() => clearCart()}
              className="text-[11px] font-bold text-amber-200 hover:text-white flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>রিসেট</span>
            </button>
          </div>

          {/* Independently Scrollable Cart Items + Vehicle/Driver/Loader Section */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-2 custom-scrollbar">
            {hasCashOnlyItems && (
              <div className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-[11px] font-bold text-amber-900 dark:text-amber-300 flex items-center justify-between gap-2">
                <span>বাচ্চা / ভুট্টা নগদ (Cash) বিক্রয় — এক্সচেঞ্জ প্রযোজ্য নয়</span>
                <button
                  type="button"
                  onClick={() => setPaidAmount(netPayable)}
                  className="px-2 py-0.5 rounded bg-amber-500 text-[#0f1f38] text-[10px] font-black cursor-pointer shrink-0"
                >
                  ফুল ক্যাশ করুন
                </button>
              </div>
            )}

            {cart.length === 0 ? (
              <div className="h-36 flex flex-col items-center justify-center text-slate-400 text-xs py-6">
                <ShoppingCart className="w-8 h-8 opacity-30 mb-2" />
                <p className="font-bold">কার্ট খালি আছে</p>
                <p className="text-[11px]">পণ্য তালিকা থেকে ফিড, ডিম, বাচ্চা, ভুট্টা বা ঔষধ যোগ করুন</p>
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
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white leading-tight">{item.product_name}</div>
                        {item.is_cash_only && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9.5px] font-bold">
                            নগদ বিক্রয় (এক্সচেঞ্জ নেই)
                          </span>
                        )}
                      </div>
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

            {/* Inline Own Vehicle, Driver & Loader Dispatch — ONLY visible AFTER adding product to cart, at the bottom of cart list */}
            {cart.length > 0 && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 overflow-hidden mt-2">
                <button
                  type="button"
                  onClick={() => setDispatchExpanded((o) => !o)}
                  className="w-full px-3 py-2 flex items-center justify-between text-xs font-black text-[#1e3a5f] dark:text-amber-300 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-amber-600" />
                    <span>
                      {hasEggInCart
                        ? "🥚 ডিম লোডিং, ড্রাইভার ও গাড়ি নির্ধারণ"
                        : "নিজস্ব গাড়ি, ড্রাইভার ও লোডার নির্ধারণ"}
                      {(dispatchForm.vehicle_id || dispatchForm.driver_id || dispatchForm.loader_id) && " (যুক্ত ✓)"}
                    </span>
                  </span>
                  {dispatchExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {dispatchExpanded && (
                  <div className="px-3 pb-3 pt-1.5 space-y-2 text-[11px] border-t border-amber-200 dark:border-amber-800/40">
                    {hasEggInCart && (
                      <div className="px-2.5 py-1 rounded-lg bg-[#1e3a5f] text-white text-[10.5px] font-bold">
                        ডিম লোড করার ড্রাইভার ও কে ডিম লোড করলো নিচে সিলেক্ট করুন — ইনভয়েস ও লোডার/ড্রাইভার হিসাবে স্বয়ংক্রিয়ভাবে যুক্ত হবে।
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block font-bold mb-0.5">কোন গাড়ি</label>
                        <div className="flex items-center gap-1">
                          <div className="flex-1 min-w-0">
                            <CustomSelect
                              options={vehicleOptions}
                              value={dispatchForm.vehicle_id}
                              onChange={(val) => {
                                const vId = String(val);
                                const v = vehicles.find((x) => String(x.id) === vId);
                                const drv = v?.default_driver_id
                                  ? drivers.find((d) => d.id === v.default_driver_id)
                                  : undefined;
                                setDispatchForm((p) => ({
                                  ...p,
                                  vehicle_id: vId,
                                  driver_id: v?.default_driver_id ? String(v.default_driver_id) : p.driver_id,
                                  driver_name: v?.default_driver_name || drv?.name || p.driver_name,
                                  driver_mobile: drv?.mobile || p.driver_mobile,
                                }));
                              }}
                              placeholder="-- গাড়ি নির্বাচন --"
                              triggerClassName="h-[34px] text-xs font-bold"
                              searchThreshold={5}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setQuickAddType("VEHICLE")}
                            title="নতুন গাড়ি যোগ করুন"
                            className="w-[34px] h-[34px] rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white flex items-center justify-center shrink-0 cursor-pointer shadow-xs"
                          >
                            <Plus className="w-4 h-4 text-white" />
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block font-bold mb-0.5">কোন ড্রাইভার</label>
                        <div className="flex items-center gap-1">
                          <div className="flex-1 min-w-0">
                            <CustomSelect
                              options={driverOptions}
                              value={dispatchForm.driver_id}
                              onChange={(val) => {
                                const dId = String(val);
                                const d = drivers.find((x) => String(x.id) === dId);
                                setDispatchForm((p) => ({
                                  ...p,
                                  driver_id: dId,
                                  driver_name: d?.name || "",
                                  driver_mobile: d?.mobile || "",
                                }));
                              }}
                              placeholder="-- ড্রাইভার নির্বাচন --"
                              triggerClassName="h-[34px] text-xs font-bold"
                              searchThreshold={5}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setQuickAddType("DRIVER")}
                            title="নতুন ড্রাইভার যোগ করুন"
                            className="w-[34px] h-[34px] rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white flex items-center justify-center shrink-0 cursor-pointer shadow-xs"
                          >
                            <Plus className="w-4 h-4 text-white" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold mb-0.5">
                        {hasEggInCart ? "ডিম কে লোড করেছে (লোডার)" : "কে মাল গাড়িতে লোড করছে (লোডার)"}
                      </label>
                      <div className="flex items-center gap-1">
                        <div className="flex-1 min-w-0">
                          <CustomSelect
                            options={loaderOptions}
                            value={dispatchForm.loader_id}
                            onChange={(val) => {
                              const lId = String(val);
                              const ldr = loaders.find((x) => String(x.id) === lId);
                              setDispatchForm((p) => ({
                                ...p,
                                loader_id: lId,
                                loader_names: ldr ? ldr.name : "",
                              }));
                            }}
                            placeholder="-- লোডার নির্বাচন করুন --"
                            triggerClassName="h-[34px] text-xs font-bold"
                            searchThreshold={5}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setQuickAddType("LOADER")}
                          title="নতুন লোডার যোগ করুন"
                          className="w-[34px] h-[34px] rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white flex items-center justify-center shrink-0 cursor-pointer shadow-xs"
                        >
                          <Plus className="w-4 h-4 text-white" />
                        </button>
                      </div>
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
                            title="লোডিং খরচ (লোডার বিল)"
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
            )}
          </div>

          {/* PINNED BOTTOM CHECKOUT CONTROLS (Always visible, strict 100vh rule) */}
          <div className="p-2.5 border-t-2 border-[#1e3a5f]/20 bg-[#faf7f2] dark:bg-slate-900/90 space-y-2 shrink-0 text-xs">
            {/* Delivery Charge + Payer Toggle (Customer vs Office — Royal Navy Blue & Amber, zero green!) */}
            <div className="grid grid-cols-12 gap-1.5 items-center">
              <div className="col-span-5">
                <label className="block text-[10px] font-bold text-slate-500">গাড়ি ভাড়া / ডেলিভারি (৳)</label>
                <input
                  type="number"
                  min="0"
                  value={deliveryCharge || ""}
                  onChange={(e) => setDeliveryCharge(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="w-full h-[34px] px-2 rounded-xl border border-[#d6d0c4] bg-white dark:bg-slate-800 font-mono font-bold"
                />
              </div>
              <div className="col-span-7">
                <label className="block text-[10px] font-bold text-slate-500">ডেলিভারি চার্জ কে দিবে?</label>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setDeliveryChargePayer("CUSTOMER")}
                    className={`h-[34px] rounded-xl text-[10.5px] font-bold cursor-pointer transition-all ${
                      deliveryChargePayer === "CUSTOMER"
                        ? "bg-[#1e3a5f] text-white shadow-xs"
                        : "bg-white dark:bg-slate-800 border border-[#d6d0c4] text-slate-600"
                    }`}
                  >
                    কাস্টমার দিবে
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryChargePayer("OFFICE")}
                    className={`h-[34px] rounded-xl text-[10.5px] font-bold cursor-pointer transition-all ${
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

            {/* Discount + Payment Method (CustomSelect!) + Paid Amount */}
            <div className="grid grid-cols-3 gap-1.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-500">ছাড় (৳)</label>
                <input
                  type="number"
                  min="0"
                  value={discount || ""}
                  onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="w-full h-[34px] px-2 rounded-xl border border-[#d6d0c4] bg-white dark:bg-slate-800 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500">পরিশোধ মাধ্যম</label>
                <CustomSelect
                  options={PAYMENT_METHOD_OPTIONS}
                  value={paymentMethod}
                  onChange={(val) => setPaymentMethod(String(val))}
                  triggerClassName="h-[34px] text-xs font-bold"
                  placement="top"
                  matchTriggerWidth
                />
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
                  className="w-full h-[34px] px-2 rounded-xl border-2 border-[#1e3a5f] bg-white dark:bg-slate-800 font-mono font-black text-[#1e3a5f] dark:text-sky-300"
                />
              </div>
            </div>

            {/* Summary Totals Box */}
            <div className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-[#d6d0c4] dark:border-[#263449] space-y-0.5 text-[11px]">
              <div className="flex justify-between">
                <span>
                  বর্তমান বিল: <strong>{formatBdCurrency(subtotal)}</strong>
                </span>
                <span>
                  পূর্বের জের: <strong>{formatBdCurrency(prevDue)}</strong>
                </span>
              </div>
              {deliveryCharge > 0 && (
                <div className="flex justify-between text-[10.5px]">
                  <span>ডেলিভারি চার্জ:</span>
                  {deliveryChargePayer === "OFFICE" ? (
                    <span className="font-bold text-amber-700">
                      ৳০ (অফিস হতে কর্তন: {formatBdCurrency(deliveryCharge)})
                    </span>
                  ) : (
                    <span className="font-bold text-[#1e3a5f] dark:text-sky-300">
                      +{formatBdCurrency(deliveryCharge)} (কাস্টমার)
                    </span>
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
                {submittingOrder ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 text-amber-300" />
                )}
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

      {/* 3. MOBILE FLOATING BOTTOM NAVBAR FOR বিক্রয় কার্ট (Strictly mobile < lg!) */}
      {mobileView === "catalog" && (
        <div className="lg:hidden fixed bottom-3 left-3 right-3 z-40">
          <button
            type="button"
            onClick={() => setMobileView("cart")}
            className="w-full h-[54px] px-4 rounded-2xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] text-white shadow-2xl border border-amber-400/40 flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-transform"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                <ShoppingCart className="w-4 h-4 text-amber-300" />
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-amber-400 text-[#0f1f38] text-[10px] font-black flex items-center justify-center">
                  {cart.length}
                </span>
              </div>
              <div className="text-left min-w-0">
                <div className="text-xs font-black leading-tight truncate">
                  বিক্রয় কার্ট ({cart.length} আইটেম)
                </div>
                <div className="text-[11px] font-mono font-bold text-amber-300 leading-tight mt-0.5">
                  বিল: {formatBdCurrency(subtotal)}
                </div>
              </div>
            </div>
            <span className="px-3.5 py-2 rounded-xl bg-amber-400 text-[#0f1f38] text-xs font-black shrink-0 shadow-xs">
              কার্ট দেখুন →
            </span>
          </button>
        </div>
      )}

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

      {/* Quick-Add Modal: New Vehicle */}
      {quickAddType === "VEHICLE" && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-md shadow-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between text-white">
              <h3 className="text-sm font-black m-0 text-white">নতুন নিজস্ব গাড়ি যোগ করুন</h3>
              <button
                type="button"
                onClick={() => setQuickAddType(null)}
                className="w-7 h-7 rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>
            <form onSubmit={handleQuickCreateVehicle} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">গাড়ির নম্বর *</label>
                <input
                  type="text"
                  required
                  value={quickVehicleForm.vehicle_no}
                  onChange={(e) => setQuickVehicleForm((p) => ({ ...p, vehicle_no: e.target.value }))}
                  placeholder="যেমন: পাবনা-ন-১১-২৩৪৫"
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">গাড়ির নাম / মডেল *</label>
                <input
                  type="text"
                  required
                  value={quickVehicleForm.vehicle_name}
                  onChange={(e) => setQuickVehicleForm((p) => ({ ...p, vehicle_name: e.target.value }))}
                  placeholder="যেমন: টাটা এসি পিকআপ / মাহিন্দ্রা"
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">ধরন</label>
                  <CustomSelect
                    value={quickVehicleForm.vehicle_type}
                    onChange={(v) => setQuickVehicleForm((p) => ({ ...p, vehicle_type: String(v) }))}
                    options={[
                      { value: "PICKUP", label: "পিকআপ (Pickup)" },
                      { value: "TRUCK", label: "ট্রাক (Truck)" },
                      { value: "VAN", label: "ভ্যান / নসিমন" },
                      { value: "MINI_TRUCK", label: "মিনি ট্রাক" },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">ধারণক্ষমতা (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    value={quickVehicleForm.capacity_info}
                    onChange={(e) => setQuickVehicleForm((p) => ({ ...p, capacity_info: e.target.value }))}
                    placeholder="যেমন: ৪০ বস্তা / ১.৫ টন"
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickAddType(null)}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] text-white font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingQuickAdd}
                  className="h-[38px] px-5 rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {savingQuickAdd && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>সংরক্ষণ ও সিলেক্ট</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick-Add Modal: New Driver or Loader */}
      {(quickAddType === "DRIVER" || quickAddType === "LOADER") && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-md shadow-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between text-white">
              <h3 className="text-sm font-black m-0 text-white">
                {quickAddType === "LOADER" ? "নতুন লোডার / লেবার যোগ করুন" : "নতুন ড্রাইভার যোগ করুন"}
              </h3>
              <button
                type="button"
                onClick={() => setQuickAddType(null)}
                className="w-7 h-7 rounded-full bg-[#dc2626] hover:bg-red-700 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>
            <form onSubmit={handleQuickCreateStaff} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">
                  {quickAddType === "LOADER" ? "লোডারের নাম *" : "ড্রাইভারের নাম *"}
                </label>
                <input
                  type="text"
                  required
                  value={quickStaffForm.name}
                  onChange={(e) => setQuickStaffForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder={quickAddType === "LOADER" ? "যেমন: মোঃ ইমরান" : "যেমন: মোঃ রফিক ড্রাইভার"}
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">মোবাইল নম্বর *</label>
                <input
                  type="text"
                  required
                  value={quickStaffForm.mobile}
                  onChange={(e) => setQuickStaffForm((p) => ({ ...p, mobile: e.target.value }))}
                  placeholder="017XXXXXXXX"
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {quickAddType === "DRIVER" && (
                  <div>
                    <label className="block font-bold mb-1">লাইসেন্স নং (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      value={quickStaffForm.license_no}
                      onChange={(e) => setQuickStaffForm((p) => ({ ...p, license_no: e.target.value }))}
                      placeholder="ড্রাইভিং লাইসেন্স"
                      className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900"
                    />
                  </div>
                )}
                <div className={quickAddType === "LOADER" ? "col-span-2" : ""}>
                  <label className="block font-bold mb-1">প্রতি ট্রিপ রেট (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={quickStaffForm.per_trip_rate}
                    onChange={(e) => setQuickStaffForm((p) => ({ ...p, per_trip_rate: e.target.value }))}
                    placeholder="0"
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono font-bold"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickAddType(null)}
                  className="h-[38px] px-4 rounded-xl bg-[#dc2626] text-white font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={savingQuickAdd}
                  className="h-[38px] px-5 rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {savingQuickAdd && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>সংরক্ষণ ও সিলেক্ট</span>
                </button>
              </div>
            </form>
          </div>
        </div>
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
