import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export interface StockSourceMeta {
  source_type: "EGG" | "CHICKEN" | "FEED" | "CORN" | "PRODUCT" | "PUBLIC";
  source_id: number;
  egg_grade?: string;
  bag_weight_kg?: number;
  target_type?: "POULTRY" | "FISH";
}

export interface CartItem {
  cart_key?: string;
  product_id: number;
  product_name: string;
  barcode: string;
  cost_price: number;
  selling_price: number;
  base_price?: number;
  base_unit?: string;
  quantity: number;
  extra_qty?: number;
  total_pieces?: number;
  display_label?: string;
  is_public_item?: boolean;
  stock: number;
  unit: string;
  selected_unit?: string;
  weight_kg?: number;
  weight_gram?: number;
  size_tag?: string;
  category?: string | null;
  line_discount?: number;
  manual_line_total?: number | null;
  is_cash_only?: boolean;
  stock_source?: StockSourceMeta | null;
}

export interface Customer {
  id: number;
  customer_id: string;
  customer_name: string;
  mobile: string;
  address_details?: string | null;
  previous_due_amount: number;
  customer_status?: "ACTIVE" | "CLOSED" | "PUBLIC" | string;
  is_public?: boolean;
  credit_limit?: number;
}

export interface DispatchVehicleChip {
  id: number;
  vehicle_no: string;
  vehicle_name: string;
}

export interface DispatchDriverChip {
  id?: number | null;
  name: string;
  mobile?: string;
}

export interface DispatchLoaderChip {
  id?: number | null;
  name: string;
}

export interface DispatchRow {
  row_id: string;
  vehicle_id: string;
  vehicles: DispatchVehicleChip[];
  drivers: DispatchDriverChip[];
  loaders: DispatchLoaderChip[];
  destination: string;
  delivery_charge: string;
  loading_cost: string;
  driver_allowance: string;
  fuel_cost: string;
}

export interface SavedDraft {
  id: string;
  label: string;
  savedAt: string;
  cart: CartItem[];
  selectedCustomer: Customer | null;
  discount: number;
  discountType: "flat" | "percent";
  deliveryCharge: number;
  deliveryChargePayer: "CUSTOMER" | "OFFICE";
  paidAmount: number;
  paymentMethod: string;
  orderNote: string;
  dispatchRows: DispatchRow[];
  totalAmount: number;
}

