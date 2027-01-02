import {
  finalizeShoppingTrip,
  isPackageWeightUnit,
  upsertPriceBookFromItem,
  type CookActiveSwap,
  type CookCoachMessage,
  type CookTimer,
  type CookTrack,
  type IngredientSubstitution,
  type PriceBookEntry,
  type RecipeStep,
  type RecipeUnit,
  type ShoppingGroup,
  type ShoppingItem,
  type ShoppingListState,
} from '@laifos/core';
import { measure } from './presentation';

export const ACTIVE_SHOPPING_STORAGE_KEY = 'laifos.shopping.active-session.v1';
export const ACTIVE_SHOPPING_CHANGED_EVENT = 'laifos:active-shopping-changed';
export const SHOPPING_SCRATCHPAD_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
export const SHOPPING_PENDING_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours for finished pending_save

export type ShoppingScratchpadStatus = 'active' | 'pending_save';

/**
 * Minimal non-sensitive aisle item snapshot for E2EE Split-Lock Store Mode.
 * Explicitly excludes private notes, nutrition ingredients, price history, EAN/PLU, and images.
 */
export interface ScratchpadStoreItem {
  id: string;
  name: string;
  quantity: number;
  unit: ShoppingItem['unit'];
  aisle: ShoppingItem['aisle'];
  packageSize?: number;
  measureText?: string;
  estimatedPriceCop?: number;
  confirmedPriceCop?: number;
  priceSource: ShoppingItem['priceSource'];
  inCart: boolean;
  lowSodiumSwap?: string;
}

export interface ShoppingStoreScratchpad {
  v: 1;
  kind: 'store';
  status: ShoppingScratchpadStatus;
  budgetCop?: number;
  items: ScratchpadStoreItem[];
  startedAt: string;
  finishedAt?: string;
  updatedAt: number;
}

export interface ScratchpadCookItem {
  id?: string;
  name: string;
  quantity: number;
  unit: ShoppingItem['unit'];
  recipeQuantity?: number;
  recipeUnit?: RecipeUnit;
  pantryStaple?: boolean;
  substitutions?: IngredientSubstitution[];
  packageSize?: number;
}

export interface ShoppingCookScratchpad {
  v: 1;
  kind: 'cook';
  status: 'active';
  groupId: string;
  name: string;
  scale: number;
  servings?: number;
  prepMinutes?: number;
  tracks?: CookTrack[];
  equipment?: string[];
  activeSwaps?: CookActiveSwap[];
  items: ScratchpadCookItem[];
  steps: RecipeStep[];
  stage: 'mise' | 'done' | number;
  completedStepIds?: string[];
  timers: CookTimer[];
  coachMessages?: CookCoachMessage[];
  autoStartTimers?: boolean;
  startedAt: string;
  updatedAt: number;
}

export type ActiveShoppingScratchpad = ShoppingStoreScratchpad | ShoppingCookScratchpad;

function notifyChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ACTIVE_SHOPPING_CHANGED_EVENT));
  }
}

export function clearActiveShoppingScratchpad(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ACTIVE_SHOPPING_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  notifyChanged();
}

function isValidScratchpad(value: unknown): value is ActiveShoppingScratchpad {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (obj.v !== 1 || typeof obj.updatedAt !== 'number' || typeof obj.startedAt !== 'string') return false;
  if (obj.kind === 'store') {
    return (obj.status === 'active' || obj.status === 'pending_save') && Array.isArray(obj.items);
  }
  if (obj.kind === 'cook') {
    return (
      obj.status === 'active' &&
      typeof obj.groupId === 'string' &&
      typeof obj.name === 'string' &&
      Array.isArray(obj.items) &&
      Array.isArray(obj.steps)
    );
  }
  return false;
}

