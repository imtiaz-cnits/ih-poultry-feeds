"use client";
import { BrandPrintLogo } from "@/components/brand-print-logo";
import { PrintModalPortal } from "@/components/print-modal-portal";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  Truck,
  Plus,
  Search,
  Wallet,
  TrendingUp,
  Users,
  Wrench,
  MapPin,
  X,
  Loader2,
  Trash2,
  Banknote,
  Receipt,
  CheckCircle2,
  Building2,
  UserCheck,
  Package,
  Printer,
  Eye,
  Edit2,
} from "lucide-react";
import { formatBdCurrency, formatBdDate } from "@/lib/utils";
import {
  CustomDatePicker,
  CustomDateRangePicker,
  CustomSelect,
  useToast,
  Pagination,
  PageSkeleton,
  DeleteConfirmModal,
} from "@/components/ui";
import { SharePrintButton } from "@/components/share-print-button";
import { BRAND } from "@/lib/brand";

interface VehicleItem {
  id: number;
  vehicle_no: string;
  vehicle_name: string;
  vehicle_type: string;
  capacity_info: string;
  default_driver_id: number | null;
  default_driver_name: string | null;
  status: string;
  note: string;
}

interface StaffItem {
  id: number;
  name: string;
  mobile: string;
  staff_role: "DRIVER" | "LOADER" | "HELPER" | string;
  license_no: string;
  address: string;
  monthly_salary: number;
  per_trip_rate: number;
  status: string;
  note: string;
  trip_count: number;
  trip_bill_total?: number;
  trip_fuel_and_toll?: number;
  trip_fare_total?: number;
  expense_bill_total?: number;
  grand_total_bill?: number;
}

interface TripItem {
  id: number;
  trip_no: string;
  trip_date: string;
  vehicle_id: number;
  vehicle_no: string;
  vehicle_name: string;
  driver_id: number | null;
  driver_name: string;
  driver_mobile: string;
  loader_id?: number | null;
  loader_names: string;
  cargo_type: string;
  cargo_summary: string;
  destination: string;
  party_type: string;
  customer_id: number | null;
  supplier_id: number | null;
  party_name: string;
  order_id: number | null;
  order_no: string | null;
  delivery_charge: number;
  charge_paid_by: "CUSTOMER" | "OFFICE" | "SUPPLIER" | string;
  loading_cost: number;
  driver_allowance: number;
  fuel_cost: number;
  toll_other_cost: number;
  trip_direct_cost: number;
  trip_profit: number;
  collected_amount: number;
  due_amount: number;
  status: string;
  note: string;
}

interface VehicleExpenseItem {
  id: number;
  expense_no: string;
  vehicle_id: number;
  vehicle_no: string;
  vehicle_name: string;
  staff_id: number | null;
  staff_name: string | null;
  expense_category: string;
  amount: number;
  payment_method: string;
  date: string;
  note: string;
}

interface VehiclePnlRow {
  vehicle_id: number;
  vehicle_no: string;
  vehicle_name: string;
  vehicle_type: string;
  capacity_info: string;
  status: string;
  default_driver_name: string;
  trip_count: number;
  total_revenue: number;
  customer_paid_revenue: number;
  office_paid_revenue: number;
  trip_direct_costs: number;
  general_expenses: number;
  total_expenses: number;
  net_profit: number;
}

interface PartySummaryRow {
  party_key: string;
  party_type: string;
  party_id: number | null;
  party_name: string;
  mobile: string;
  trip_count: number;
  total_charge: number;
  customer_charge: number;
  office_charge: number;
  collected_amount: number;
  due_amount: number;
}

const CARGO_LABELS: Record<string, string> = {
  FEED: "ফিড (Feed)",
  EGG: "ডিম (Eggs)",
  CHICKS: "১ দিনের বাচ্চা",
  POULTRY: "মুরগি (Poultry)",
  MEDICINE: "ঔষধ (Medicine)",
  MIXED: "মিশ্র পণ্য (Mixed)",
  OTHER: "অন্যান্য",
};

const EXPENSE_CAT_LABELS: Record<string, string> = {
  FUEL: "ডিজেল / তেল (Fuel)",
  REPAIR: "মেরামত ও সার্ভিসিং",
  DRIVER_SALARY: "ড্রাইভার বেতন",
  LOADER_WAGE: "লোডার / লেবার মজুরি",
  TOLL_PARKING: "টোল ও পার্কিং",
  TAX_FITNESS: "ট্যাক্স / ফিটনেস / পেপার",
  OTHER: "অন্যান্য খরচ",
};

const VEHICLE_TYPE_LABELS: Record<string, string> = {
  PICKUP: "পিকআপ (Pickup)",
  TRUCK: "ট্রাক (Truck)",
  VAN: "ভ্যান (Van)",
  COVERED_VAN: "কাভার্ড ভ্যান",
  TEMPO: "নছিমন / টেম্পু",
};

