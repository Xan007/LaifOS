import type {
  CookActiveSwap,
  CookHistoryEntry,
  CookStepCalibration,
  PriceBookEntry,
  RecipeEffort,
  RecipeMealType,
  RecipeNutritionSummary,
  RecipeStep,
  RecipeUnit,
  ShoppingGroup,
  ShoppingItem,
} from '../schemas/shopping.ts';
import { formatDurationLabel } from './cook.ts';
import { findPrice, getEffectivePrice, shoppingKey } from './shopping-price-book.ts';

type GroupItem = ShoppingGroup['items'][number];

const UNIT_PLURALS: Record<RecipeUnit, string> = {
  und: 'und',
  g: 'g',
  kg: 'kg',
  ml: 'ml',
  l: 'l',
  paq: 'paq',
  cdta: 'cdtas',
  cda: 'cdas',
  taza: 'tazas',
  pizca: 'pizcas',
  diente: 'dientes',
  rama: 'ramas',
  al_gusto: 'al gusto',
};

const UNIT_SINGULAR: Record<RecipeUnit, string> = {
  und: 'und',
  g: 'g',
  kg: 'kg',
  ml: 'ml',
  l: 'l',
  paq: 'paq',
  cdta: 'cdta',
  cda: 'cda',
  taza: 'taza',
  pizca: 'pizca',
  diente: 'diente',
  rama: 'rama',
  al_gusto: 'al gusto',
};

const normalizeText = (raw: string) =>
  raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();

function formatNumberEs(value: number): string {
  const rounded = Number(value.toFixed(2));
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace('.', ',');
}

export function formatRecipeAmount(quantity: number | undefined, unit: RecipeUnit): string {
  if (unit === 'al_gusto') return 'al gusto';
  if (quantity == null || !Number.isFinite(quantity) || quantity <= 0) return UNIT_SINGULAR[unit];
  const rounded = Number(quantity.toFixed(2));
  const unitLabel = Math.abs(rounded - 1) < 0.001 ? UNIT_SINGULAR[unit] : UNIT_PLURALS[unit];
  return `${formatNumberEs(rounded)} ${unitLabel}`;
}

/**
 * Converts kitchen weight/volume units into grams or milliliters for cost proration and nutrition.
 * Returns null for count/package/taste units that cannot be prorated reliably.
 */
export function toBaseGramsOrMl(
  quantity: number,
  unit: RecipeUnit,
): { kind: 'mass' | 'volume'; amount: number } | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  if (unit === 'g') return { kind: 'mass', amount: quantity };
  if (unit === 'kg') return { kind: 'mass', amount: quantity * 1000 };
  if (unit === 'ml') return { kind: 'volume', amount: quantity };
  if (unit === 'l') return { kind: 'volume', amount: quantity * 1000 };
  if (unit === 'cdta') return { kind: 'volume', amount: quantity * 5 };
  if (unit === 'cda') return { kind: 'volume', amount: quantity * 15 };
  if (unit === 'taza') return { kind: 'volume', amount: quantity * 240 };
  return null;
}

function findActiveSwap(
  itemName: string,
  activeSwaps?: readonly CookActiveSwap[],
): CookActiveSwap | undefined {
  if (!activeSwaps?.length) return undefined;
  const target = normalizeText(itemName);
  return activeSwaps.find((s) => normalizeText(s.originalName) === target);
}

export interface ResolvedRecipeAmount {
  name: string;
  quantity?: number;
  unit: RecipeUnit;
  displayText: string;
  swappedFrom?: string;
  note?: string;
}

/**
 * Resolves the cooking quantity for a recipe item (preferring `recipeQuantity`/`recipeUnit`
 * over purchase pack quantity) and applies any live substitution.
 */