export function createEmptyDispatchRow(destination = ""): DispatchRow {
  return {
    row_id: `DSP-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    vehicle_id: "",
    vehicles: [],
    drivers: [],
    loaders: [],
    destination,
    delivery_charge: "",
    loading_cost: "0",
    driver_allowance: "0",
    fuel_cost: "0",
  };
}

function getItemKey(item: { cart_key?: string; product_id: number }): string {
  return item.cart_key || String(item.product_id);
}

interface PosState {
  _hasHydrated: boolean;
  cart: CartItem[];
  selectedCustomer: Customer | null;
  discount: number;
  discountType: "flat" | "percent";
  deliveryCharge: number;
  deliveryChargePayer: "CUSTOMER" | "OFFICE";
  returnAdjustment: number;
  exchangeType: "NONE" | "EGGS" | "FEED" | "BAGS" | "CUSTOM";
  exchangeEggQty: number;
  exchangeEggRate: number;
  exchangeNote: string;
  paidAmount: number;
  paymentMethod: string;
  paymentAccount: string;
  transactionId: string;
  orderNote: string;
  dispatchRows: DispatchRow[];
  drafts: SavedDraft[];

  setHasHydrated: (v: boolean) => void;
  addItem: (item: Omit<CartItem, "quantity">, qty?: number) => void;
  updateQty: (idOrKey: number | string, qty: number) => void;
  updatePrice: (idOrKey: number | string, price: number) => void;
  updateLineDiscount: (idOrKey: number | string, discount: number) => void;
  updateUnit: (idOrKey: number | string, unit: string) => void;
  updateUnitSelection: (
    idOrKey: number | string,
    data: {
      quantity: number;
      selected_unit?: string;
      weight_kg?: number;
      weight_gram?: number;
      price?: number;
    }
  ) => void;
  removeItem: (idOrKey: number | string) => void;
  clearCart: () => void;

  setCustomer: (customer: Customer | null) => void;
  setDiscount: (val: number) => void;
  setDiscountType: (type: "flat" | "percent") => void;
  setDeliveryCharge: (val: number) => void;
  setDeliveryChargePayer: (payer: "CUSTOMER" | "OFFICE") => void;
  setReturnAdjustment: (val: number) => void;
  setExchangeData: (data: {
    type: "NONE" | "EGGS" | "FEED" | "BAGS" | "CUSTOM";
    amount: number;
    eggQty?: number;
    eggRate?: number;
    note?: string;
  }) => void;
  setPaidAmount: (val: number) => void;
  setPaymentMethod: (method: string) => void;
  setPaymentAccount: (account: string) => void;
  setTransactionId: (id: string) => void;
  setOrderNote: (note: string) => void;

  setDispatchRows: (rows: DispatchRow[]) => void;
  addDispatchRow: (destination?: string) => void;
  updateDispatchRow: (rowId: string, patch: Partial<DispatchRow>) => void;
  removeDispatchRow: (rowId: string) => void;
  resetDispatchRows: (destination?: string) => void;

  saveDraft: (customLabel?: string) => SavedDraft | null;
  loadDraft: (draftId: string) => boolean;
  deleteDraft: (draftId: string) => void;
  clearAllDrafts: () => void;

  getSubTotal: () => number;
  getCalculatedDiscount: () => number;
  getCustomerDeliveryCharge: () => number;
  getGrandTotal: () => number;
  getDueAmount: () => number;
  getTotalDueWithPrevious: () => number;
}

export const usePosStore = create<PosState>()(
  persist(
    (set, get) => ({
      _hasHydrated: false,
      cart: [],
      selectedCustomer: null,
      discount: 0,
      discountType: "flat",
      deliveryCharge: 0,
      deliveryChargePayer: "CUSTOMER",
      returnAdjustment: 0,
      exchangeType: "NONE",
      exchangeEggQty: 0,
      exchangeEggRate: 9.5,
      exchangeNote: "",
      paidAmount: 0,
      paymentMethod: "Cash",
      paymentAccount: "",
      transactionId: "",
      orderNote: "",
      dispatchRows: [createEmptyDispatchRow()],
      drafts: [],

      setHasHydrated: (v) => set({ _hasHydrated: v }),

      addItem: (product, qty = 1) => {
        const { cart } = get();
        const targetKey = getItemKey(product);
        const existingIndex = cart.findIndex((item) => getItemKey(item) === targetKey);

        if (existingIndex > -1 && !product.is_public_item) {
          const updated = [...cart];
          const prev = updated[existingIndex];
          const nextQty = Number((prev.quantity + qty).toFixed(4));
          const nextTotalPcs =
            prev.total_pieces !== undefined || product.total_pieces !== undefined
              ? (prev.total_pieces || 0) + (product.total_pieces || 0)
              : undefined;
          updated[existingIndex] = {
            ...prev,
            quantity: nextQty,
            total_pieces: nextTotalPcs,
            selling_price: product.selling_price,
            display_label: product.display_label || prev.display_label,
          };
          set({ cart: updated });
        } else {
          set({
            cart: [
              ...cart,
              {
                ...product,
                cart_key: targetKey,
                quantity: qty,
                base_price: product.base_price ?? product.selling_price,
                base_unit: product.base_unit ?? product.unit ?? "Piece",
                unit: product.unit || "Piece",
                selected_unit: product.unit || "Piece",
              },
            ],
          });
        }
      },

      updateQty: (idOrKey, qty) => {
        const { cart } = get();
        const keyStr = String(idOrKey);
        if (qty <= 0) {
          set({
            cart: cart.filter((i) => getItemKey(i) !== keyStr && String(i.product_id) !== keyStr),
          });
          return;
        }

        set({
          cart: cart.map((item) => {
            if (getItemKey(item) === keyStr || String(item.product_id) === keyStr) {
              return { ...item, quantity: qty, display_label: undefined };
            }
            return item;
          }),
        });
      },

      updatePrice: (idOrKey, price) => {
        const { cart } = get();
        const keyStr = String(idOrKey);
        set({
          cart: cart.map((item) => {
            if (getItemKey(item) === keyStr || String(item.product_id) === keyStr) {
              return { ...item, selling_price: Math.max(0, price) };
            }
            return item;
          }),
        });
      },

      updateLineDiscount: (idOrKey, lineDiscount) => {
        const { cart } = get();
        const keyStr = String(idOrKey);
        set({
          cart: cart.map((item) => {
            if (getItemKey(item) === keyStr || String(item.product_id) === keyStr) {
              const maxDiscount = item.selling_price * item.quantity;
              return { ...item, line_discount: Math.min(maxDiscount, Math.max(0, lineDiscount)) };
            }
            return item;
          }),
        });
      },

      updateUnit: (idOrKey, newUnit) => {
        const { cart } = get();
        const keyStr = String(idOrKey);
        set({
          cart: cart.map((item) => {
            if (getItemKey(item) === keyStr || String(item.product_id) === keyStr) {
              const base = item.base_price ?? item.selling_price;
              let newPrice = item.selling_price;
              const normUnit = (newUnit || "").toLowerCase();
              const cat = (item.category || "").toLowerCase();
              const name = (item.product_name || "").toLowerCase();
              const isEgg =
                item.stock_source?.source_type === "EGG" ||
                cat.includes("egg") ||
                cat.includes("ডিম") ||
                name.includes("egg") ||
                name.includes("ডিম");
              const isFeed =
                item.stock_source?.source_type === "FEED" ||
                cat.includes("feed") ||
                cat.includes("ফিড") ||
                name.includes("feed") ||
                name.includes("ফিড");

              if (isEgg) {
                if (normUnit.includes("hali") || normUnit.includes("হালি")) {
                  newPrice = Number((base * 4).toFixed(2));
                } else if (normUnit.includes("dozen") || normUnit.includes("dorjon") || normUnit.includes("ডজন")) {
                  newPrice = Number((base * 12).toFixed(2));
                } else if (normUnit.includes("tray") || normUnit.includes("khacha") || normUnit.includes("খাঁচা")) {
                  newPrice = Number((base * 30).toFixed(2));
                } else if (normUnit.includes("piece") || normUnit.includes("পিস") || normUnit.includes("pcs")) {
                  newPrice = Number(base.toFixed(2));
                }
              } else if (isFeed) {
                const bagWeight = item.stock_source?.bag_weight_kg || 50;
                if (normUnit === "kg" || normUnit === "কেজি") {
                  newPrice = Number((base / bagWeight).toFixed(2));
                } else if (normUnit === "maund" || normUnit === "mon" || normUnit === "মণ") {
                  newPrice = Number(((base / bagWeight) * 40).toFixed(2));
                } else {
                  newPrice = Number(base.toFixed(2));
                }
              }

              return {
                ...item,
                unit: newUnit,
                selected_unit: newUnit,
                selling_price: newPrice,
                base_price: base,
              };
            }
            return item;
          }),
        });
      },

      updateUnitSelection: (idOrKey, data) => {
        const { cart } = get();
        const keyStr = String(idOrKey);
        set({
          cart: cart.map((item) => {
            if (getItemKey(item) === keyStr || String(item.product_id) === keyStr) {
              const nextUnit = data.selected_unit || item.unit;
              return {
                ...item,
                quantity: data.quantity,
                unit: nextUnit,
                selected_unit: nextUnit,
                weight_kg: data.weight_kg ?? item.weight_kg,
                weight_gram: data.weight_gram ?? item.weight_gram,
                selling_price: data.price !== undefined ? data.price : item.selling_price,
              };
            }
            return item;
          }),
        });
      },

      removeItem: (idOrKey) => {
        const { cart } = get();
        const keyStr = String(idOrKey);
        set({
          cart: cart.filter((i) => getItemKey(i) !== keyStr && String(i.product_id) !== keyStr),
        });
      },

      clearCart: () => {
        const dest = get().selectedCustomer?.address_details || "";
        set({
          cart: [],
          discount: 0,
          discountType: "flat",
          deliveryCharge: 0,
          deliveryChargePayer: "CUSTOMER",
          returnAdjustment: 0,
          exchangeType: "NONE",
          exchangeEggQty: 0,
          exchangeEggRate: 9.5,
          exchangeNote: "",
          paidAmount: 0,
          paymentMethod: "Cash",
          transactionId: "",
          orderNote: "",
          dispatchRows: [createEmptyDispatchRow(dest)],
        });
      },

      setCustomer: (selectedCustomer) => set({ selectedCustomer }),
      setDiscount: (discount) => set({ discount }),
      setDiscountType: (discountType) => set({ discountType }),
      setDeliveryCharge: (deliveryCharge) => set({ deliveryCharge: Math.max(0, deliveryCharge) }),
      setDeliveryChargePayer: (deliveryChargePayer) => set({ deliveryChargePayer }),
      setReturnAdjustment: (returnAdjustment) => set({ returnAdjustment }),

      setExchangeData: (data) =>
        set({
          exchangeType: data.type,
          returnAdjustment: data.amount,
          exchangeEggQty: data.eggQty ?? 0,
          exchangeEggRate: data.eggRate ?? 9.5,
          exchangeNote: data.note ?? "",
        }),

      setPaidAmount: (paidAmount) => set({ paidAmount }),
      setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
      setPaymentAccount: (paymentAccount) => set({ paymentAccount }),
      setTransactionId: (transactionId) => set({ transactionId }),
      setOrderNote: (orderNote) => set({ orderNote }),

      setDispatchRows: (dispatchRows) =>
        set({ dispatchRows: dispatchRows.length > 0 ? dispatchRows : [createEmptyDispatchRow()] }),

      addDispatchRow: (destination = "") =>
        set((state) => ({
          dispatchRows: [...state.dispatchRows, createEmptyDispatchRow(destination)],
        })),

      updateDispatchRow: (rowId, patch) =>
        set((state) => ({
          dispatchRows: state.dispatchRows.map((row) =>
            row.row_id === rowId ? { ...row, ...patch } : row
          ),
        })),

      removeDispatchRow: (rowId) =>
        set((state) => {
          const next = state.dispatchRows.filter((r) => r.row_id !== rowId);
          return { dispatchRows: next.length > 0 ? next : [createEmptyDispatchRow()] };
        }),

      resetDispatchRows: (destination = "") =>
        set({ dispatchRows: [createEmptyDispatchRow(destination)] }),

      saveDraft: (customLabel) => {
        const s = get();
        if (s.cart.length === 0) return null;
        const totalAmt = s.getGrandTotal();
        const now = new Date();
        const timeStr = now.toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" });
        const draft: SavedDraft = {
          id: `DRF-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          label:
            customLabel?.trim() ||
            `${s.selectedCustomer?.customer_name || "খুচরা কাস্টমার"} (${s.cart.length} আইটেম • ${timeStr})`,
          savedAt: now.toISOString(),
          cart: JSON.parse(JSON.stringify(s.cart)),
          selectedCustomer: s.selectedCustomer ? { ...s.selectedCustomer } : null,
          discount: s.discount,
          discountType: s.discountType,
          deliveryCharge: s.deliveryCharge,
          deliveryChargePayer: s.deliveryChargePayer,
          paidAmount: s.paidAmount,
          paymentMethod: s.paymentMethod,
          orderNote: s.orderNote,
          dispatchRows: JSON.parse(JSON.stringify(s.dispatchRows)),
          totalAmount: totalAmt,
        };
        set({ drafts: [draft, ...s.drafts] });
        return draft;
      },

      loadDraft: (draftId) => {
        const s = get();
        const found = s.drafts.find((d) => d.id === draftId);
        if (!found) return false;
        set({
          cart: JSON.parse(JSON.stringify(found.cart)),
          selectedCustomer: found.selectedCustomer ? { ...found.selectedCustomer } : s.selectedCustomer,
          discount: found.discount,
          discountType: found.discountType,
          deliveryCharge: found.deliveryCharge,
          deliveryChargePayer: found.deliveryChargePayer,
          paidAmount: found.paidAmount,
          paymentMethod: found.paymentMethod,
          orderNote: found.orderNote,
          dispatchRows:
            found.dispatchRows && found.dispatchRows.length > 0
              ? JSON.parse(JSON.stringify(found.dispatchRows))
              : [createEmptyDispatchRow()],
        });
        return true;
      },

      deleteDraft: (draftId) =>
        set((state) => ({
          drafts: state.drafts.filter((d) => d.id !== draftId),
        })),

      clearAllDrafts: () => set({ drafts: [] }),

      getSubTotal: () => {
        return get().cart.reduce((sum, item) => sum + item.selling_price * item.quantity, 0);
      },

      getCalculatedDiscount: () => {
        const sub = get().getSubTotal();
        const { discount, discountType, cart } = get();
        const lineDiscounts = cart.reduce((sum, item) => sum + (item.line_discount || 0), 0);
        let overallDiscount = 0;
        if (discount > 0) {
          if (discountType === "percent") {
            overallDiscount = (sub * discount) / 100;
          } else {
            overallDiscount = discount;
          }
        }
        return Math.min(sub, lineDiscounts + overallDiscount);
      },

      getCustomerDeliveryCharge: () => {
        const { deliveryCharge, deliveryChargePayer } = get();
        return deliveryChargePayer === "OFFICE" ? 0 : Math.max(0, deliveryCharge);
      },

      getGrandTotal: () => {
        const sub = get().getSubTotal();
        const disc = get().getCalculatedDiscount();
        const custDelivery = get().getCustomerDeliveryCharge();
        const { returnAdjustment } = get();
        const grand = sub + custDelivery - (disc + returnAdjustment);
        return Math.max(0, grand);
      },

      getDueAmount: () => {
        const grand = get().getGrandTotal();
        const { paidAmount } = get();
        const remaining = grand - paidAmount;
        return Math.max(0, remaining);
      },

      getTotalDueWithPrevious: () => {
        const currentDue = get().getDueAmount();
        const prevDue = get().selectedCustomer?.previous_due_amount || 0;
        return currentDue + prevDue;
      },
    }),
    {
      name: "ih-poultry-sales-portal-v3",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        cart: state.cart,
        selectedCustomer: state.selectedCustomer,
        discount: state.discount,
        discountType: state.discountType,
        deliveryCharge: state.deliveryCharge,
        deliveryChargePayer: state.deliveryChargePayer,
        paidAmount: state.paidAmount,
        paymentMethod: state.paymentMethod,
        transactionId: state.transactionId,
        orderNote: state.orderNote,
        dispatchRows: state.dispatchRows,
        drafts: state.drafts,
      }),
      onRehydrateStorage: () => (state) => {
        if (state && Array.isArray(state.dispatchRows)) {
          state.setDispatchRows(
            state.dispatchRows.map((r) => ({
              ...r,
              vehicles: Array.isArray(r.vehicles) ? r.vehicles : [],
              drivers: Array.isArray(r.drivers) ? r.drivers : [],
              loaders: Array.isArray(r.loaders) ? r.loaders : [],
            }))
          );
        }
        state?.setHasHydrated(true);
      },
    }
  )
);