export function readActiveShoppingScratchpad(nowMs = Date.now()): ActiveShoppingScratchpad | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_SHOPPING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidScratchpad(parsed)) {
      window.localStorage.removeItem(ACTIVE_SHOPPING_STORAGE_KEY);
      return null;
    }
    const maxAge =
      parsed.kind === 'store' && parsed.status === 'pending_save'
        ? SHOPPING_PENDING_TTL_MS
        : SHOPPING_SCRATCHPAD_TTL_MS;
    if (nowMs - parsed.updatedAt > maxAge) {
      window.localStorage.removeItem(ACTIVE_SHOPPING_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeStoreScratchpad(
  list: Pick<ShoppingListState, 'items' | 'budgetCop'>,
  book: PriceBookEntry[] = [],
  options?: { status?: ShoppingScratchpadStatus; startedAt?: string; finishedAt?: string },
): ShoppingStoreScratchpad {
  const now = Date.now();
  const prev = readActiveShoppingScratchpad(now);
  const startedAt =
    options?.startedAt ?? (prev?.kind === 'store' ? prev.startedAt : new Date(now).toISOString());

  const prevItemsById = new Map(
    prev?.kind === 'store' ? prev.items.map((item) => [item.id, item]) : [],
  );

  const sanitized: ShoppingStoreScratchpad = {
    v: 1,
    kind: 'store',
    status: options?.status ?? 'active',
    budgetCop: list.budgetCop,
    items: list.items.map((x) => {
      const existingMeasure = (x as Partial<ScratchpadStoreItem>).measureText ?? prevItemsById.get(x.id)?.measureText;
      const computedMeasure = book.length > 0 ? measure(x, book) : (existingMeasure || measure(x, book));
      return {
        id: x.id,
        name: x.name,
        quantity: x.quantity,
        unit: x.unit,
        aisle: x.aisle,
        packageSize: x.packageSize,
        measureText: computedMeasure,
        estimatedPriceCop: x.estimatedPriceCop,
        confirmedPriceCop: x.confirmedPriceCop,
        priceSource: x.priceSource,
        inCart: x.inCart,
        lowSodiumSwap: x.lowSodiumSwap,
      };
    }),
    startedAt,
    finishedAt: options?.finishedAt,
    updatedAt: now,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ACTIVE_SHOPPING_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota errors
    }
    notifyChanged();
  }
  return sanitized;
}

export function writeCookScratchpad(params: {
  group: ShoppingGroup;
  book?: PriceBookEntry[];
  scale: number;
  stage: 'mise' | 'done' | number;
  completedStepIds?: string[];
  timers: CookTimer[];
  coachMessages?: CookCoachMessage[];
  activeSwaps?: CookActiveSwap[];
  autoStartTimers?: boolean;
}): ShoppingCookScratchpad {
  const now = Date.now();
  const prev = readActiveShoppingScratchpad(now);
  const startedAt =
    prev?.kind === 'cook' && prev.groupId === params.group.id ? prev.startedAt : new Date(now).toISOString();

  const sanitized: ShoppingCookScratchpad = {
    v: 1,
    kind: 'cook',
    status: 'active',
    groupId: params.group.id,
    name: params.group.name,
    scale: params.scale,
    servings: params.group.servings,
    prepMinutes: params.group.prepMinutes,
    tracks: params.group.tracks,
    equipment: params.group.equipment,
    activeSwaps: params.activeSwaps,
    items: params.group.items.map((it) => ({
      id: it.id,
      name: it.name,
      quantity: it.quantity,
      unit: it.unit,
      recipeQuantity: it.recipeQuantity,
      recipeUnit: it.recipeUnit,
      pantryStaple: it.pantryStaple,
      substitutions: it.substitutions,
      packageSize: it.packageSize,
    })),
    steps: (params.group.steps ?? []).map((s) => ({
      id: s.id,
      title: s.title,
      text: s.text,
      ingredients: s.ingredients,
      ingredientRefs: s.ingredientRefs,
      troubleshooting: s.troubleshooting,
      scene: s.scene,
      visualCue: s.visualCue,
      tip: s.tip,
      durationMinutes: s.durationMinutes,
      durationSeconds: s.durationSeconds,
      track: s.track,
      kind: s.kind,
      parallelWith: s.parallelWith,
      dependsOn: s.dependsOn,
      timerLabel: s.timerLabel,
      autoStartTimer: s.autoStartTimer,
      heat: s.heat,
      temperatureC: s.temperatureC,
      rounds: s.rounds,
      roundLabel: s.roundLabel,
      smartExtendSeconds: s.smartExtendSeconds,
      reminders: s.reminders,
    })),
    stage: params.stage,
    completedStepIds: params.completedStepIds,
    timers: params.timers.map((t) => ({
      id: t.id,
      label: t.label,
      endsAt: t.endsAt,
      totalMs: t.totalMs,
      pausedRemainingMs: t.pausedRemainingMs,
      stepId: t.stepId,
      track: t.track,
      smartExtendSeconds: t.smartExtendSeconds,
      roundCurrent: t.roundCurrent,
      roundTotal: t.roundTotal,
      roundLabel: t.roundLabel,
      reminders: t.reminders,
    })),
    coachMessages: params.coachMessages?.slice(-12),
    autoStartTimers: params.autoStartTimers,
    startedAt,
    updatedAt: now,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ACTIVE_SHOPPING_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota errors
    }
    notifyChanged();
  }
  return sanitized;
}