export function resolveIngredientRecipeAmount(
  item: GroupItem,
  scale = 1,
  activeSwaps?: readonly CookActiveSwap[],
): ResolvedRecipeAmount {
  const safeScale = scale > 0 ? scale : 1;
  const swap = findActiveSwap(item.name, activeSwaps);
  const ratio = swap?.ratio ?? 1;

  let baseQty: number | undefined;
  let unit: RecipeUnit;

  if (item.recipeQuantity != null || item.recipeUnit != null) {
    unit = item.recipeUnit ?? item.unit;
    baseQty = unit === 'al_gusto' ? undefined : (item.recipeQuantity ?? item.quantity) * safeScale * ratio;
  } else if (item.unit === 'paq' && item.packageSize != null && item.packageSize > 0) {
    // Legacy pack items carry package weight inside packageSize (e.g. 500 g)
    unit = 'g';
    baseQty = item.packageSize * item.quantity * safeScale * ratio;
  } else {
    unit = item.unit;
    baseQty = item.quantity * safeScale * ratio;
  }

  const name = swap?.replacementName ?? item.name;
  const amountText = swap?.amountText
    ? safeScale === 1
      ? swap.amountText
      : `${swap.amountText} (×${formatNumberEs(safeScale)})`
    : formatRecipeAmount(baseQty, unit);

  return {
    name,
    quantity: baseQty,
    unit,
    displayText: unit === 'al_gusto' && !swap?.amountText ? `${name} (${amountText})` : `${amountText} ${name}`.trim(),
    ...(swap ? { swappedFrom: item.name, note: swap.note } : {}),
  };
}

function scaleLeadingNumber(label: string, scale: number): string {
  if (scale === 1) return label;
  return label.replace(
    /^(\s*)(\d+(?:[.,]\d+)?)(?![\d.,/])/,
    (_, space: string, value: string) => space + formatNumberEs(Number(value.replace(',', '.')) * scale),
  );
}

/**
 * Resolves explicit step ingredients (`ingredientRefs` linked by ID/name/fraction,
 * or legacy `ingredients` strings), scaled and updated with active substitutions.
 */
export function resolveStepIngredients(
  step: Pick<RecipeStep, 'ingredientRefs' | 'ingredients'>,
  groupItems: readonly GroupItem[],
  scale = 1,
  activeSwaps?: readonly CookActiveSwap[],
): string[] {
  const safeScale = scale > 0 ? scale : 1;
  if (step.ingredientRefs?.length) {
    return step.ingredientRefs.map((ref) => {
      const matched =
        (ref.ingredientId ? groupItems.find((it) => it.id === ref.ingredientId) : undefined) ??
        (ref.name
          ? groupItems.find((it) => normalizeText(it.name) === normalizeText(ref.name!))
          : undefined);

      const baseName = ref.name ?? matched?.name ?? ref.ingredientId ?? '';
      const swap = matched
        ? findActiveSwap(matched.name, activeSwaps)
        : findActiveSwap(baseName, activeSwaps);
      const ratio = swap?.ratio ?? 1;
      const displayName = swap?.replacementName ?? baseName;

      let text: string;
      if (ref.quantity != null) {
        const unit: RecipeUnit = ref.unit ?? matched?.recipeUnit ?? matched?.unit ?? 'und';
        const amt = formatRecipeAmount(
          unit === 'al_gusto' ? undefined : ref.quantity * safeScale * ratio,
          unit,
        );
        text = unit === 'al_gusto' ? `${displayName} (${amt})` : `${amt} ${displayName}`.trim();
      } else if (matched && ref.fraction != null) {
        const baseResolved = resolveIngredientRecipeAmount(matched, safeScale * ref.fraction, activeSwaps);
        text = baseResolved.displayText;
      } else if (matched) {
        const baseResolved = resolveIngredientRecipeAmount(matched, safeScale, activeSwaps);
        text = baseResolved.displayText;
      } else if (ref.unit) {
        const amt = formatRecipeAmount(undefined, ref.unit);
        text = `${displayName} (${amt})`;
      } else {
        text = displayName;
      }

      return ref.note ? `${text} (${ref.note})` : text;
    });
  }

  if (step.ingredients?.length) {
    return step.ingredients.map((label) => {
      let next = scaleLeadingNumber(label, safeScale);
      if (activeSwaps?.length) {
        for (const swap of activeSwaps) {
          const re = new RegExp(`\\b${escapeRegExp(swap.originalName)}\\b`, 'gi');
          next = next.replace(re, swap.replacementName);
        }
      }
      return next;
    });
  }

  return [];
}

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const INLINE_MEASURE_RE =
  /(\d+(?:[.,]\d+)?)\s*(g|gr|kg|ml|l|cdtas?|cdas?|tazas?|und|dientes?)\b(\s+de\s+[a-záéíóúñ]+)?/gi;

