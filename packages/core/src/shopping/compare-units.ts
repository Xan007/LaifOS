import { getEffectivePrice } from "./index.ts";
import type { PriceBookEntry } from "../schemas/shopping.ts";
import type { CompareBaseUnit, CompareCandidate, CompareUnit, DealStatus } from "./compare.ts";

export const normName = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase().replace(/\s+/g, " ");

export const fmtCop = (n: number) => "$" + Math.round(n).toLocaleString("es-CO");

export const baseLabel = (u: CompareBaseUnit) =>
  u === "100g" ? "100 g" : u === "100ml" ? "100 ml" : u === "und" ? "und" : "paq";

export function normalizeToBase(
  quantity: number,
  unit: CompareUnit,
  packCount = 1,
): { baseUnit: CompareBaseUnit; baseAmount: number; gramsOrMl?: number } {
  const total = Math.max(0.0001, quantity * Math.max(1, packCount));
  if (unit === "kg") return { baseUnit: "100g", baseAmount: (total * 1000) / 100, gramsOrMl: total * 1000 };
  if (unit === "g") return { baseUnit: "100g", baseAmount: total / 100, gramsOrMl: total };
  if (unit === "l") return { baseUnit: "100ml", baseAmount: (total * 1000) / 100, gramsOrMl: total * 1000 };
  if (unit === "ml") return { baseUnit: "100ml", baseAmount: total / 100, gramsOrMl: total };
  if (unit === "und") return { baseUnit: "und", baseAmount: total };
  return { baseUnit: "paq", baseAmount: total };
}

export function entryPricePerBase(
  p: PriceBookEntry,
): { priceCop: number; baseUnit: CompareBaseUnit; pricePerBaseCop: number } | null {
  const eff = getEffectivePrice(p);
  if (eff.priceCop == null) return null;
  const qty = p.packageSize ?? 1;
  const { baseUnit, baseAmount } = normalizeToBase(qty, p.unit, 1);
  return {
    priceCop: eff.priceCop,
    baseUnit,
    pricePerBaseCop: Math.round(eff.priceCop / baseAmount),
  };
}

export function findMatchingBookEntry(c: CompareCandidate, book: PriceBookEntry[]): PriceBookEntry | undefined {
  if (c.priceBookId) {
    const byId = book.find((p) => p.id === c.priceBookId);
    if (byId) return byId;
  }
  if (c.ean) {
    const byEan = book.find((p) => p.ean === c.ean);
    if (byEan) return byEan;
  }
  if (c.label?.trim()) {
    const target = normName(c.label);
    return book.find((p) => {
      const pn = normName(p.name);
      return pn === target || pn.includes(target) || target.includes(pn);
    });
  }
  return undefined;
}

export function evaluateDealStatus(pricePerBaseCop: number, habitualPerBase?: number): DealStatus {
  if (!habitualPerBase || habitualPerBase <= 0) return "unknown";
  const ratio = (pricePerBaseCop - habitualPerBase) / habitualPerBase;
  if (ratio <= -0.1) return "good_deal";
  if (ratio >= 0.12) return "expensive";
  return "fair";
}
