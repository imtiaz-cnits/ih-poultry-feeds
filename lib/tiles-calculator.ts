/**
 * Quantity & Unit Formatting Helpers for IH Poultry Feeds (মেসার্স ইমাম হাসমী)
 * (Retains exported symbol names for backward compatibility without tiles-specific formatting.)
 */

export interface TileSizeOption {
  label: string;
  value: string;
  defaultSqftPerBox?: number;
  defaultPcsPerBox?: number;
}

export const POPULAR_TILE_SIZES: TileSizeOption[] = [];
export const TILE_GRADES: Array<{ label: string; value: string; badgeColor: string }> = [];
export const SURFACE_FINISHES: string[] = [];

export function parseTileDimension(_sizeStr: string): { width: number; height: number } | null {
  return null;
}

export function autoCalculateSqftPerBox(_sizeStr: string, _pcsPerBox: number): number | null {
  return null;
}

export function calculateTileCoverage(_sqftNeeded: number, _sqftPerBox: number) {
  return {
    boxesExact: 0,
    recommendedBoxes: 0,
    totalSqftSupplied: 0,
    extraSqft: 0,
  };
}

export function calculateSqftFromBoxes(_boxes: number, _sqftPerBox: number): number {
  return 0;
}

export function calculateRatePerSqft(_boxPrice: number, _sqftPerBox: number): number {
  return 0;
}

export function calculateBoxPrice(_ratePerSqft: number, _sqftPerBox: number): number {
  return 0;
}

export function getTilePcsPerBox(_pcsPerBox?: number | string | null, _tileSize?: string | null): number {
  return 0;
}

export function parseBoxAndPcs(
  qty: number | string | null | undefined,
  _pcsPerBox?: number | string | null,
  _tileSize?: string | null
): { fullBoxes: number; pcs: number; formatted: string } {
  const numQty = typeof qty === "number" ? qty : parseFloat(String(qty || 0));
  if (isNaN(numQty) || numQty <= 0) {
    return { fullBoxes: 0, pcs: 0, formatted: "0" };
  }
  const clean = Number.isInteger(numQty) ? String(numQty) : Number(numQty.toFixed(2)).toString();
  return { fullBoxes: Math.floor(numQty), pcs: 0, formatted: clean };
}

export function formatBoxAndPcs(
  qty: number | string | null | undefined,
  _pcsPerBox?: number | string | null,
  _tileSize?: string | null
): string {
  return parseBoxAndPcs(qty).formatted;
}

/**
 * Convert raw DB/API unit codes (e.g. "Bag", "Kg", "Maund", "বস্তা (Bag)")
 * into concise clean Bangla unit labels for invoices, memos, bills & tables.
 */
export function formatUnitBangla(unit?: string | null): string {
  const raw = String(unit || "").trim();
  if (!raw) return "পিস";
  const lower = raw.toLowerCase();

  if (lower.includes("bag") || raw.includes("বস্তা") || lower.includes("sack")) {
    return "বস্তা";
  }
  if (lower.includes("maund") || lower === "mon" || lower.includes("mon") || raw.includes("মণ")) {
    return "মণ";
  }
  if (lower === "kg" || lower.includes("(kg)") || lower.startsWith("kg ") || raw.includes("কেজি")) {
    return "কেজি";
  }
  if (lower === "gm" || lower.includes("gram") || raw.includes("গ্রাম")) {
    return "গ্রাম";
  }
  if (lower.includes("tray") || lower.includes("khacha") || raw.includes("খাঁচা") || raw.includes("ট্রে")) {
    return "খাঁচা";
  }
  if (lower.includes("hali") || raw.includes("হালি")) {
    return "হালি";
  }
  if (lower.includes("dozen") || raw.includes("ডজন")) {
    return "ডজন";
  }
  if (lower.includes("bottle") || raw.includes("বোতল")) {
    return "বোতল";
  }
  if (lower.includes("liter") || lower.includes("litre") || lower === "ltr" || raw.includes("লিটার")) {
    return "লিটার";
  }
  if (lower.includes("box") || raw.includes("বক্স")) {
    return "বক্স";
  }
  if (lower.includes("packet") || lower.includes("pkt") || raw.includes("প্যাকেট")) {
    return "প্যাকেট";
  }
  if (lower.includes("ton") || raw.includes("টন")) {
    return "টন";
  }
  if (lower.includes("bird") || raw === "টি") {
    return "টি";
  }
  if (lower.includes("piece") || lower === "pcs" || lower.includes("(pcs)") || raw.includes("পিস")) {
    return "পিস";
  }

  // Strip English parenthetical fallback like "অন্যান্য (Other)"
  const clean = raw.replace(/\s*\([^)]*\)\s*/g, "").trim();
  return clean || raw;
}

export function formatTileOrItemQty(
  qty: number | string | null | undefined,
  item?: {
    unit?: string | null;
    product_name?: string | null;
    [key: string]: any;
  } | null
): string {
  const numQty = typeof qty === "number" ? qty : parseFloat(String(qty || 0));
  const unitLabel = formatUnitBangla(item?.unit);
  if (isNaN(numQty) || numQty <= 0) {
    return `0 ${unitLabel}`;
  }
  const clean = Number.isInteger(numQty) ? String(numQty) : Number(numQty.toFixed(2)).toString();
  return `${clean} ${unitLabel}`;
}

export function calculateFromPcs(_pcsCount: number, _pcsPerBox: number, _sqftPerBox: number) {
  return {
    totalBoxes: 0,
    fullBoxes: 0,
    remainingPcs: 0,
    totalSqft: 0,
    formattedText: "0",
  };
}

export function formatOrderQty(
  details?: Array<{
    quantity?: number | string | null;
    unit?: string | null;
    [key: string]: any;
  }> | null,
  fallbackQty?: number | string | null,
  _hasTilesFlag?: boolean
): string {
  if (!details || details.length === 0) {
    const n = Number(fallbackQty ?? 0);
    return `${Number.isInteger(n) ? n : Number(n.toFixed(2))} আইটেম`;
  }
  if (details.length === 1) {
    return formatTileOrItemQty(details[0].quantity, details[0]);
  }
  const totalQty = details.reduce((sum, it) => sum + (parseFloat(String(it.quantity || 0)) || 0), 0);
  const cleanQty = fallbackQty !== undefined && fallbackQty !== null ? Number(fallbackQty) : totalQty;
  return `${Number.isInteger(cleanQty) ? cleanQty : Number(cleanQty.toFixed(2))} আইটেম`;
}