/**
 * Formats step text for the active scale and live ingredient substitutions:
 * - Resolves `{{ingredientId}}` placeholders if present.
 * - Scales inline kitchen quantities when `scale !== 1` (never touches timers or °C).
 * - Replaces substituted ingredient names cleanly.
 */
export function formatStepTextForScale(
  step: Pick<RecipeStep, 'text' | 'ingredientRefs'>,
  groupItems: readonly GroupItem[],
  scale = 1,
  activeSwaps?: readonly CookActiveSwap[],
): string {
  const safeScale = scale > 0 ? scale : 1;
  let text = step.text;

  // 1. Scale inline ingredient measures BEFORE expanding {{ingredientId}} placeholders
  //    so placeholder-resolved quantities are never double-scaled.
  if (safeScale !== 1) {
    const itemTokens = groupItems.map((it) => normalizeText(it.name).split(/\s+/)[0] ?? '').filter((t) => t.length >= 3);
    text = text.replace(INLINE_MEASURE_RE, (full, numRaw: string, unitRaw: string, dePhrase: string | undefined, offset: number) => {
      const unitLower = unitRaw.toLowerCase();
      const after = text.slice(offset + full.length, offset + full.length + 24);
      // Avoid touching temperatures or durations that might follow
      if (/^\s*(?:°|º|grados?)/i.test(after)) return full;
      const num = Number(numRaw.replace(',', '.'));
      if (!Number.isFinite(num) || num <= 0) return full;

      const hasDePhrase = Boolean(dePhrase && dePhrase.trim().length > 3);
      const afterNorm = normalizeText(after);
      const matchesIngredient =
        (dePhrase ? itemTokens.some((tok) => normalizeText(dePhrase).includes(tok)) : false) ||
        itemTokens.some((tok) => afterNorm.startsWith(tok));

      // For "l" or "g", require either "de <algo>" or matching ingredient to stay completely safe
      if (!hasDePhrase && !matchesIngredient && (unitLower === 'l' || unitLower === 'g' || unitLower === 'und')) {
        return full;
      }
      return `${formatNumberEs(num * safeScale)} ${unitRaw}${dePhrase ?? ''}`;
    });
  }

  // 2. Apply live substitution names to prose before expanding already-swapped placeholders
  if (activeSwaps?.length) {
    for (const swap of activeSwaps) {
      const re = new RegExp(`\\b${escapeRegExp(swap.originalName)}\\b`, 'gi');
      text = text.replace(re, swap.replacementName);
    }
  }

  // 3. Resolve {{ingredientId}} placeholders with exact scaled & swapped amounts
  if (text.includes('{{')) {
    text = text.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (match, token: string) => {
      const ref = step.ingredientRefs?.find(
        (r) => r.ingredientId === token || (r.name && normalizeText(r.name) === normalizeText(token)),
      );
      const item =
        groupItems.find((it) => it.id === token) ??
        groupItems.find((it) => normalizeText(it.name) === normalizeText(token));
      if (!item && !ref) return match;
      if (ref && item) {
        const scaled = resolveStepIngredients({ ingredientRefs: [ref] }, groupItems, safeScale, activeSwaps)[0];
        if (scaled) return scaled;
      }
      if (item) return resolveIngredientRecipeAmount(item, safeScale, activeSwaps).displayText;
      return match;
    });
  }

  return text;
}

export interface RecipeCostSummary {
  shoppingTotalCop: number;
  usageTotalCop: number;
  costPerServingCop?: number;
  missingPriceCount: number;
  pricedCount: number;
}

/**
 * Computes shopping cost (excluding pantry staples by default) vs prorated recipe usage cost
 * and real cost per serving using linked PriceBook package sizes.
 */
