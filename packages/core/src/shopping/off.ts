import type { ShoppingItem } from '../schemas/shopping.ts';

export type OffSodiumLevel = 'low' | 'medium' | 'high' | 'unknown';
export type OffParsedUnit = 'g' | 'kg' | 'ml' | 'l' | 'und';

export interface OffNutrition {
  sodiumMg?: number;
  proteinG?: number;
  sugarG?: number;
  saturatedFatG?: number;
  kcal?: number;
}

export interface OffProduct {
  code: string;
  name: string;
  brand?: string;
  quantityLabel?: string;
  packageSize?: number;
  unit?: OffParsedUnit;
  imageThumbUrl?: string;
  imageUrl?: string;
  novaGroup?: 1 | 2 | 3 | 4;
  nutriscore?: string;
  countryMatch: boolean;
  nutrition?: OffNutrition;
  ingredients?: string;
  sodiumVerdict?: OffSodiumLevel;
}

export interface OffSearchMeta {
  query: string;
  strategyUsed: string;
  cached: boolean;
  upstreamStatus?: number | 'timeout';
}

export interface OffSearchResponse {
  results: OffProduct[];
  items?: OffProduct[];
  degraded: boolean;
  reason?: string;
  upstreamStatus?: number | 'timeout';
  source?: 'cache' | 'search-a-licious' | 'legacy' | 'direct';
  meta?: OffSearchMeta;
}

/**
 * Colombia Ley 2120 sodium threshold (mg per 100g/100ml):
 * <= 120 mg low, >= 300 mg high, otherwise medium.
 */
export function sodiumVerdict(mgPer100g?: number): OffSodiumLevel {
  if (mgPer100g == null || !Number.isFinite(mgPer100g) || mgPer100g < 0) return 'unknown';
  if (mgPer100g <= 120) return 'low';
  if (mgPer100g >= 300) return 'high';
  return 'medium';
}

/**
 * Parses common Open Food Facts quantity strings like "500 g", "1 L", "250 ml",
 * "1,3 kg", or multipacks like "6 x 330 ml" into a normalized { packageSize, unit }.
 */
export function parseQuantityLabel(
  label?: string,
): { packageSize: number; unit: OffParsedUnit } | undefined {
  if (!label) return undefined;
  const cleaned = label.trim().toLowerCase().replace(/,/g, '.');
  if (!cleaned) return undefined;

  // Multipack: "6 x 330 ml" or "4×125g"
  const multi = cleaned.match(/^(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kg|gr|g|ml|cc|lt|l|und|u)\b/);
  if (multi) {
    const count = Number(multi[1]);
    const each = Number(multi[2]);
    const unit = normalizeUnit(multi[3]);
    if (count > 0 && each > 0 && unit) {
      return { packageSize: Number((count * each).toFixed(3)), unit };
    }
  }

  // Single value: "500 g", "1.3l", "12 und"
  const single = cleaned.match(/(\d+(?:\.\d+)?)\s*(kg|gr|g|ml|cc|lt|l|und|u)\b/);
  if (single) {
    const amount = Number(single[1]);
    const unit = normalizeUnit(single[2]);
    if (amount > 0 && unit) {
      return { packageSize: Number(amount.toFixed(3)), unit };
    }
  }

  return undefined;
}

function normalizeUnit(raw?: string): OffParsedUnit | undefined {
  if (!raw) return undefined;
  if (raw === 'kg') return 'kg';
  if (raw === 'g' || raw === 'gr') return 'g';
  if (raw === 'ml' || raw === 'cc') return 'ml';
  if (raw === 'l' || raw === 'lt') return 'l';
  if (raw === 'und' || raw === 'u') return 'und';
  return undefined;
}

export interface ShoppingItemGroupBucket {
  name: string;
  groupId?: string;
  items: ShoppingItem[];
}

/**
 * Splits shopping items into grouped buckets (by groupName) and loose items,
 * preserving first-seen order.
 */
export function groupItemsByGroupName(items: ShoppingItem[]): {
  groups: ShoppingItemGroupBucket[];
  loose: ShoppingItem[];
} {
  const map = new Map<string, ShoppingItemGroupBucket>();
  const loose: ShoppingItem[] = [];

  for (const item of items) {
    const rawName = item.groupName?.trim();
    if (!rawName || rawName.toLowerCase() === 'lista') {
      loose.push(item);
      continue;
    }
    const key = rawName.toLowerCase();
    let bucket = map.get(key);
    if (!bucket) {
      bucket = { name: rawName, groupId: item.groupId ?? item.sourceGroupId, items: [] };
      map.set(key, bucket);
    } else if (!bucket.groupId && (item.groupId ?? item.sourceGroupId)) {
      bucket.groupId = item.groupId ?? item.sourceGroupId;
    }
    bucket.items.push(item);
  }

  return { groups: Array.from(map.values()), loose };
}

/**
 * Strips redundant recipe/group prefixes from an item name, such as
 * "Pasta Alfredo (500 g) - Crema de leche" -> "Crema de leche".
 */
export function stripGroupPrefix(name: string, groupName?: string): string {
  const trimmed = name.trim();
  if (!groupName?.trim()) return trimmed;
  const escaped = groupName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}(?:\\s*\\([^)]*\\))?\\s*[-—:]\\s*`, 'i');
  const stripped = trimmed.replace(pattern, '').trim();
  return stripped || trimmed;
}