export function scratchpadToCookGroup(draft: ShoppingCookScratchpad): ShoppingGroup {
  return {
    id: draft.groupId,
    name: draft.name,
    kind: 'recipe',
    servings: draft.servings,
    prepMinutes: draft.prepMinutes,
    tracks: draft.tracks,
    equipment: draft.equipment,
    items: draft.items.map((it) => ({
      id: it.id,
      name: it.name,
      quantity: it.quantity,
      unit: it.unit,
      recipeQuantity: it.recipeQuantity,
      recipeUnit: it.recipeUnit,
      pantryStaple: it.pantryStaple,
      substitutions: it.substitutions,
      aisle: 'otros',
      packageSize: it.packageSize,
    })),
    steps: draft.steps,
  };
}

/**
 * Reconciles items checked off and prices confirmed during a locked Split-Lock store session
 * back into the unlocked encrypted shopping list & price book.
 */
export function reconcileStoreScratchpad(
  currentList: ShoppingListState,
  currentBook: PriceBookEntry[],
  scratchpad: ShoppingStoreScratchpad,
): { list: ShoppingListState; book: PriceBookEntry[]; finalized: boolean } {
  const byId = new Map(scratchpad.items.map((item) => [item.id, item]));
  let nextBook = [...currentBook];
  const mergedItems = currentList.items.map((existing) => {
    const edited = byId.get(existing.id);
    if (!edited) return existing;
    const confirmed = edited.confirmedPriceCop;
    if (confirmed != null && confirmed !== existing.confirmedPriceCop) {
      const convertingWeight = isPackageWeightUnit(existing.unit) && existing.quantity > 0;
      const inferredPackSize =
        convertingWeight && existing.packageSize == null ? existing.quantity : existing.packageSize;
      const up = upsertPriceBookFromItem(
        nextBook,
        { ...existing, packageSize: inferredPackSize },
        { source: 'store', priceCop: confirmed },
      );
      nextBook = up.book;
      const linkedPackSize = up.entry?.packageSize ?? inferredPackSize;
      const packPatch =
        convertingWeight && up.entry?.id && linkedPackSize
          ? {
              unit: 'paq' as const,
              quantity: Math.max(1, Math.ceil(existing.quantity / linkedPackSize)),
              packageSize: linkedPackSize,
            }
          : { packageSize: inferredPackSize };
      return {
        ...existing,
        ...packPatch,
        inCart: edited.inCart,
        priceBookId: up.entry?.id ?? existing.priceBookId,
        confirmedPriceCop: confirmed,
        estimatedPriceCop: confirmed,
        priceSource: 'store' as const,
      };
    }
    return { ...existing, inCart: edited.inCart };
  });

  const updatedList: ShoppingListState = { ...currentList, items: mergedItems };
  if (scratchpad.status === 'pending_save') {
    const fin = finalizeShoppingTrip(updatedList, nextBook);
    return { list: fin.list, book: fin.book, finalized: true };
  }
  return { list: updatedList, book: nextBook, finalized: false };
}