export function computeRecipeCostSummary(
  group: Pick<ShoppingGroup, 'items' | 'store' | 'servings'>,
  book: PriceBookEntry[],
  fallbackListItems?: readonly ShoppingItem[],
  scale = 1,
): RecipeCostSummary {
  const safeScale = scale > 0 ? scale : 1;
  let shoppingTotalCop = 0;
  let usageTotalCop = 0;
  let missingPriceCount = 0;
  let pricedCount = 0;

  for (const item of group.items) {
    const store = item.store ?? group.store;
    const itemKey = shoppingKey(item.name);
    let bookMatch = findPrice({ ...item, store }, book);
    if (!bookMatch || getEffectivePrice(bookMatch).priceCop == null) {
      bookMatch =
        (item.ean ? book.find((p) => p.ean === item.ean && getEffectivePrice(p).priceCop != null) : undefined) ??
        (item.plu ? book.find((p) => p.plu === item.plu && getEffectivePrice(p).priceCop != null) : undefined) ??
        book.find((p) => shoppingKey(p.name) === itemKey && getEffectivePrice(p).priceCop != null);
    }

    let unitPriceCop = bookMatch ? getEffectivePrice(bookMatch).priceCop : undefined;
    if (unitPriceCop == null) unitPriceCop = item.estimatedPriceCop;
    if (unitPriceCop == null && fallbackListItems?.length) {
      const listMatch = fallbackListItems.find(
        (li) =>
          (li.confirmedPriceCop != null || li.estimatedPriceCop != null) &&
          ((item.priceBookId && li.priceBookId === item.priceBookId) || shoppingKey(li.name) === itemKey),
      );
      if (listMatch) unitPriceCop = listMatch.confirmedPriceCop ?? listMatch.estimatedPriceCop;
    }

    if (unitPriceCop == null) {
      if (!item.pantryStaple) missingPriceCount += 1;
      continue;
    }
    pricedCount += 1;

    const packSize = bookMatch?.packageSize ?? item.packageSize;
    const packUnit = bookMatch?.unit ?? item.unit;

    // Shopping cost (excludes pantry staples)
    if (!item.pantryStaple) {
      const shopQty =
        packSize && packUnit === item.unit && item.unit !== 'paq' && item.quantity > 0
          ? Math.max(1, Math.ceil((item.quantity * safeScale) / packSize))
          : item.quantity * safeScale;
      shoppingTotalCop += Math.round(shopQty * unitPriceCop);
    }

    // Usage cost: prorate if recipeQuantity converts cleanly to packageSize
    const recBase =
      item.recipeQuantity != null
        ? toBaseGramsOrMl(item.recipeQuantity * safeScale, item.recipeUnit ?? item.unit)
        : null;
    const packBase = packSize != null && packSize > 0 ? toBaseGramsOrMl(packSize, packUnit) : null;

    if (recBase && packBase && recBase.kind === packBase.kind && packBase.amount > 0) {
      usageTotalCop += Math.round((recBase.amount / packBase.amount) * unitPriceCop);
    } else if (recBase && packBase && packBase.amount > 0 && (item.recipeUnit === 'cdta' || item.recipeUnit === 'cda' || item.recipeUnit === 'taza')) {
      // Allow rough kitchen volume-to-mass proration for dry spices/oils (~1g/ml)
      usageTotalCop += Math.round(Math.min(1, recBase.amount / packBase.amount) * unitPriceCop);
    } else {
      const effQty =
        packSize && packUnit === item.unit && item.unit !== 'paq' && item.quantity > 0
          ? Math.max(1, Math.ceil((item.quantity * safeScale) / packSize))
          : item.quantity * safeScale;
      usageTotalCop += Math.round(effQty * unitPriceCop);
    }
  }

  const totalServings = (group.servings ?? 0) * safeScale;
  const costPerServingCop =
    pricedCount > 0 && totalServings > 0 ? Math.round(usageTotalCop / totalServings) : undefined;

  return {
    shoppingTotalCop,
    usageTotalCop,
    costPerServingCop,
    missingPriceCount,
    pricedCount,
  };
}

/**
 * Returns explicit `nutritionPerServing` or estimates protein & sodium per serving
 * from linked PriceBook entries weighted by recipe quantities.
 */