export default function VehiclesPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<"trips" | "pnl" | "expenses" | "staff" | "parties">("trips");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedVehicleFilter, setSelectedVehicleFilter] = useState<string>("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [summary, setSummary] = useState<any>({
    total_vehicles: 0,
    active_vehicles: 0,
    total_trips: 0,
    delivered_trips: 0,
    total_trip_revenue: 0,
    customer_paid_revenue: 0,
    office_paid_revenue: 0,
    supplier_paid_revenue: 0,
    total_trip_direct_costs: 0,
    total_general_expenses: 0,
    total_vehicle_expenses: 0,
    vehicle_net_profit: 0,
    total_collected: 0,
    total_due: 0,
  });
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [staff, setStaff] = useState<StaffItem[]>([]);
  const [trips, setTrips] = useState<TripItem[]>([]);
  const [expenses, setExpenses] = useState<VehicleExpenseItem[]>([]);
  const [perVehiclePnl, setPerVehiclePnl] = useState<VehiclePnlRow[]>([]);
  const [partySummary, setPartySummary] = useState<PartySummaryRow[]>([]);
  const [customers, setCustomers] = useState<Array<{ id: number; name: string; mobile: string; address: string }>>([]);
  const [suppliers, setSuppliers] = useState<Array<{ id: number; name: string; company: string; mobile: string }>>([]);

  // Modals
  const [isTripModalOpen, setIsTripModalOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isVehicleModalOpen, setIsVehicleModalOpen] = useState(false);
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [selectedStaffDetail, setSelectedStaffDetail] = useState<StaffItem | null>(null);
  const [staffRoleFilter, setStaffRoleFilter] = useState<"ALL" | "DRIVER" | "LOADER">("ALL");
  const [collectDueTrip, setCollectDueTrip] = useState<TripItem | null>(null);
  const [collectDueAmount, setCollectDueAmount] = useState("");
  const [collectDueMethod, setCollectDueMethod] = useState("Cash");
  const [editingTrip, setEditingTrip] = useState<TripItem | null>(null);
  const [editTripForm, setEditTripForm] = useState({
    destination: "",
    loader_names: "",
    delivery_charge: "0",
    charge_paid_by: "CUSTOMER" as "CUSTOMER" | "OFFICE" | "SUPPLIER",
    collected_amount: "0",
    loading_cost: "0",
    driver_allowance: "0",
    fuel_cost: "0",
    toll_other_cost: "0",
    note: "",
  });
  const [deleteTarget, setDeleteTarget] = useState<{ type: "trip" | "expense" | "vehicle" | "staff"; id: number; label: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Forms
  const [tripForm, setTripForm] = useState({
    trip_date: new Date().toISOString().split("T")[0],
    selected_vehicles: [] as Array<{ id: number; vehicle_no: string; vehicle_name: string }>,
    selected_drivers: [] as Array<{ id: number; name: string; mobile: string }>,
    selected_loaders: [] as Array<{ id: number; name: string }>,
    vehicle_id: "",
    driver_id: "",
    driver_name: "",
    loader_names: "",
    cargo_type: "FEED",
    cargo_summary: "",
    destination: "",
    party_type: "CUSTOMER" as "CUSTOMER" | "SUPPLIER" | "INTERNAL" | "EXTERNAL",
    customer_id: "",
    supplier_id: "",
    party_name: "",
    delivery_charge: "",
    charge_paid_by: "CUSTOMER" as "CUSTOMER" | "OFFICE" | "SUPPLIER",
    loading_cost: "0",
    driver_allowance: "0",
    fuel_cost: "0",
    toll_other_cost: "0",
    collected_amount: "0",
    payment_method: "Cash",
    note: "",
  });

  const [expenseForm, setExpenseForm] = useState({
    vehicle_id: "",
    staff_id: "",
    expense_category: "FUEL",
    amount: "",
    payment_method: "Cash",
    date: new Date().toISOString().split("T")[0],
    note: "",
  });

  const [vehicleForm, setVehicleForm] = useState({
    vehicle_no: "",
    vehicle_name: "",
    vehicle_type: "PICKUP",
    capacity_info: "",
    default_driver_id: "",
    note: "",
  });

  const [staffForm, setStaffForm] = useState({
    name: "",
    mobile: "",
    staff_role: "DRIVER" as "DRIVER" | "LOADER" | "HELPER",
    license_no: "",
    address: "",
    monthly_salary: "0",
    per_trip_rate: "0",
    note: "",
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const qs = new URLSearchParams();
      if (selectedVehicleFilter && selectedVehicleFilter !== "all") qs.set("vehicle_id", selectedVehicleFilter);
      if (startDate) qs.set("start_date", startDate);
      if (endDate) qs.set("end_date", endDate);
      const res = await fetch(`/api/vehicles?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (json.status === "success" && json.data) {
        setSummary(json.data.summary);
        setVehicles(json.data.vehicles || []);
        setStaff(json.data.staff || []);
        setTrips(json.data.trips || []);
        setExpenses(json.data.expenses || []);
        setPerVehiclePnl(json.data.per_vehicle_pnl || []);
        setPartySummary(json.data.party_summary || []);
        setCustomers(json.data.customers || []);
        setSuppliers(json.data.suppliers || []);
      }
    } catch (err: any) {
      toast.error(err?.message || "গাড়ির ডাটা লোড ব্যর্থ হয়েছে", "ত্রুটি");
    } finally {
      setLoading(false);
      setHasLoaded(true);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedVehicleFilter, startDate, endDate]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, searchTerm]);

  const drivers = useMemo(() => staff.filter((s) => s.staff_role === "DRIVER"), [staff]);
  const loaders = useMemo(() => staff.filter((s) => s.staff_role === "LOADER" || s.staff_role === "HELPER"), [staff]);

  const filteredTrips = useMemo(() => {
    if (!searchTerm.trim()) return trips;
    const q = searchTerm.toLowerCase();
    return trips.filter(
      (t) =>
        t.trip_no.toLowerCase().includes(q) ||
        t.vehicle_no.toLowerCase().includes(q) ||
        t.driver_name.toLowerCase().includes(q) ||
        t.loader_names.toLowerCase().includes(q) ||
        t.destination.toLowerCase().includes(q) ||
        t.party_name.toLowerCase().includes(q) ||
        (t.order_no && t.order_no.toLowerCase().includes(q))
    );
  }, [trips, searchTerm]);

  const filteredExpenses = useMemo(() => {
    if (!searchTerm.trim()) return expenses;
    const q = searchTerm.toLowerCase();
    return expenses.filter(
      (e) =>
        e.expense_no.toLowerCase().includes(q) ||
        e.vehicle_no.toLowerCase().includes(q) ||
        e.expense_category.toLowerCase().includes(q) ||
        (e.staff_name && e.staff_name.toLowerCase().includes(q)) ||
        e.note.toLowerCase().includes(q)
    );
  }, [expenses, searchTerm]);

  const handleOpenTripModal = () => {
    const firstV = vehicles[0];
    const firstDriver = firstV?.default_driver_id
      ? drivers.find((d) => d.id === firstV.default_driver_id)
      : undefined;
    setTripForm({
      trip_date: new Date().toISOString().split("T")[0],
      selected_vehicles: firstV
        ? [{ id: firstV.id, vehicle_no: firstV.vehicle_no, vehicle_name: firstV.vehicle_name }]
        : [],
      selected_drivers: firstDriver
        ? [{ id: firstDriver.id, name: firstDriver.name, mobile: firstDriver.mobile }]
        : [],
      selected_loaders: [],
      vehicle_id: firstV ? String(firstV.id) : "",
      driver_id: firstDriver ? String(firstDriver.id) : "",
      driver_name: firstDriver?.name || "",
      loader_names: "",
      cargo_type: "FEED",
      cargo_summary: "",
      destination: "",
      party_type: "CUSTOMER",
      customer_id: "",
      supplier_id: "",
      party_name: "",
      delivery_charge: "",
      charge_paid_by: "CUSTOMER",
      loading_cost: "0",
      driver_allowance: "0",
      fuel_cost: "0",
      toll_other_cost: "0",
      collected_amount: "0",
      payment_method: "Cash",
      note: "",
    });
    setIsTripModalOpen(true);
  };

  const handleAddTripVehicle = (val: any) => {
    const vId = String(val);
    const v = vehicles.find((x) => String(x.id) === vId);
    if (!v) return;
    setTripForm((prev) => {
      const exists = prev.selected_vehicles.some((x) => x.id === v.id);
      const nextVehicles = exists
        ? prev.selected_vehicles
        : [...prev.selected_vehicles, { id: v.id, vehicle_no: v.vehicle_no, vehicle_name: v.vehicle_name }];
      let nextDrivers = prev.selected_drivers;
      if (v.default_driver_id) {
        const d = drivers.find((dr) => dr.id === v.default_driver_id);
        if (d && !nextDrivers.some((x) => x.id === d.id)) {
          nextDrivers = [...nextDrivers, { id: d.id, name: d.name, mobile: d.mobile }];
        }
      }
      return {
        ...prev,
        selected_vehicles: nextVehicles,
        selected_drivers: nextDrivers,
        vehicle_id: String(nextVehicles[0]?.id || ""),
        driver_id: String(nextDrivers[0]?.id || ""),
        driver_name: nextDrivers.map((x) => x.name).join(", "),
      };
    });
  };

  const handleAddTripDriver = (val: any) => {
    const dId = String(val);
    const d = drivers.find((x) => String(x.id) === dId);
    if (!d) return;
    setTripForm((prev) => {
      if (prev.selected_drivers.some((x) => x.id === d.id)) return prev;
      const nextDrivers = [...prev.selected_drivers, { id: d.id, name: d.name, mobile: d.mobile }];
      return {
        ...prev,
        selected_drivers: nextDrivers,
        driver_id: String(nextDrivers[0]?.id || ""),
        driver_name: nextDrivers.map((x) => x.name).join(", "),
      };
    });
  };

  const handleAddTripLoader = (val: any) => {
    const lId = String(val);
    const l = loaders.find((x) => String(x.id) === lId);
    if (!l) return;
    setTripForm((prev) => {
      if (prev.selected_loaders.some((x) => x.id === l.id)) return prev;
      const nextLoaders = [...prev.selected_loaders, { id: l.id, name: l.name }];
      return {
        ...prev,
        selected_loaders: nextLoaders,
      };
    });
  };

  const handleSaveTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    const vehicleIds = tripForm.selected_vehicles.map((v) => v.id);
    if (vehicleIds.length === 0 || !tripForm.destination.trim()) {
      toast.error("অন্তত একটি গাড়ি এবং গন্তব্য (কোথায় যাবে) আবশ্যক", "সতর্কতা");
      return;
    }
    const extraCustomLoaders = tripForm.loader_names
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const allLoaderNames = Array.from(
      new Set([...tripForm.selected_loaders.map((l) => l.name), ...extraCustomLoaders])
    );

    try {
      setSubmitting(true);
      const res = await fetch("/api/vehicles/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...tripForm,
          vehicle_id: vehicleIds[0],
          vehicle_ids: vehicleIds,
          driver_id: tripForm.selected_drivers[0]?.id || null,
          driver_ids: tripForm.selected_drivers.map((d) => d.id),
          driver_name: tripForm.selected_drivers.map((d) => d.name).join(", "),
          driver_names: tripForm.selected_drivers.map((d) => d.name),
          driver_mobiles: tripForm.selected_drivers.map((d) => d.mobile).filter(Boolean),
          loader_names: allLoaderNames.join(", "),
          loader_names_list: allLoaderNames,
          customer_id: tripForm.party_type === "CUSTOMER" && tripForm.customer_id ? Number(tripForm.customer_id) : null,
          supplier_id: tripForm.party_type === "SUPPLIER" && tripForm.supplier_id ? Number(tripForm.supplier_id) : null,
          delivery_charge: Number(tripForm.delivery_charge || 0),
          loading_cost: Number(tripForm.loading_cost || 0),
          driver_allowance: Number(tripForm.driver_allowance || 0),
          fuel_cost: Number(tripForm.fuel_cost || 0),
          toll_other_cost: Number(tripForm.toll_other_cost || 0),
          collected_amount: Number(tripForm.collected_amount || 0),
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "ট্রিপ সফলভাবে সংরক্ষিত হয়েছে!", "সফল");
        setIsTripModalOpen(false);
        await loadData();
      } else {
        toast.error(json.message || "সংরক্ষণ ব্যর্থ হয়েছে", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEditTrip = (t: TripItem) => {
    setEditingTrip(t);
    setEditTripForm({
      destination: t.destination || "",
      loader_names: t.loader_names && t.loader_names !== "—" ? t.loader_names : "",
      delivery_charge: String(t.delivery_charge || 0),
      charge_paid_by: (t.charge_paid_by as "CUSTOMER" | "OFFICE" | "SUPPLIER") || "CUSTOMER",
      collected_amount: String(t.collected_amount || 0),
      loading_cost: String(t.loading_cost || 0),
      driver_allowance: String(t.driver_allowance || 0),
      fuel_cost: String(t.fuel_cost || 0),
      toll_other_cost: String(t.toll_other_cost || 0),
      note: t.note || "",
    });
  };

  const handleUpdateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTrip) return;
    if (!editTripForm.destination.trim()) {
      toast.error("গন্তব্য (কোথায় যাবে) আবশ্যক", "সতর্কতা");
      return;
    }
    try {
      setSubmitting(true);
      const res = await fetch("/api/vehicles/trips", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingTrip.id,
          destination: editTripForm.destination.trim(),
          loader_names: editTripForm.loader_names.trim(),
          delivery_charge: Number(editTripForm.delivery_charge || 0),
          charge_paid_by: editTripForm.charge_paid_by,
          collected_amount:
            editTripForm.charge_paid_by === "OFFICE"
              ? Number(editTripForm.delivery_charge || 0)
              : Number(editTripForm.collected_amount || 0),
          loading_cost: Number(editTripForm.loading_cost || 0),
          driver_allowance: Number(editTripForm.driver_allowance || 0),
          fuel_cost: Number(editTripForm.fuel_cost || 0),
          toll_other_cost: Number(editTripForm.toll_other_cost || 0),
          note: editTripForm.note.trim(),
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "ট্রিপের ভাড়া ও খরচ আপডেট হয়েছে!", "সফল");
        setEditingTrip(null);
        await loadData();
      } else {
        toast.error(json.message || "আপডেট ব্যর্থ হয়েছে", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseForm.vehicle_id || Number(expenseForm.amount || 0) <= 0) {
      toast.error("গাড়ি এবং সঠিক খরচের টাকা দিন", "সতর্কতা");
      return;
    }
    try {
      setSubmitting(true);
      const res = await fetch("/api/vehicles/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...expenseForm,
          vehicle_id: Number(expenseForm.vehicle_id),
          staff_id: expenseForm.staff_id ? Number(expenseForm.staff_id) : null,
          amount: Number(expenseForm.amount),
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "গাড়ির খরচ যুক্ত হয়েছে!", "সফল");
        setIsExpenseModalOpen(false);
        await loadData();
      } else {
        toast.error(json.message || "সংরক্ষণ ব্যর্থ", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleForm.vehicle_no.trim() || !vehicleForm.vehicle_name.trim()) {
      toast.error("গাড়ির নম্বর এবং নাম দিন", "সতর্কতা");
      return;
    }
    try {
      setSubmitting(true);
      const res = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...vehicleForm,
          default_driver_id: vehicleForm.default_driver_id ? Number(vehicleForm.default_driver_id) : null,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "গাড়ি যুক্ত হয়েছে!", "সফল");
        setIsVehicleModalOpen(false);
        setVehicleForm({ vehicle_no: "", vehicle_name: "", vehicle_type: "PICKUP", capacity_info: "", default_driver_id: "", note: "" });
        await loadData();
      } else {
        toast.error(json.message || "সংরক্ষণ ব্যর্থ", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffForm.name.trim() || !staffForm.mobile.trim()) {
      toast.error("নাম এবং মোবাইল নম্বর দিন", "সতর্কতা");
      return;
    }
    try {
      setSubmitting(true);
      const res = await fetch("/api/vehicles/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...staffForm,
          monthly_salary: Number(staffForm.monthly_salary || 0),
          per_trip_rate: Number(staffForm.per_trip_rate || 0),
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "ড্রাইভার / লোডার যুক্ত হয়েছে!", "সফল");
        setIsStaffModalOpen(false);
        setStaffForm({ name: "", mobile: "", staff_role: "DRIVER", license_no: "", address: "", monthly_salary: "0", per_trip_rate: "0", note: "" });
        await loadData();
      } else {
        toast.error(json.message || "সংরক্ষণ ব্যর্থ", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCollectDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectDueTrip || Number(collectDueAmount || 0) <= 0) return;
    try {
      setSubmitting(true);
      const res = await fetch("/api/vehicles/trips", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: collectDueTrip.id,
          action: "COLLECT_DUE",
          collect_amount: Number(collectDueAmount),
          payment_method: collectDueMethod,
        }),
      });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message, "সফল");
        setCollectDueTrip(null);
        await loadData();
      } else {
        toast.error(json.message || "আদায় ব্যর্থ", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setSubmitting(true);
      const endpointMap = {
        trip: `/api/vehicles/trips?id=${deleteTarget.id}`,
        expense: `/api/vehicles/expenses?id=${deleteTarget.id}`,
        vehicle: `/api/vehicles?id=${deleteTarget.id}`,
        staff: `/api/vehicles/staff?id=${deleteTarget.id}`,
      };
      const res = await fetch(endpointMap[deleteTarget.type], { method: "DELETE" });
      const json = await res.json();
      if (res.ok && json.status === "success") {
        toast.success(json.message || "সফলভাবে মুছে ফেলা হয়েছে!", "সফল");
        setDeleteTarget(null);
        await loadData();
      } else {
        toast.error(json.message || "মুছে ফেলা যায়নি", "ত্রুটি");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !hasLoaded) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-4">
      <div id="vehiclesPrintArea" className="space-y-4">
      {/* Print-Only Official IH Poultry Feeds Header (visible when printing full vehicles report) */}
      <div className="print-only hidden print:block border-b-2 border-[#1e3a5f] pb-2 mb-3 text-center space-y-0.5">
        <div className="flex justify-center">
          <BrandPrintLogo size="lg" />
        </div>
        <p className="text-[10.5px] text-slate-600 m-0">{BRAND.ADDRESS_BN} • {BRAND.PHONES_COMBINED}</p>
        <div className="font-black text-[#1e3a5f] text-xs">নিজস্ব গাড়ি, ড্রাইভার, লোডার ও পরিবহন হিসাব</div>
        <div className="text-[10px] text-slate-600">তারিখ: {startDate || "শুরু"} — {endDate || "আজ"}</div>
      </div>

      {/* 1. Header Banner */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-[#111827] p-4 rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1e3a5f] text-white border border-[#132642] flex items-center justify-center shrink-0 shadow-xs">
            <Truck className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-black text-slate-800 dark:text-white m-0 leading-tight">
              নিজস্ব গাড়ি, ডেলিভারি ও পরিবহন হিসাব
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 m-0">
              গাড়িভিত্তিক ট্রিপ, ড্রাইভার, লোডার (কে মাল উঠিয়েছে), গন্তব্য, ভাড়া (কাস্টমার বনাম অফিস), খরচ ও আলাদা নিট লাভ
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleOpenTripModal}
            className="h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:opacity-95 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4 text-amber-300" />
            <span>নতুন ট্রিপ / ডেলিভারি</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setExpenseForm((p) => ({ ...p, vehicle_id: vehicles[0] ? String(vehicles[0].id) : "", amount: "", note: "" }));
              setIsExpenseModalOpen(true);
            }}
            className="h-[38px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>গাড়ির খরচ</span>
          </button>
          <button
            type="button"
            onClick={() => setIsVehicleModalOpen(true)}
            className="h-[38px] px-3 rounded-xl bg-[#274c77] hover:bg-[#132642] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5 text-amber-300" />
            <span>নতুন গাড়ি</span>
          </button>
          <button
            type="button"
            onClick={() => setIsStaffModalOpen(true)}
            className="h-[38px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-[#faf7f2] dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#1e3a5f] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <UserCheck className="w-3.5 h-3.5 text-[#1e3a5f] dark:text-amber-400" />
            <span>ড্রাইভার / লোডার</span>
          </button>
          <SharePrintButton
            title={`নিজস্ব গাড়ি ও পরিবহন হিসাব — ${BRAND.COMPANY_NAME_BN}`}
            text={`${BRAND.COMPANY_NAME_BN} (${BRAND.COMPANY_NAME_EN})\nগাড়ির মোট আয়: ${formatBdCurrency(summary.total_trip_revenue)}\nগাড়ির মোট খরচ: ${formatBdCurrency(summary.total_vehicle_expenses)}\nগাড়ির নিট লাভ: ${formatBdCurrency(summary.vehicle_net_profit)}\nমোট ট্রিপ: ${summary.total_trips}টি`}
            label="শেয়ার"
            variant="outline"
            size="md"
            targetSelector="#vehiclesPrintArea"
            pdfFilename={`vehicles-report-${activeTab}`}
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="h-[38px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>প্রিন্ট</span>
          </button>
        </div>
      </div>

      {/* 2. Separate Vehicle Financial KPIs */}
      <div className="no-print grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
        <div className="bg-white dark:bg-[#111827] p-3.5 rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold">
            <span>মোট গাড়ির আয় (ভাড়া)</span>
            <Wallet className="w-4 h-4 text-[#1e3a5f] dark:text-sky-400" />
          </div>
          <div className="text-lg font-black text-[#1e3a5f] dark:text-sky-300 mt-1">
            {formatBdCurrency(summary.total_trip_revenue)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            কাস্টমার: {formatBdCurrency(summary.customer_paid_revenue)}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-3.5 rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold">
            <span>মোট গাড়ির খরচ</span>
            <Wrench className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-lg font-black text-rose-600 dark:text-rose-400 mt-1">
            {formatBdCurrency(summary.total_vehicle_expenses)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            ট্রিপ: {formatBdCurrency(summary.total_trip_direct_costs)} • সাধারণ: {formatBdCurrency(summary.total_general_expenses)}
          </div>
        </div>

        <div className="bg-gradient-to-br from-[#132642] to-[#1e3a5f] p-3.5 rounded-2xl border border-amber-400/40 shadow-sm text-white">
          <div className="flex items-center justify-between text-amber-300 text-[11px] font-bold">
            <span>গাড়ির নিট লাভ (আলাদা)</span>
            <TrendingUp className="w-4 h-4 text-amber-300" />
          </div>
          <div className={`text-lg font-black mt-1 ${summary.vehicle_net_profit >= 0 ? "text-amber-300" : "text-rose-300"}`}>
            {formatBdCurrency(summary.vehicle_net_profit)}
          </div>
          <div className="text-[10px] text-slate-200/80 mt-0.5">
            গাড়ির মোট আয় − মোট গাড়ির খরচ
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-3.5 rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold">
            <span>অফিস বহন চার্জ</span>
            <Building2 className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-lg font-black text-amber-600 dark:text-amber-400 mt-1">
            {formatBdCurrency(summary.office_paid_revenue)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            অফিস হতে কর্তন (ফ্রি ডেলিভারি)
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-3.5 rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold">
            <span>মোট ট্রিপ / গাড়ি</span>
            <Truck className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-lg font-black text-teal-700 dark:text-teal-400 mt-1">
            {summary.total_trips} ট্রিপ
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            সক্রিয় গাড়ি: {summary.active_vehicles} / {summary.total_vehicles} টি
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-3.5 rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold">
            <span>পরিবহন বকেয়া</span>
            <Banknote className="w-4 h-4 text-orange-600" />
          </div>
          <div className="text-lg font-black text-orange-600 dark:text-orange-400 mt-1">
            {formatBdCurrency(summary.total_due)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            আদায়: {formatBdCurrency(summary.total_collected)}
          </div>
        </div>
      </div>

      {/* 3. Filter Bar & Tabs */}
      <div className="no-print bg-white dark:bg-[#111827] p-3 rounded-2xl border border-[#d6d0c4] dark:border-[#263449] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {[
            { id: "trips", label: `ট্রিপ ও ডেলিভারি (${trips.length})` },
            { id: "pnl", label: `গাড়িভিত্তিক লাভ-ক্ষতি (${perVehiclePnl.length})` },
            { id: "expenses", label: `গাড়ির খরচ (${expenses.length})` },
            { id: "staff", label: `ড্রাইভার ও লোডার (${staff.length})` },
            { id: "parties", label: `পরিবহন পার্টি হিসাব (${partySummary.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === tab.id
                  ? "bg-[#1e3a5f] text-white shadow-xs"
                  : "bg-[#faf7f2] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-slate-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-48 sm:w-56">
            <input
              type="text"
              placeholder="গাড়ি, ড্রাইভার, লোডার, গন্তব্য..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-[36px] pl-8 pr-3 rounded-xl bg-[#faf7f2] dark:bg-slate-800 border border-[#d6d0c4] dark:border-[#263449] text-xs"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          </div>

          <div className="w-40">
            <CustomSelect
              value={selectedVehicleFilter}
              onChange={(v) => setSelectedVehicleFilter(String(v))}
              options={[
                { value: "all", label: "সব গাড়ি" },
                ...vehicles.map((v) => ({ value: String(v.id), label: v.vehicle_no, subLabel: v.vehicle_name })),
              ]}
              triggerClassName="h-[36px] text-xs"
            />
          </div>

          <CustomDateRangePicker
            startDate={startDate}
            endDate={endDate}
            onChange={(start, end) => {
              setStartDate(start);
              setEndDate(end);
            }}
            placeholder="তারিখ রেঞ্জ বাছুন"
          />
        </div>
      </div>

      {/* 4. TAB 1: TRIPS & DELIVERIES */}
      {activeTab === "trips" && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs overflow-hidden print:border-none print:rounded-none print:shadow-none print:overflow-visible">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="table-header-brand">
                  <th className="p-2.5 text-center w-10">#</th>
                  <th className="p-2.5">ট্রিপ ও তারিখ</th>
                  <th className="p-2.5">গাড়ি ও ড্রাইভার</th>
                  <th className="p-2.5">লোডার (কে মাল উঠিয়েছে)</th>
                  <th className="p-2.5">মালামাল ও গন্তব্য</th>
                  <th className="p-2.5">কাস্টমার / পার্টি</th>
                  <th className="p-2.5 text-right">ভাড়া ও বহনকারী</th>
                  <th className="p-2.5 text-right">ট্রিপ খরচ</th>
                  <th className="p-2.5 text-right">ট্রিপ লাভ</th>
                  <th className="p-2.5 text-center no-print">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTrips.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-8 text-center text-slate-400 font-bold">
                      কোনো ট্রিপ রেকর্ড পাওয়া যায়নি। &quot;নতুন ট্রিপ / ডেলিভারি&quot; বাটনে ক্লিক করুন বা বিক্রয় পোর্টাল থেকে গাড়ি নির্ধারণ করুন।
                    </td>
                  </tr>
                ) : (
                  filteredTrips
                    .slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize)
                    .map((t, idx) => (
                      <tr key={t.id} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="p-2.5 text-center text-slate-400 font-bold">
                          {(page - 1) * pageSize + idx + 1}
                        </td>
                        <td className="p-2.5 whitespace-nowrap">
                          <div className="font-mono font-bold text-[#1e3a5f] dark:text-sky-300">{t.trip_no}</div>
                          <div className="text-[11px] text-slate-500">{formatBdDate(t.trip_date)}</div>
                          {t.order_id && t.order_no && (
                            <Link
                              href={`/invoices/${t.order_id}`}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 hover:underline mt-0.5"
                            >
                              <Receipt className="w-3 h-3" />
                              মেমো: {t.order_no}
                            </Link>
                          )}
                        </td>
                        <td className="p-2.5">
                          <div className="font-bold text-slate-800 dark:text-white">{t.vehicle_no}</div>
                          <div className="text-[11px] text-slate-500">ড্রাইভার: {t.driver_name}</div>
                        </td>
                        <td className="p-2.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 font-semibold text-[11px]">
                            <Users className="w-3 h-3" />
                            {t.loader_names || "উল্লেখ নেই"}
                          </span>
                          {t.loading_cost > 0 && (
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              লোডিং খরচ: {formatBdCurrency(t.loading_cost)}
                            </div>
                          )}
                        </td>
                        <td className="p-2.5">
                          <div className="flex items-center gap-1 font-bold text-slate-800 dark:text-slate-100">
                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>{t.destination}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Package className="w-3 h-3 text-teal-600" />
                            <span>{CARGO_LABELS[t.cargo_type] || t.cargo_type}</span>
                            {t.cargo_summary && <span>• {t.cargo_summary}</span>}
                          </div>
                        </td>
                        <td className="p-2.5">
                          <div className="font-bold text-slate-800 dark:text-white">{t.party_name}</div>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-semibold">
                            {t.party_type === "CUSTOMER"
                              ? "কাস্টমার"
                              : t.party_type === "SUPPLIER"
                              ? "সরবরাহকারী"
                              : t.party_type === "INTERNAL"
                              ? "নিজস্ব"
                              : "বহিরাগত"}
                          </span>
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap">
                          <div className="font-mono font-black text-slate-900 dark:text-white">
                            {formatBdCurrency(t.delivery_charge)}
                          </div>
                          <div className="mt-0.5">
                            {t.charge_paid_by === "OFFICE" ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold border border-amber-300 dark:border-amber-800">
                                অফিস হতে কর্তন
                              </span>
                            ) : t.charge_paid_by === "SUPPLIER" ? (
                              <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                                সরবরাহকারী বহন
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-[#1e3a5f] dark:text-sky-300 text-[10px] font-bold border border-sky-200 dark:border-[#1e3a5f]">
                                কাস্টমার প্রদেয়
                              </span>
                            )}
                          </div>
                          {t.delivery_charge === 0 && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditTrip(t)}
                              className="no-print text-[10px] font-bold text-amber-700 dark:text-amber-400 hover:underline mt-0.5 cursor-pointer block ml-auto"
                            >
                              + ভাড়া সেট করুন
                            </button>
                          )}
                          {t.collected_amount > 0 && t.charge_paid_by !== "OFFICE" && (
                            <div className="text-[10px] font-bold text-[#1e3a5f] dark:text-sky-300 mt-0.5">
                              আদায়: {formatBdCurrency(t.collected_amount)}
                            </div>
                          )}
                          {t.due_amount > 0 && (
                            <div className="text-[10px] font-bold text-rose-600 mt-0.5">
                              বাকি: {formatBdCurrency(t.due_amount)}
                            </div>
                          )}
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap">
                          <div className="font-mono font-bold text-rose-600">
                            {formatBdCurrency(t.trip_direct_cost)}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            লোডিং:{t.loading_cost} • ড্রাই:{t.driver_allowance} • তেল:{t.fuel_cost}
                            {t.toll_other_cost > 0 ? ` • টোল:${t.toll_other_cost}` : ""}
                          </div>
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap">
                          <span
                            className={`font-mono font-black ${
                              t.trip_profit >= 0 ? "text-[#1e3a5f] dark:text-sky-400" : "text-rose-600"
                            }`}
                          >
                            {formatBdCurrency(t.trip_profit)}
                          </span>
                        </td>
                        <td className="p-2.5 text-center whitespace-nowrap no-print">
                          <div className="flex items-center justify-center gap-1">
                            {t.due_amount > 0 && t.charge_paid_by !== "OFFICE" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCollectDueTrip(t);
                                  setCollectDueAmount(String(t.due_amount));
                                  setCollectDueMethod("Cash");
                                }}
                                className="px-2 py-1 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white text-[10px] font-bold cursor-pointer"
                                title="বকেয়া ভাড়া আদায় করুন"
                              >
                                আদায়
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenEditTrip(t)}
                              className="p-1.5 rounded-lg text-[#1e3a5f] dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
                              title="ভাড়া ও ট্রিপ খরচ সংশোধন করুন"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ type: "trip", id: t.id, label: t.trip_no })}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              title="মুছে ফেলুন"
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
          {filteredTrips.length > pageSize && (
            <div className="p-3 border-t border-slate-100 dark:border-slate-800 no-print">
              <Pagination
                currentPage={page}
                totalItems={filteredTrips.length}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          )}
        </div>
      )}

      {/* 5. TAB 2: PER-VEHICLE P&L */}
      {activeTab === "pnl" && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="table-header-brand">
                  <th className="p-2.5">গাড়ির নম্বর ও নাম</th>
                  <th className="p-2.5">নিয়মিত ড্রাইভার</th>
                  <th className="p-2.5 text-center">মোট ট্রিপ</th>
                  <th className="p-2.5 text-right">কাস্টমার ভাড়া</th>
                  <th className="p-2.5 text-right">অফিস বহন ভাড়া</th>
                  <th className="p-2.5 text-right">মোট আয়</th>
                  <th className="p-2.5 text-right">ট্রিপ খরচ</th>
                  <th className="p-2.5 text-right">মেরামত/তেল/বেতন</th>
                  <th className="p-2.5 text-right">মোট খরচ</th>
                  <th className="p-2.5 text-right">নিট লাভ / ক্ষতি</th>
                  <th className="p-2.5 text-center no-print">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {perVehiclePnl.map((v) => (
                  <tr key={v.vehicle_id} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/50">
                    <td className="p-2.5">
                      <div className="font-black text-[#1e3a5f] dark:text-amber-300">{v.vehicle_no}</div>
                      <div className="text-[11px] text-slate-500">
                        {v.vehicle_name} ({VEHICLE_TYPE_LABELS[v.vehicle_type] || v.vehicle_type})
                      </div>
                      {v.capacity_info && <div className="text-[10px] text-slate-400">ধারণক্ষমতা: {v.capacity_info}</div>}
                    </td>
                    <td className="p-2.5 font-semibold">{v.default_driver_name}</td>
                    <td className="p-2.5 text-center font-bold">{v.trip_count}</td>
                    <td className="p-2.5 text-right font-mono">{formatBdCurrency(v.customer_paid_revenue)}</td>
                    <td className="p-2.5 text-right font-mono text-amber-700 dark:text-amber-400">{formatBdCurrency(v.office_paid_revenue)}</td>
                    <td className="p-2.5 text-right font-mono font-bold text-[#1e3a5f] dark:text-sky-300">{formatBdCurrency(v.total_revenue)}</td>
                    <td className="p-2.5 text-right font-mono text-rose-600">{formatBdCurrency(v.trip_direct_costs)}</td>
                    <td className="p-2.5 text-right font-mono text-rose-600">{formatBdCurrency(v.general_expenses)}</td>
                    <td className="p-2.5 text-right font-mono font-bold text-rose-700">{formatBdCurrency(v.total_expenses)}</td>
                    <td className="p-2.5 text-right font-mono font-black">
                      <span className={v.net_profit >= 0 ? "text-[#1e3a5f] dark:text-sky-400" : "text-rose-600"}>
                        {formatBdCurrency(v.net_profit)}
                      </span>
                    </td>
                    <td className="p-2.5 text-center no-print">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ type: "vehicle", id: v.vehicle_id, label: v.vehicle_no })}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="গাড়ি মুছুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. TAB 3: VEHICLE EXPENSES */}
      {activeTab === "expenses" && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="table-header-brand">
                  <th className="p-2.5">ভাউচার নং ও তারিখ</th>
                  <th className="p-2.5">গাড়ি</th>
                  <th className="p-2.5">খরচের খাত</th>
                  <th className="p-2.5">ড্রাইভার / লোডার</th>
                  <th className="p-2.5">বিবরণ</th>
                  <th className="p-2.5 text-center">মাধ্যম</th>
                  <th className="p-2.5 text-right">টাকা</th>
                  <th className="p-2.5 text-center no-print">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400 font-bold">
                      কোনো গাড়ির খরচ রেকর্ড করা হয়নি।
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((ex) => (
                    <tr key={ex.id} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/50">
                      <td className="p-2.5 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#1e3a5f] dark:text-sky-300">{ex.expense_no}</div>
                        <div className="text-[11px] text-slate-500">{formatBdDate(ex.date)}</div>
                      </td>
                      <td className="p-2.5 font-bold">{ex.vehicle_no}</td>
                      <td className="p-2.5">
                        <span className="px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-bold text-[11px]">
                          {EXPENSE_CAT_LABELS[ex.expense_category] || ex.expense_category}
                        </span>
                      </td>
                      <td className="p-2.5">{ex.staff_name || "—"}</td>
                      <td className="p-2.5 text-slate-600 dark:text-slate-300">{ex.note || "—"}</td>
                      <td className="p-2.5 text-center font-semibold">{ex.payment_method}</td>
                      <td className="p-2.5 text-right font-mono font-black text-rose-600">
                        {formatBdCurrency(ex.amount)}
                      </td>
                      <td className="p-2.5 text-center no-print">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ type: "expense", id: ex.id, label: ex.expense_no })}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 7. TAB 4: DRIVERS & LOADERS (With Individual Dynamic Bills & Expenses!) */}
      {activeTab === "staff" && (
        <div className="space-y-3">
          <div className="no-print flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#111827] p-3 rounded-2xl border border-[#d6d0c4] dark:border-[#263449]">
            <div className="flex items-center gap-1.5">
              {[
                { id: "ALL", label: `সকল স্টাফ (${staff.length})` },
                { id: "DRIVER", label: `ড্রাইভার (${staff.filter((x) => x.staff_role === "DRIVER").length})` },
                { id: "LOADER", label: `লোডার / লেবার (${staff.filter((x) => x.staff_role !== "DRIVER").length})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStaffRoleFilter(pill.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                    staffRoleFilter === pill.id
                      ? "bg-[#1e3a5f] text-white shadow-xs"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-semibold text-slate-500">
              যেকোনো ড্রাইভার বা লোডারের &ldquo;বিস্তারিত হিসাব&rdquo; বাটনে ক্লিক করে আলাদা বিল ও খরচ দেখুন
            </span>
          </div>

          <div className="bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="table-header-brand">
                    <th className="p-2.5">নাম ও মোবাইল</th>
                    <th className="p-2.5 text-center">পদবী / ভূমিকা</th>
                    <th className="p-2.5 text-center">মোট ট্রিপ</th>
                    <th className="p-2.5 text-right">ট্রিপ বিল (ভাতা / লোডিং)</th>
                    <th className="p-2.5 text-right">বেতন ও আলাদা খরচ</th>
                    <th className="p-2.5 text-right">সর্বমোট বিল ও খরচ</th>
                    <th className="p-2.5 text-center no-print">বিস্তারিত / অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {staff
                    .filter((s) =>
                      staffRoleFilter === "ALL"
                        ? true
                        : staffRoleFilter === "DRIVER"
                        ? s.staff_role === "DRIVER"
                        : s.staff_role !== "DRIVER"
                    )
                    .map((s) => (
                      <tr key={s.id} className="hover:bg-sky-50/40 dark:hover:bg-slate-800/50">
                        <td className="p-2.5">
                          <div className="font-bold text-slate-800 dark:text-white">{s.name}</div>
                          <div className="text-[11px] font-mono text-slate-500">{s.mobile}</div>
                          {s.license_no && <div className="text-[10px] text-slate-400">লাইসেন্স: {s.license_no}</div>}
                        </td>
                        <td className="p-2.5 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              s.staff_role === "DRIVER"
                                ? "bg-sky-100 text-[#1e3a5f]"
                                : s.staff_role === "LOADER"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {s.staff_role === "DRIVER" ? "ড্রাইভার" : s.staff_role === "LOADER" ? "লোডার / লেবার" : "হেল্পার"}
                          </span>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            বেতন: {formatBdCurrency(s.monthly_salary)} • ট্রিপ: {formatBdCurrency(s.per_trip_rate)}
                          </div>
                        </td>
                        <td className="p-2.5 text-center font-black text-[#1e3a5f] dark:text-amber-300">
                          {s.trip_count} টি
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold text-[#1e3a5f] dark:text-sky-300">
                          {formatBdCurrency(s.trip_bill_total || 0)}
                          {s.staff_role === "DRIVER" && (s.trip_fuel_and_toll || 0) > 0 && (
                            <div className="text-[10px] text-slate-400 font-normal">
                              তেল/টোল: {formatBdCurrency(s.trip_fuel_and_toll || 0)}
                            </div>
                          )}
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold text-amber-700 dark:text-amber-400">
                          {formatBdCurrency(s.expense_bill_total || 0)}
                        </td>
                        <td className="p-2.5 text-right font-mono font-black text-rose-700 dark:text-rose-400">
                          {formatBdCurrency(s.grand_total_bill || 0)}
                        </td>
                        <td className="p-2.5 text-center no-print">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedStaffDetail(s)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#1e3a5f] hover:bg-[#132642] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shadow-xs"
                            >
                              <Eye className="w-3.5 h-3.5 text-amber-300" />
                              <span>বিস্তারিত হিসাব</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ type: "staff", id: s.id, label: s.name })}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="মুছুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 8. TAB 5: SEPARATE TRANSPORT PARTY ACCOUNTS (CUSTOMER / SUPPLIER) */}
      {activeTab === "parties" && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-[#d6d0c4] dark:border-[#263449] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="table-header-brand">
                  <th className="p-2.5">পার্টির নাম ও মোবাইল</th>
                  <th className="p-2.5 text-center">ধরন</th>
                  <th className="p-2.5 text-center">মোট ট্রিপ</th>
                  <th className="p-2.5 text-right">কাস্টমার প্রদেয় ভাড়া</th>
                  <th className="p-2.5 text-right">অফিস বহন ভাড়া</th>
                  <th className="p-2.5 text-right">মোট ভাড়া</th>
                  <th className="p-2.5 text-right">আদায়</th>
                  <th className="p-2.5 text-right">বকেয়া</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {partySummary.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400 font-bold">
                      কোনো পরিবহন পার্টির হিসাব এখনো তৈরি হয়নি।
                    </td>
                  </tr>
                ) : (
                  partySummary.map((p) => (
                    <tr key={p.party_key} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/50">
                      <td className="p-2.5">
                        <div className="font-bold text-slate-800 dark:text-white">{p.party_name}</div>
                        {p.mobile && <div className="text-[11px] font-mono text-slate-400">{p.mobile}</div>}
                      </td>
                      <td className="p-2.5 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                          {p.party_type === "CUSTOMER"
                            ? "কাস্টমার"
                            : p.party_type === "SUPPLIER"
                            ? "সরবরাহকারী"
                            : "অন্যান্য"}
                        </span>
                      </td>
                      <td className="p-2.5 text-center font-bold">{p.trip_count}</td>
                      <td className="p-2.5 text-right font-mono">{formatBdCurrency(p.customer_charge)}</td>
                      <td className="p-2.5 text-right font-mono text-amber-700">{formatBdCurrency(p.office_charge)}</td>
                      <td className="p-2.5 text-right font-mono font-bold">{formatBdCurrency(p.total_charge)}</td>
                      <td className="p-2.5 text-right font-mono text-[#1e3a5f] font-bold">{formatBdCurrency(p.collected_amount)}</td>
                      <td className="p-2.5 text-right font-mono text-rose-600 font-black">{formatBdCurrency(p.due_amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </div>

      {/* ==================== MODAL: NEW TRIP / DELIVERY ==================== */}
      {isTripModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-2xl shadow-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden max-h-[92vh] flex flex-col">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-amber-300" />
                <h3 className="text-sm font-black m-0">নতুন ট্রিপ ও ডেলিভারি এন্ট্রি</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTripModalOpen(false)}
                className="w-7 h-7 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTrip} className="p-5 overflow-y-auto overflow-x-hidden space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">তারিখ *</label>
                  <CustomDatePicker value={tripForm.trip_date} onChange={(v) => setTripForm((p) => ({ ...p, trip_date: v }))} />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold mb-1">
                    কোন গাড়ি * <span className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">(একাধিক গাড়ি যোগ করা যাবে)</span>
                  </label>
                  <CustomSelect
                    value=""
                    onChange={handleAddTripVehicle}
                    options={vehicles.map((v) => ({ value: String(v.id), label: v.vehicle_no, subLabel: v.vehicle_name }))}
                    placeholder="+ গাড়ি বাছুন (২-৩টি গাড়িও যোগ করা যাবে)..."
                    searchThreshold={5}
                  />
                  {tripForm.selected_vehicles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {tripForm.selected_vehicles.map((vh, idx) => (
                        <span
                          key={`${vh.id}-${idx}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#132642] text-white text-[10.5px] font-bold"
                        >
                          <Truck className="w-3 h-3 text-amber-300 shrink-0" />
                          <span>
                            {vh.vehicle_no} ({vh.vehicle_name})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setTripForm((p) => {
                                const next = p.selected_vehicles.filter((_, i) => i !== idx);
                                return {
                                  ...p,
                                  selected_vehicles: next,
                                  vehicle_id: String(next[0]?.id || ""),
                                };
                              })
                            }
                            className="hover:text-amber-300 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Multiple Drivers & Multiple Loaders Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50">
                <div>
                  <label className="block font-bold mb-1 text-[#1e3a5f] dark:text-sky-300">
                    কোন ড্রাইভার (একাধিক যোগ করা যাবে)
                  </label>
                  <CustomSelect
                    value=""
                    onChange={handleAddTripDriver}
                    options={drivers.map((d) => ({ value: String(d.id), label: d.name, subLabel: d.mobile }))}
                    placeholder="+ ড্রাইভার বাছুন..."
                    searchThreshold={5}
                  />
                  {tripForm.selected_drivers.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {tripForm.selected_drivers.map((dr, idx) => (
                        <span
                          key={`${dr.id}-${idx}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1e3a5f] text-white text-[10.5px] font-bold"
                        >
                          <span>
                            {dr.name}
                            {dr.mobile ? ` (${dr.mobile})` : ""}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setTripForm((p) => {
                                const next = p.selected_drivers.filter((_, i) => i !== idx);
                                return {
                                  ...p,
                                  selected_drivers: next,
                                  driver_id: String(next[0]?.id || ""),
                                  driver_name: next.map((x) => x.name).join(", "),
                                };
                              })
                            }
                            className="hover:text-amber-300 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-bold mb-1 text-amber-900 dark:text-amber-300">
                    কে মাল গাড়িতে উঠিয়েছে / লোডার (একাধিক)
                  </label>
                  <CustomSelect
                    value=""
                    onChange={handleAddTripLoader}
                    options={loaders.map((l) => ({ value: String(l.id), label: l.name, subLabel: l.mobile }))}
                    placeholder="+ লোডার বাছুন..."
                    searchThreshold={5}
                  />
                  {tripForm.selected_loaders.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {tripForm.selected_loaders.map((ld, idx) => (
                        <span
                          key={`${ld.id}-${idx}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-600 text-white text-[10.5px] font-bold"
                        >
                          <span>{ld.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setTripForm((p) => ({
                                ...p,
                                selected_loaders: p.selected_loaders.filter((_, i) => i !== idx),
                              }))
                            }
                            className="hover:text-amber-200 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <input
                    type="text"
                    value={tripForm.loader_names}
                    onChange={(e) => setTripForm((p) => ({ ...p, loader_names: e.target.value }))}
                    placeholder="অতিরিক্ত লোডার নাম (ঐচ্ছিক, কমা দিয়ে)"
                    className="w-full h-[34px] px-2.5 mt-1.5 rounded-lg bg-white dark:bg-slate-900 border border-[#d6d0c4] dark:border-[#263449] text-[11px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">কোথায় যাবে (গন্তব্য) *</label>
                  <input
                    type="text"
                    required
                    value={tripForm.destination}
                    onChange={(e) => setTripForm((p) => ({ ...p, destination: e.target.value }))}
                    placeholder="যেমন: যশোর / সরদারপাড়া / পাবনা"
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">মালামালের ধরন</label>
                  <CustomSelect
                    value={tripForm.cargo_type}
                    onChange={(v) => setTripForm((p) => ({ ...p, cargo_type: String(v) }))}
                    options={Object.entries(CARGO_LABELS).map(([value, label]) => ({ value, label }))}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">মালামালের বিবরণ</label>
                  <input
                    type="text"
                    value={tripForm.cargo_summary}
                    onChange={(e) => setTripForm((p) => ({ ...p, cargo_summary: e.target.value }))}
                    placeholder="যেমন: ৫০ বস্তা লেয়ার ফিড"
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              {/* Separate Transport Party (Customer / Supplier / Internal / External) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">পার্টির ধরন (আলাদা পরিবহন হিসাব)</label>
                  <CustomSelect
                    value={tripForm.party_type}
                    onChange={(v) => setTripForm((p) => ({ ...p, party_type: v as any }))}
                    options={[
                      { value: "CUSTOMER", label: "কাস্টমার (Customer)" },
                      { value: "SUPPLIER", label: "সরবরাহকারী (Supplier)" },
                      { value: "INTERNAL", label: "নিজস্ব খামার / অফিস" },
                      { value: "EXTERNAL", label: "বহিরাগত ভাড়াটিয়া" },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">পার্টি নির্বাচন / নাম</label>
                  {tripForm.party_type === "CUSTOMER" ? (
                    <CustomSelect
                      value={tripForm.customer_id}
                      onChange={(v) => {
                        const c = customers.find((x) => String(x.id) === String(v));
                        setTripForm((p) => ({
                          ...p,
                          customer_id: String(v),
                          party_name: c?.name || "",
                          destination: p.destination || c?.address || "",
                        }));
                      }}
                      options={customers.map((c) => ({ value: String(c.id), label: c.name, subLabel: c.mobile }))}
                      placeholder="কাস্টমার নির্বাচন করুন"
                    />
                  ) : tripForm.party_type === "SUPPLIER" ? (
                    <CustomSelect
                      value={tripForm.supplier_id}
                      onChange={(v) => {
                        const s = suppliers.find((x) => String(x.id) === String(v));
                        setTripForm((p) => ({ ...p, supplier_id: String(v), party_name: s?.name || "" }));
                      }}
                      options={suppliers.map((s) => ({ value: String(s.id), label: s.name, subLabel: s.company }))}
                      placeholder="সরবরাহকারী নির্বাচন করুন"
                    />
                  ) : (
                    <input
                      type="text"
                      value={tripForm.party_name}
                      onChange={(e) => setTripForm((p) => ({ ...p, party_name: e.target.value }))}
                      placeholder="পার্টির নাম লিখুন"
                      className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900"
                    />
                  )}
                </div>
              </div>

              {/* Delivery Charge & Who Pays (Customer vs Office) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-[#d6d0c4] dark:border-[#263449]">
                <div>
                  <label className="block font-bold mb-1">মোট গাড়ি ভাড়া / চার্জ (৳) *</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={tripForm.delivery_charge}
                    onChange={(e) => setTripForm((p) => ({ ...p, delivery_charge: e.target.value }))}
                    placeholder="যেমন: 1500"
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">ভাড়া কে দিবে? *</label>
                  <CustomSelect
                    value={tripForm.charge_paid_by}
                    onChange={(v) => setTripForm((p) => ({ ...p, charge_paid_by: v as any }))}
                    options={[
                      { value: "CUSTOMER", label: "কাস্টমার দিবে" },
                      { value: "OFFICE", label: "অফিস হতে কর্তন (অফিস দিবে)" },
                      { value: "SUPPLIER", label: "সরবরাহকারী দিবে" },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">নগদ ভাড়া আদায় (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    disabled={tripForm.charge_paid_by === "OFFICE"}
                    value={tripForm.charge_paid_by === "OFFICE" ? tripForm.delivery_charge : tripForm.collected_amount}
                    onChange={(e) => setTripForm((p) => ({ ...p, collected_amount: e.target.value }))}
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Trip Direct Costs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">লোডিং খরচ (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={tripForm.loading_cost}
                    onChange={(e) => setTripForm((p) => ({ ...p, loading_cost: e.target.value }))}
                    className="w-full h-[38px] px-2.5 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">ড্রাইভার ভাতা (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={tripForm.driver_allowance}
                    onChange={(e) => setTripForm((p) => ({ ...p, driver_allowance: e.target.value }))}
                    className="w-full h-[38px] px-2.5 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">তেল / ডিজেল (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={tripForm.fuel_cost}
                    onChange={(e) => setTripForm((p) => ({ ...p, fuel_cost: e.target.value }))}
                    className="w-full h-[38px] px-2.5 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">টোল / অন্যান্য (৳)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={tripForm.toll_other_cost}
                    onChange={(e) => setTripForm((p) => ({ ...p, toll_other_cost: e.target.value }))}
                    className="w-full h-[38px] px-2.5 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
              </div>

              {/* Live Trip Profit Preview */}
              <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-slate-800 border border-sky-200 dark:border-slate-700 flex items-center justify-between text-xs font-bold">
                <span>আনুমানিক ট্রিপ নিট লাভ:</span>
                <span className="font-mono text-sm text-[#1e3a5f] dark:text-sky-400">
                  {formatBdCurrency(
                    Number(tripForm.delivery_charge || 0) -
                      (Number(tripForm.loading_cost || 0) +
                        Number(tripForm.driver_allowance || 0) +
                        Number(tripForm.fuel_cost || 0) +
                        Number(tripForm.toll_other_cost || 0))
                  )}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsTripModalOpen(false)}
                  className="h-[38px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-[38px] px-5 rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-amber-300" />}
                  <span>ট্রিপ সংরক্ষণ করুন</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: VEHICLE EXPENSE ==================== */}
      {isExpenseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-md shadow-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-black m-0">নতুন গাড়ির খরচ যুক্ত করুন</h3>
              <button type="button" onClick={() => setIsExpenseModalOpen(false)} className="w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveExpense} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">গাড়ি নির্বাচন *</label>
                <CustomSelect
                  value={expenseForm.vehicle_id}
                  onChange={(v) => setExpenseForm((p) => ({ ...p, vehicle_id: String(v) }))}
                  options={vehicles.map((v) => ({ value: String(v.id), label: v.vehicle_no, subLabel: v.vehicle_name }))}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">খরচের খাত *</label>
                  <CustomSelect
                    value={expenseForm.expense_category}
                    onChange={(v) => setExpenseForm((p) => ({ ...p, expense_category: String(v) }))}
                    options={Object.entries(EXPENSE_CAT_LABELS).map(([value, label]) => ({ value, label }))}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">তারিখ</label>
                  <CustomDatePicker value={expenseForm.date} onChange={(v) => setExpenseForm((p) => ({ ...p, date: v }))} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">টাকার পরিমাণ (৳) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm((p) => ({ ...p, amount: e.target.value }))}
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">পরিশোধ মাধ্যম</label>
                  <CustomSelect
                    value={expenseForm.payment_method}
                    onChange={(v) => setExpenseForm((p) => ({ ...p, payment_method: String(v) }))}
                    options={[
                      { value: "Cash", label: "নগদ (Cash)" },
                      { value: "bKash", label: "বিকাশ" },
                      { value: "Nagad", label: "নগদ MFS" },
                      { value: "Bank", label: "ব্যাংক" },
                    ]}
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">ড্রাইভার / লোডার (ঐচ্ছিক)</label>
                <CustomSelect
                  value={expenseForm.staff_id}
                  onChange={(v) => setExpenseForm((p) => ({ ...p, staff_id: String(v) }))}
                  options={[
                    { value: "", label: "কোনটিই নয়" },
                    ...staff.map((s) => ({ value: String(s.id), label: s.name, subLabel: s.staff_role })),
                  ]}
                />
              </div>
              <div>
                <label className="block font-bold mb-1">বিবরণ / নোট</label>
                <input
                  type="text"
                  value={expenseForm.note}
                  onChange={(e) => setExpenseForm((p) => ({ ...p, note: e.target.value }))}
                  placeholder="যেমন: ২০ লিটার ডিজেল / চাকা মেরামত"
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsExpenseModalOpen(false)} className="h-[38px] px-4 rounded-xl bg-red-600 text-white font-bold cursor-pointer">
                  বাতিল
                </button>
                <button type="submit" disabled={submitting} className="h-[38px] px-5 rounded-xl bg-[#1e3a5f] text-white font-bold cursor-pointer">
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: NEW VEHICLE ==================== */}
      {isVehicleModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-md shadow-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-black m-0">নতুন নিজস্ব গাড়ি যুক্ত করুন</h3>
              <button type="button" onClick={() => setIsVehicleModalOpen(false)} className="w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveVehicle} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">গাড়ির রেজিস্ট্রেশন নম্বর *</label>
                <input
                  type="text"
                  required
                  value={vehicleForm.vehicle_no}
                  onChange={(e) => setVehicleForm((p) => ({ ...p, vehicle_no: e.target.value }))}
                  placeholder="যেমন: পাবনা-ন-১১-৫৬৭৮"
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">গাড়ির নাম / মডেল *</label>
                <input
                  type="text"
                  required
                  value={vehicleForm.vehicle_name}
                  onChange={(e) => setVehicleForm((p) => ({ ...p, vehicle_name: e.target.value }))}
                  placeholder="যেমন: টাটা ১.৫ টন পিকআপ"
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">গাড়ির ধরন</label>
                  <CustomSelect
                    value={vehicleForm.vehicle_type}
                    onChange={(v) => setVehicleForm((p) => ({ ...p, vehicle_type: String(v) }))}
                    options={Object.entries(VEHICLE_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">ধারণক্ষমতা</label>
                  <input
                    type="text"
                    value={vehicleForm.capacity_info}
                    onChange={(e) => setVehicleForm((p) => ({ ...p, capacity_info: e.target.value }))}
                    placeholder="যেমন: ৬০ বস্তা / ৩ টন"
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">নিয়মিত ড্রাইভার</label>
                <CustomSelect
                  value={vehicleForm.default_driver_id}
                  onChange={(v) => setVehicleForm((p) => ({ ...p, default_driver_id: String(v) }))}
                  options={[
                    { value: "", label: "পরে নির্বাচন করবো" },
                    ...drivers.map((d) => ({ value: String(d.id), label: d.name, subLabel: d.mobile })),
                  ]}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsVehicleModalOpen(false)} className="h-[38px] px-4 rounded-xl bg-red-600 text-white font-bold cursor-pointer">
                  বাতিল
                </button>
                <button type="submit" disabled={submitting} className="h-[38px] px-5 rounded-xl bg-[#1e3a5f] text-white font-bold cursor-pointer">
                  গাড়ি যুক্ত করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: NEW DRIVER / LOADER ==================== */}
      {isStaffModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-md shadow-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-black m-0">নতুন ড্রাইভার / লোডার যুক্ত করুন</h3>
              <button type="button" onClick={() => setIsStaffModalOpen(false)} className="w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStaff} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">ভূমিকা *</label>
                  <CustomSelect
                    value={staffForm.staff_role}
                    onChange={(v) => setStaffForm((p) => ({ ...p, staff_role: v as any }))}
                    options={[
                      { value: "DRIVER", label: "ড্রাইভার (Driver)" },
                      { value: "LOADER", label: "লোডার / লেবার (Loader)" },
                      { value: "HELPER", label: "হেল্পার (Helper)" },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">মোবাইল নম্বর *</label>
                  <input
                    type="text"
                    required
                    value={staffForm.mobile}
                    onChange={(e) => setStaffForm((p) => ({ ...p, mobile: e.target.value }))}
                    placeholder="017XXXXXXXX"
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">পূর্ণ নাম *</label>
                <input
                  type="text"
                  required
                  value={staffForm.name}
                  onChange={(e) => setStaffForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="যেমন: মোঃ রফিকুল ইসলাম"
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">মাসিক বেতন (৳)</label>
                  <input
                    type="number"
                    min="0"
                    value={staffForm.monthly_salary}
                    onChange={(e) => setStaffForm((p) => ({ ...p, monthly_salary: e.target.value }))}
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">প্রতি ট্রিপ ভাতা (৳)</label>
                  <input
                    type="number"
                    min="0"
                    value={staffForm.per_trip_rate}
                    onChange={(e) => setStaffForm((p) => ({ ...p, per_trip_rate: e.target.value }))}
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">ড্রাইভিং লাইসেন্স নং</label>
                  <input
                    type="text"
                    value={staffForm.license_no}
                    onChange={(e) => setStaffForm((p) => ({ ...p, license_no: e.target.value }))}
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">ঠিকানা</label>
                  <input
                    type="text"
                    value={staffForm.address}
                    onChange={(e) => setStaffForm((p) => ({ ...p, address: e.target.value }))}
                    className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsStaffModalOpen(false)} className="h-[38px] px-4 rounded-xl bg-red-600 text-white font-bold cursor-pointer">
                  বাতিল
                </button>
                <button type="submit" disabled={submitting} className="h-[38px] px-5 rounded-xl bg-[#1e3a5f] text-white font-bold cursor-pointer">
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: EDIT TRIP FARE & COSTS ==================== */}
      {editingTrip && (() => {
        const previewFare = Number(editTripForm.delivery_charge || 0);
        const previewCost =
          Number(editTripForm.loading_cost || 0) +
          Number(editTripForm.driver_allowance || 0) +
          Number(editTripForm.fuel_cost || 0) +
          Number(editTripForm.toll_other_cost || 0);
        const previewProfit = previewFare - previewCost;
        const previewCollected =
          editTripForm.charge_paid_by === "OFFICE"
            ? previewFare
            : Math.min(previewFare, Math.max(0, Number(editTripForm.collected_amount || 0)));
        const previewDue = Math.max(0, previewFare - previewCollected);

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
            <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-xl shadow-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden max-h-[92vh] flex flex-col">
              <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between text-white">
                <div className="flex items-center gap-2">
                  <Edit2 className="w-4 h-4 text-amber-300" />
                  <div>
                    <h3 className="text-sm font-black m-0 text-white">
                      ট্রিপ ভাড়া ও খরচ সংশোধন — {editingTrip.trip_no}
                    </h3>
                    <p className="text-[10.5px] text-sky-100 m-0">
                      {editingTrip.vehicle_no} • {editingTrip.party_name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingTrip(null)}
                  className="w-7 h-7 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleUpdateTrip} className="p-5 overflow-y-auto overflow-x-hidden space-y-3.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold mb-1">কোথায় যাবে (গন্তব্য) *</label>
                    <input
                      type="text"
                      required
                      value={editTripForm.destination}
                      onChange={(e) => setEditTripForm((p) => ({ ...p, destination: e.target.value }))}
                      className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">লোডারদের নাম</label>
                    <input
                      type="text"
                      value={editTripForm.loader_names}
                      onChange={(e) => setEditTripForm((p) => ({ ...p, loader_names: e.target.value }))}
                      placeholder="কমা দিয়ে একাধিক নাম"
                      className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>

                {/* Fare & Payer */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-[#d6d0c4] dark:border-[#263449]">
                  <div>
                    <label className="block font-bold mb-1">মোট গাড়ি ভাড়া (৳) *</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={editTripForm.delivery_charge}
                      onChange={(e) => setEditTripForm((p) => ({ ...p, delivery_charge: e.target.value }))}
                      className="w-full h-[40px] px-3 rounded-xl border border-[#1e3a5f] bg-white dark:bg-slate-900 font-mono font-black text-[#1e3a5f] dark:text-sky-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">ভাড়া কে দিবে?</label>
                    <CustomSelect
                      value={editTripForm.charge_paid_by}
                      onChange={(v) => setEditTripForm((p) => ({ ...p, charge_paid_by: v as any }))}
                      options={[
                        { value: "CUSTOMER", label: "কাস্টমার দিবে" },
                        { value: "OFFICE", label: "অফিস হতে কর্তন" },
                        { value: "SUPPLIER", label: "সরবরাহকারী দিবে" },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">নগদ আদায় (৳)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      disabled={editTripForm.charge_paid_by === "OFFICE"}
                      value={
                        editTripForm.charge_paid_by === "OFFICE"
                          ? editTripForm.delivery_charge
                          : editTripForm.collected_amount
                      }
                      onChange={(e) => setEditTripForm((p) => ({ ...p, collected_amount: e.target.value }))}
                      className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono font-bold disabled:opacity-60"
                    />
                  </div>
                </div>

                {/* Trip Direct Costs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block font-bold mb-1">লোডিং খরচ (৳)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={editTripForm.loading_cost}
                      onChange={(e) => setEditTripForm((p) => ({ ...p, loading_cost: e.target.value }))}
                      className="w-full h-[38px] px-2.5 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">ড্রাইভার ভাতা (৳)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={editTripForm.driver_allowance}
                      onChange={(e) => setEditTripForm((p) => ({ ...p, driver_allowance: e.target.value }))}
                      className="w-full h-[38px] px-2.5 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">তেল খরচ (৳)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={editTripForm.fuel_cost}
                      onChange={(e) => setEditTripForm((p) => ({ ...p, fuel_cost: e.target.value }))}
                      className="w-full h-[38px] px-2.5 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">টোল / অন্যান্য (৳)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={editTripForm.toll_other_cost}
                      onChange={(e) => setEditTripForm((p) => ({ ...p, toll_other_cost: e.target.value }))}
                      className="w-full h-[38px] px-2.5 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900 font-mono font-bold"
                    />
                  </div>
                </div>

                {/* Live Trip Profit & Due Preview */}
                <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div>
                    <span className="block text-[10px] font-bold text-slate-500">মোট ভাড়া</span>
                    <strong className="font-mono text-xs text-[#1e3a5f] dark:text-sky-300">
                      {formatBdCurrency(previewFare)}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold text-slate-500">মোট ট্রিপ খরচ</span>
                    <strong className="font-mono text-xs text-rose-600">
                      {formatBdCurrency(previewCost)}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold text-slate-500">ট্রিপ লাভ</span>
                    <strong className={`font-mono text-xs ${previewProfit >= 0 ? "text-[#1e3a5f] dark:text-amber-300" : "text-rose-600"}`}>
                      {formatBdCurrency(previewProfit)}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold text-slate-500">বাকি ভাড়া</span>
                    <strong className="font-mono text-xs text-amber-700 dark:text-amber-300">
                      {formatBdCurrency(previewDue)}
                    </strong>
                  </div>
                </div>

                <div>
                  <label className="block font-bold mb-1">নোট (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    value={editTripForm.note}
                    onChange={(e) => setEditTripForm((p) => ({ ...p, note: e.target.value }))}
                    className="w-full h-[38px] px-3 rounded-xl border border-[#d6d0c4] dark:border-[#263449] bg-white dark:bg-slate-900"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setEditingTrip(null)}
                    className="h-[38px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-[38px] px-5 rounded-xl bg-[#1e3a5f] hover:bg-[#132642] text-white font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>হালনাগাদ করুন</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* ==================== MODAL: COLLECT TRANSPORT DUE ==================== */}
      {collectDueTrip && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white dark:bg-[#111827] rounded-2xl w-full max-w-sm shadow-2xl border border-[#d6d0c4] dark:border-[#263449] overflow-hidden">
            <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-black m-0">গাড়ি ভাড়ার বকেয়া আদায়</h3>
              <button type="button" onClick={() => setCollectDueTrip(null)} className="w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCollectDue} className="p-5 space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-slate-800 border border-amber-200 dark:border-slate-700">
                <div className="font-bold">{collectDueTrip.trip_no} • {collectDueTrip.party_name}</div>
                <div className="text-rose-600 font-black mt-1">বকেয়া ভাড়া: {formatBdCurrency(collectDueTrip.due_amount)}</div>
              </div>
              <div>
                <label className="block font-bold mb-1">আদায়ের পরিমাণ (৳)</label>
                <input
                  type="number"
                  required
                  min="1"
                  max={collectDueTrip.due_amount}
                  step="any"
                  value={collectDueAmount}
                  onChange={(e) => setCollectDueAmount(e.target.value)}
                  className="w-full h-[40px] px-3 rounded-xl border border-[#d6d0c4] font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">মাধ্যম</label>
                <CustomSelect
                  value={collectDueMethod}
                  onChange={(v) => setCollectDueMethod(String(v))}
                  options={[
                    { value: "Cash", label: "নগদ (Cash)" },
                    { value: "bKash", label: "বিকাশ" },
                    { value: "Nagad", label: "নগদ MFS" },
                    { value: "Bank", label: "ব্যাংক" },
                  ]}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCollectDueTrip(null)} className="h-[38px] px-4 rounded-xl bg-red-600 text-white font-bold cursor-pointer">
                  বাতিল
                </button>
                <button type="submit" disabled={submitting} className="h-[38px] px-5 rounded-xl bg-[#1e3a5f] text-white font-bold cursor-pointer">
                  আদায় নিশ্চিত করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DYNAMIC DRIVER / LOADER INDIVIDUAL BILL & EXPENSE DETAILS MODAL */}
      {selectedStaffDetail && (() => {
        const isDriver = selectedStaffDetail.staff_role === "DRIVER";
        const nameLower = selectedStaffDetail.name.trim().toLowerCase();
        const staffTrips = trips.filter((t) => {
          if (t.status === "CANCELLED") return false;
          if (isDriver) {
            const driverList = (t.driver_name || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
            return t.driver_id === selectedStaffDetail.id || driverList.includes(nameLower);
          }
          const loaderList = (t.loader_names || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
          return t.loader_id === selectedStaffDetail.id || loaderList.includes(nameLower);
        });
        const staffExpenses = expenses.filter((e) => e.staff_id === selectedStaffDetail.id);
        const totalTripBill = staffTrips.reduce((s, t) => s + (isDriver ? t.driver_allowance : t.loading_cost), 0);
        const totalFuelToll = staffTrips.reduce((s, t) => s + (isDriver ? t.fuel_cost + t.toll_other_cost : 0), 0);
        const totalExpBill = staffExpenses.reduce((s, e) => s + e.amount, 0);
        const grandTotal = totalTripBill + totalExpBill;

        const staffPrintSheet = (
          <div className="bg-white text-slate-900 space-y-4 text-xs flex flex-col justify-between print:min-h-[calc(297mm-16mm)]">
            <div className="space-y-4">
              {/* IH Poultry Feeds Letterhead */}
              <div className="border-b-2 border-[#1e3a5f] pb-2 mb-3 text-center space-y-0.5">
                <div className="flex justify-center">
                  <BrandPrintLogo size="lg" />
                </div>
                <p className="text-[10px] text-slate-600 m-0">{BRAND.ADDRESS_BN} • {BRAND.PHONES_COMBINED}</p>
                <div className="font-black text-[#1e3a5f] text-xs">
                  {isDriver ? "ড্রাইভার" : "লোডার"} বিল ও খরচের বিবরণী
                </div>
                <div className="flex justify-center gap-4 text-[10px]">
                  <span>নাম: <strong>{selectedStaffDetail.name}</strong> ({selectedStaffDetail.mobile})</span>
                  <span>তারিখ: {startDate || "সকল"} — {endDate || "আজ"}</span>
                </div>
              </div>

              {/* 4 Dynamic Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl print:rounded-none bg-sky-50/70 border border-[#1e3a5f]/20">
                  <div className="text-[10px] font-bold text-slate-500">মোট ট্রিপ সংখ্যা</div>
                  <div className="text-lg font-black text-[#1e3a5f] mt-0.5">{staffTrips.length} টি</div>
                </div>
                <div className="p-3 rounded-xl print:rounded-none bg-amber-50/70 border border-amber-300/60">
                  <div className="text-[10px] font-bold text-slate-500">
                    {isDriver ? "মোট ড্রাইভার ভাতা (ট্রিপ)" : "মোট লোডিং বিল (ট্রিপ)"}
                  </div>
                  <div className="text-lg font-black text-amber-800 mt-0.5">
                    {formatBdCurrency(totalTripBill)}
                  </div>
                </div>
                <div className="p-3 rounded-xl print:rounded-none bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500">বেতন / মজুরি ও আলাদা খরচ</div>
                  <div className="text-lg font-black text-[#1e3a5f] mt-0.5">
                    {formatBdCurrency(totalExpBill)}
                  </div>
                </div>
                <div className="p-3 rounded-xl print:rounded-none bg-[#1e3a5f] text-white">
                  <div className="text-[10px] font-bold text-amber-200">সর্বমোট বিল ও খরচ</div>
                  <div className="text-lg font-black text-white mt-0.5">{formatBdCurrency(grandTotal)}</div>
                  {isDriver && totalFuelToll > 0 && (
                    <div className="text-[9.5px] text-sky-200">ট্রিপ তেল/টোল: {formatBdCurrency(totalFuelToll)}</div>
                  )}
                </div>
              </div>

              {/* Table 1: Trip-wise Bill & Costs */}
              <div>
                <h4 className="text-xs font-black text-[#1e3a5f] mb-1.5">
                  ১. ট্রিপ ভিত্তিক {isDriver ? "ড্রাইভার ভাতা ও পথ খরচ" : "লোডিং বিল"} ({staffTrips.length} টি ট্রিপ)
                </h4>
                <div className="border border-slate-300 rounded-xl print:rounded-none overflow-x-auto print:overflow-visible">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="table-header-brand">
                        <th className="p-2">তারিখ ও ট্রিপ নং</th>
                        <th className="p-2">গাড়ি</th>
                        <th className="p-2">মালামাল ও গন্তব্য</th>
                        <th className="p-2 text-right">গাড়ি ভাড়া</th>
                        <th className="p-2 text-right">{isDriver ? "ড্রাইভার ভাতা" : "লোডিং বিল"}</th>
                        {isDriver && <th className="p-2 text-right">জ্বালানি ও টোল</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {staffTrips.length === 0 ? (
                        <tr>
                          <td colSpan={isDriver ? 6 : 5} className="p-5 text-center text-slate-400">
                            এই সময়ের মধ্যে কোনো ট্রিপ রেকর্ড নেই।
                          </td>
                        </tr>
                      ) : (
                        staffTrips.map((t) => (
                          <tr key={t.id}>
                            <td className="p-2 whitespace-nowrap">
                              <div className="font-mono font-bold text-[#1e3a5f]">{t.trip_no}</div>
                              <div className="text-[10px] text-slate-500">{formatBdDate(t.trip_date)}</div>
                            </td>
                            <td className="p-2 font-semibold">{t.vehicle_no}</td>
                            <td className="p-2">
                              <div className="font-bold">{t.cargo_summary || t.cargo_type}</div>
                              <div className="text-[10px] text-slate-500">গন্তব্য: {t.destination}</div>
                            </td>
                            <td className="p-2 text-right font-mono">{formatBdCurrency(t.delivery_charge)}</td>
                            <td className="p-2 text-right font-mono font-black text-[#1e3a5f]">
                              {formatBdCurrency(isDriver ? t.driver_allowance : t.loading_cost)}
                            </td>
                            {isDriver && (
                              <td className="p-2 text-right font-mono text-rose-600">
                                {formatBdCurrency(t.fuel_cost + t.toll_other_cost)}
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Table 2: Individual Salary, Wage & Other Expenses */}
              <div>
                <h4 className="text-xs font-black text-[#1e3a5f] mb-1.5">
                  ২. বেতন, মজুরি ও অন্যান্য আলাদা খরচ ({staffExpenses.length} টি ভাউচার)
                </h4>
                <div className="border border-slate-300 rounded-xl print:rounded-none overflow-x-auto print:overflow-visible">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="table-header-brand">
                        <th className="p-2">তারিখ ও ভাউচার</th>
                        <th className="p-2">খাত</th>
                        <th className="p-2">গাড়ি ও নোট</th>
                        <th className="p-2 text-center">মাধ্যম</th>
                        <th className="p-2 text-right">টাকা (৳)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {staffExpenses.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-5 text-center text-slate-400">
                            কোনো আলাদা বেতন/মজুরি/খরচ ভাউচার নেই।
                          </td>
                        </tr>
                      ) : (
                        staffExpenses.map((ex) => (
                          <tr key={ex.id}>
                            <td className="p-2 whitespace-nowrap">
                              <div className="font-mono font-bold">{ex.expense_no}</div>
                              <div className="text-[10px] text-slate-500">{formatBdDate(ex.date)}</div>
                            </td>
                            <td className="p-2 font-bold">{ex.expense_category}</td>
                            <td className="p-2">
                              <div className="font-semibold">{ex.vehicle_no}</div>
                              {ex.note && <div className="text-[10px] text-slate-500">{ex.note}</div>}
                            </td>
                            <td className="p-2 text-center font-bold">{ex.payment_method}</td>
                            <td className="p-2 text-right font-mono font-black text-rose-600">
                              {formatBdCurrency(ex.amount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Bottom Signatures */}
            <div className="mt-auto pt-8 break-inside-avoid space-y-2 hidden print:block">
              <div className="grid grid-cols-2 gap-10 pt-6 text-center text-[11px] font-bold text-[#1e3a5f]">
                <div className="border-t border-dotted border-slate-600 pt-1">
                  {isDriver ? "ড্রাইভারের স্বাক্ষর" : "লোডারের স্বাক্ষর"}
                </div>
                <div className="border-t border-dotted border-slate-600 pt-1">
                  অনুমোদনকারীর স্বাক্ষর
                </div>
              </div>
              <div className="text-center text-[9.5px] text-slate-500">
                © {new Date().getFullYear()} {BRAND.COPYRIGHT_OWNER} | Software By: {BRAND.SOFTWARE_BY}
              </div>
            </div>
          </div>
        );

        return (
          <>
            <div className="no-print fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
              <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] shadow-2xl border border-[#d6d0c4] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="modal-header-brand px-5 py-3.5 flex items-center justify-between gap-2 shrink-0">
                  <div>
                    <h3 className="text-sm font-black m-0 text-white">
                      {isDriver ? "ড্রাইভার" : "লোডার"} বিস্তারিত বিল ও খরচ হিসাব — {selectedStaffDetail.name}
                    </h3>
                    <p className="text-[11px] text-amber-200 m-0">
                      মোবাইল: {selectedStaffDetail.mobile} • মাসিক বেতন: {formatBdCurrency(selectedStaffDetail.monthly_salary)} • প্রতি ট্রিপ: {formatBdCurrency(selectedStaffDetail.per_trip_rate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const st = selectedStaffDetail;
                        setSelectedStaffDetail(null);
                        setExpenseForm((p) => ({
                          ...p,
                          vehicle_id: vehicles[0] ? String(vehicles[0].id) : "",
                          staff_id: String(st.id),
                          expense_category: st.staff_role === "DRIVER" ? "DRIVER_SALARY" : "LOADER_WAGE",
                          amount: "",
                          note: `${st.name} (${st.staff_role === "DRIVER" ? "ড্রাইভার" : "লোডার"}) বিল/মজুরি`,
                        }));
                        setIsExpenseModalOpen(true);
                      }}
                      className="h-8 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0f1f38] text-xs font-black flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>নতুন বিল / খরচ</span>
                    </button>
                    <SharePrintButton
                      title={`${selectedStaffDetail.name} (${isDriver ? "ড্রাইভার" : "লোডার"}) — বিল ও হিসাব`}
                      text={`${BRAND.NAME_BN}\n${isDriver ? "ড্রাইভার" : "লোডার"}: ${selectedStaffDetail.name}${selectedStaffDetail.mobile ? ` (${selectedStaffDetail.mobile})` : ""}\nতারিখ: ${startDate || "সকল"} — ${endDate || "আজ"}`}
                      label="শেয়ার"
                      variant="ghost"
                      size="sm"
                    />
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="h-8 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>প্রিন্ট</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedStaffDetail(null)}
                      className="w-7 h-7 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5">
                  {staffPrintSheet}
                </div>
              </div>
            </div>

            <PrintModalPortal isOpen={true}>{staffPrintSheet}</PrintModalPortal>
          </>
        );
      })()}

      {/* Delete Confirm Modal */}
      <DeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="রেকর্ড মুছে ফেলুন"
        itemName={deleteTarget?.label || ""}
        isLoading={submitting}
      />
    </div>
  );
}