export function estimateRecipeNutritionPerServing(
  group: Pick<ShoppingGroup, 'items' | 'servings' | 'store' | 'nutritionPerServing'>,
  book: PriceBookEntry[],
): RecipeNutritionSummary | null {
  if (
    group.nutritionPerServing &&
    (group.nutritionPerServing.proteinG != null ||
      group.nutritionPerServing.sodiumMg != null ||
      group.nutritionPerServing.calories != null)
  ) {
    return group.nutritionPerServing;
  }

  let totalProtein = 0;
  let totalSodium = 0;
  let hasProtein = false;
  let hasSodium = false;

  for (const item of group.items) {
    const entry = findPrice({ ...item, store: item.store ?? group.store }, book);
    const nut = entry?.nutrition;
    if (!nut) continue;

    const resolved = resolveIngredientRecipeAmount(item, 1);
    const base = resolved.quantity != null ? toBaseGramsOrMl(resolved.quantity, resolved.unit) : null;

    if (base && nut.proteinGPer100g != null) {
      totalProtein += (nut.proteinGPer100g * base.amount) / 100;
      hasProtein = true;
    }
    if (base && nut.sodiumMgPer100g != null) {
      totalSodium += (nut.sodiumMgPer100g * base.amount) / 100;
      hasSodium = true;
    } else if (nut.sodiumMgPerServing != null) {
      totalSodium += nut.sodiumMgPerServing;
      hasSodium = true;
    }
  }

  if (!hasProtein && !hasSodium) return null;
  const servings = group.servings && group.servings > 0 ? group.servings : 1;
  return {
    ...(hasProtein ? { proteinG: Math.round(totalProtein / servings) } : {}),
    ...(hasSodium ? { sodiumMg: Math.round(totalSodium / servings) } : {}),
  };
}

export function formatRecipeTimingSummary(
  group: Pick<ShoppingGroup, 'prepMinutes' | 'activeMinutes' | 'cookMinutes' | 'restMinutes'>,
): { totalLabel?: string; breakdownParts: string[]; restLeadLabel?: string } {
  const breakdownParts: string[] = [];
  if (group.activeMinutes) breakdownParts.push(`${formatDurationLabel(group.activeMinutes * 60)} activo`);
  if (group.cookMinutes) breakdownParts.push(`${formatDurationLabel(group.cookMinutes * 60)} cocción`);
  const restLeadLabel = group.restMinutes
    ? `Reposar ${formatDurationLabel(group.restMinutes * 60)} antes`
    : undefined;
  const computedTotal =
    group.prepMinutes ??
    ((group.activeMinutes ?? 0) + (group.cookMinutes ?? 0) || undefined);
  return {
    ...(computedTotal ? { totalLabel: formatDurationLabel(computedTotal * 60) } : {}),
    breakdownParts,
    ...(restLeadLabel ? { restLeadLabel } : {}),
  };
}

export interface StepTimeDelta {
  stepId: string;
  plannedSeconds: number;
  actualSeconds: number;
}

export interface CalibrationProposal {
  stepId: string;
  stepLabel: string;
  currentSeconds: number;
  suggestedSeconds: number;
  deltaSeconds: number;
  streak: number;
  recommended: boolean;
}

function stepBaseSeconds(step: RecipeStep): number | undefined {
  if (step.durationSeconds != null && step.durationSeconds > 0) return step.durationSeconds;
  if (step.durationMinutes != null && step.durationMinutes > 0) return step.durationMinutes * 60;
  return undefined;
}

/**
 * Evaluates timer drift after a cook session and tracks consecutive same-direction streaks
 * per step. Recommends updating the recipe when the user adjusts a step 2+ times in a row.
 */
export function buildCalibrationSuggestions(
  group: Pick<ShoppingGroup, 'steps' | 'stepCalibrations'>,
  stepDeltas: readonly StepTimeDelta[],
  nowIso = new Date().toISOString(),
): { nextCalibrations: CookStepCalibration[]; proposals: CalibrationProposal[] } {
  const steps = group.steps ?? [];
  const prevByStep = new Map((group.stepCalibrations ?? []).map((c) => [c.stepId, c]));
  const nextByStep = new Map(prevByStep);
  const proposals: CalibrationProposal[] = [];

  for (const d of stepDeltas) {
    const delta = Math.round(d.actualSeconds - d.plannedSeconds);
    if (Math.abs(delta) < 30) {
      // On target: gently clear streak if previously drifting
      nextByStep.delete(d.stepId);
      continue;
    }

    const prev = prevByStep.get(d.stepId);
    const sameDirection = prev ? Math.sign(prev.lastDeltaSeconds) === Math.sign(delta) : false;
    const streak = sameDirection ? Math.min(20, (prev?.streak ?? 1) + 1) : 1;
    const avgDeltaSeconds = sameDirection && prev ? Math.round((prev.avgDeltaSeconds + delta) / 2) : delta;

    nextByStep.set(d.stepId, {
      stepId: d.stepId,
      lastDeltaSeconds: delta,
      streak,
      avgDeltaSeconds,
      updatedAt: nowIso,
    });

    const step = steps.find((s) => s.id === d.stepId);
    if (!step) continue;
    const currentSeconds = stepBaseSeconds(step) ?? d.plannedSeconds;
    const suggestedSeconds = Math.max(15, Math.round((currentSeconds + avgDeltaSeconds) / 15) * 15);
    if (Math.abs(suggestedSeconds - currentSeconds) < 30) continue;

    if (streak >= 2 || Math.abs(delta) >= 120) {
      proposals.push({
        stepId: step.id,
        stepLabel: step.title?.trim() || step.text.slice(0, 42),
        currentSeconds,
        suggestedSeconds,
        deltaSeconds: suggestedSeconds - currentSeconds,
        streak,
        recommended: streak >= 2,
      });
    }
  }

  return {
    nextCalibrations: [...nextByStep.values()].slice(-40),
    proposals,
  };
}

export function applyCookCompletion(
  group: ShoppingGroup,
  payload: {
    cookedAt?: string;
    scale?: number;
    actualServings?: number;
    note?: string;
    stepDeltas?: readonly StepTimeDelta[];
    acceptStepIds?: readonly string[];
  },
): { updatedGroup: ShoppingGroup; proposals: CalibrationProposal[] } {
  const cookedAt = payload.cookedAt ?? new Date().toISOString();
  const { nextCalibrations, proposals } = buildCalibrationSuggestions(
    group,
    payload.stepDeltas ?? [],
    cookedAt,
  );
  const acceptSet = new Set(payload.acceptStepIds ?? []);

  let nextSteps = group.steps;
  if (acceptSet.size > 0 && group.steps?.length) {
    const proposalById = new Map(proposals.map((p) => [p.stepId, p]));
    nextSteps = group.steps.map((s) => {
      const prop = acceptSet.has(s.id) ? proposalById.get(s.id) : undefined;
      if (!prop) return s;
      const isWholeMinutes = prop.suggestedSeconds >= 60 && prop.suggestedSeconds % 60 === 0;
      if (isWholeMinutes) {
        const { durationSeconds: _unused, ...rest } = s;
        return { ...rest, durationMinutes: Math.round(prop.suggestedSeconds / 60) };
      }
      const { durationMinutes: _unused, ...rest } = s;
      return { ...rest, durationSeconds: prop.suggestedSeconds };
    });
  }

  const finalCalibrations = nextCalibrations.filter((c) => !acceptSet.has(c.stepId));
  const cleanNote = payload.note?.trim();
  const nextNotes = cleanNote
    ? `${group.notes ? `${group.notes}\n` : ''}${cleanNote}`.trim()
    : group.notes;

  const entry: CookHistoryEntry = {
    cookedAt,
    ...(payload.scale ? { scale: payload.scale } : {}),
    ...(payload.actualServings ? { actualServings: payload.actualServings } : {}),
    ...(cleanNote ? { note: cleanNote } : {}),
    ...(payload.stepDeltas?.length ? { stepDeltas: [...payload.stepDeltas].slice(0, 20) } : {}),
  };

  return {
    updatedGroup: {
      ...group,
      ...(nextSteps ? { steps: nextSteps } : {}),
      ...(nextNotes ? { notes: nextNotes } : {}),
      lastCookedAt: cookedAt,
      cookCount: (group.cookCount ?? 0) + 1,
      cookHistory: [entry, ...(group.cookHistory ?? [])].slice(0, 12),
      ...(finalCalibrations.length ? { stepCalibrations: finalCalibrations } : { stepCalibrations: undefined }),
      updatedAt: cookedAt,
    },
    proposals: proposals.filter((p) => !acceptSet.has(p.stepId)),
  };
}

export type CookVoiceCommand =
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'toggle_timer' }
  | { type: 'start_timer' }
  | { type: 'extend_timer'; seconds?: number }
  | { type: 'repeat' };

/**
 * Lightweight local Spanish voice command parser for hands-free cooking.
 */
export function parseCookVoiceCommand(transcript: string): CookVoiceCommand | null {
  const clean = normalizeText(transcript).replace(/[.,!?¡¿]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return null;

  // Extend timer: "mas dos minutos", "+2 min", "agrega 1 minuto", "otro minuto"
  const extendMatch = clean.match(
    /(?:mas|suma(?:r)?|agrega(?:r)?|dale)\s+(un|una|dos|tres|cuatro|cinco|\d+)\s*(minuto(?:s)?|min|segundo(?:s)?|seg)/,
  );
  if (extendMatch) {
    const words: Record<string, number> = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5 };
    const n = words[extendMatch[1]!] ?? Number(extendMatch[1]);
    const isSec = extendMatch[2]!.startsWith('seg');
    if (Number.isFinite(n) && n > 0) {
      return { type: 'extend_timer', seconds: Math.round(isSec ? n : n * 60) };
    }
  }
  if (/\b(otro minuto|un minuto mas|mas tiempo)\b/.test(clean)) {
    return { type: 'extend_timer' };
  }
  if (/\b(pausa(?:r)?|deten(?:er)?|para(?:r)?|reanuda(?:r)?|continua(?:r)?)\b/.test(clean)) {
    return { type: 'toggle_timer' };
  }
  if (/\b(inicia(?:r)?|arranca(?:r)?)\s+(?:el\s+)?(?:temporizador|tiempo|timer)\b/.test(clean)) {
    return { type: 'start_timer' };
  }
  if (/\b(siguiente|listo|avanza(?:r)?|proximo)\b/.test(clean)) {
    return { type: 'next' };
  }
  if (/\b(anterior|atras|devuelve(?:te)?|volver)\b/.test(clean)) {
    return { type: 'prev' };
  }
  if (/\b(repite|repetir|otra vez|lee(?:r)?)\b/.test(clean)) {
    return { type: 'repeat' };
  }
  return null;
}

export interface RecipeFilterOptions {
  query?: string;
  kind?: 'all' | 'recipe' | 'group';
  effort?: RecipeEffort;
  mealType?: RecipeMealType;
  maxMinutes?: number;
  onePan?: boolean;
}

export function filterShoppingGroups(
  groups: readonly ShoppingGroup[],
  options: RecipeFilterOptions,
): ShoppingGroup[] {
  const q = options.query ? normalizeText(options.query) : '';
  return groups.filter((g) => {
    const isRecipe = g.kind === 'recipe' || (g.steps?.length ?? 0) > 0;
    if (options.kind === 'recipe' && !isRecipe) return false;
    if (options.kind === 'group' && isRecipe) return false;
    if (options.effort && g.effort !== options.effort) return false;
    if (options.mealType && g.mealType !== options.mealType) return false;
    if (options.onePan && !g.onePan) return false;
    if (options.maxMinutes != null) {
      const total = g.prepMinutes ?? ((g.activeMinutes ?? 0) + (g.cookMinutes ?? 0) || undefined);
      if (total == null || total > options.maxMinutes) return false;
    }
    if (q) {
      const inName = normalizeText(g.name).includes(q);
      const inItems = g.items.some((it) => normalizeText(it.name).includes(q));
      const inEquipment = g.equipment?.some((eq) => normalizeText(eq).includes(q)) ?? false;
      if (!inName && !inItems && !inEquipment) return false;
    }
    return true;
  });
}
