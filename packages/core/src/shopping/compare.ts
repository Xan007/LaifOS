import { classifySodium } from './index.ts';
import type { PriceBookEntry, ShoppingPreferences } from '../schemas/shopping.ts';
import {
  baseLabel,
  entryPricePerBase,
  evaluateDealStatus,
  findMatchingBookEntry,
  fmtCop,
  normalizeToBase,
  normName as norm,
} from './compare-units.ts';

export { normalizeToBase } from './compare-units.ts';

export type CompareUnit = PriceBookEntry['unit'];
export type CompareBaseUnit = '100g' | '100ml' | 'und' | 'paq';
export type DealStatus = 'good_deal' | 'fair' | 'expensive' | 'unknown';
export type VerdictTone = 'clear_winner' | 'tradeoff' | 'dont_overthink' | 'wait_expensive';

export interface CompareNutrition {
  sodiumMgPer100g?: number;
  proteinGPer100g?: number;
  sugarsGPer100g?: number;
  caloriesPer100g?: number;
  novaGroup?: 1 | 2 | 3 | 4;
  ingredientsNote?: string;
}

export interface CompareCandidate {
  id: string;
  label?: string;
  priceCop: number;
  listPriceCop?: number;
  quantity: number;
  packCount?: number;
  unit: CompareUnit;
  aisle?: PriceBookEntry['aisle'];
  nutrition?: CompareNutrition;
  priceBookId?: string;
  ean?: string;
  store?: PriceBookEntry['store'];
}

export interface EvaluatedCandidate {
  id: string;
  displayName: string;
  priceCop: number;
  listPriceCop?: number;
  totalQuantity: number;
  unit: CompareUnit;
  baseUnit: CompareBaseUnit;
  baseAmount: number;
  pricePerBaseCop: number;
  pricePer10gProteinCop?: number;
  sodiumVerdict: 'good' | 'watch' | 'avoid' | 'unknown';
  dealStatus: DealStatus;
  habitualPriceCop?: number;
  habitualPricePerBaseCop?: number;
  savingsPercentVsWorst?: number;
  fakeDiscount?: boolean;
  nutrition?: CompareNutrition;
}

export interface CheaperBookAlternative {
  entryId: string;
  name: string;
  pricePerBaseCop: number;
  baseUnit: CompareBaseUnit;
  store: PriceBookEntry['store'];
}

export interface ComparisonEvaluation {
  comparable: boolean;
  baseUnit?: CompareBaseUnit;
  incompatibilityNote?: string;
  candidates: EvaluatedCandidate[];
  verdictTone: VerdictTone;
  recommendedId?: string;
  cheapestId?: string;
  healthiestId?: string;
  savingsCop?: number;
  savingsPercent?: number;
  headline: string;
  reasons: string[];
  cheaperAlternativeInBook?: CheaperBookAlternative;
}

export function evaluateProductComparison(
  rawCandidates: CompareCandidate[],
  book: PriceBookEntry[] = [],
  prefs?: Partial<ShoppingPreferences>,
): ComparisonEvaluation {
  const careAboutSodium = prefs?.careAboutSodium ?? true;
  const valid = rawCandidates.filter((c) => c.priceCop > 0 && c.quantity > 0);
  if (valid.length < 2) {
    return {
      comparable: false,
      candidates: [],
      verdictTone: 'dont_overthink',
      headline: 'Agrega al menos 2 opciones con precio y tamaño para comparar.',
      reasons: [],
    };
  }

  const evaluated: EvaluatedCandidate[] = valid.map((c, idx) => {
    const fallbackName = `Opción ${String.fromCharCode(65 + idx)}`;
    const displayName = c.label?.trim() || fallbackName;
    const totalQuantity = Number((c.quantity * Math.max(1, c.packCount ?? 1)).toFixed(3));
    const { baseUnit, baseAmount, gramsOrMl } = normalizeToBase(c.quantity, c.unit, c.packCount ?? 1);
    const pricePerBaseCop = Math.round(c.priceCop / baseAmount);
    const protein = c.nutrition?.proteinGPer100g;
    const pricePer10gProteinCop =
      protein != null && protein > 0 && gramsOrMl != null
        ? Math.round((c.priceCop / ((protein * gramsOrMl) / 100)) * 10)
        : undefined;
    const sodiumVerdict = classifySodium(c.nutrition?.sodiumMgPer100g);

    const matched = findMatchingBookEntry(c, book);
    const matchedNorm = matched ? entryPricePerBase(matched) : null;
    const sameBaseHabitual = matchedNorm && matchedNorm.baseUnit === baseUnit ? matchedNorm.pricePerBaseCop : undefined;
    const dealStatus = evaluateDealStatus(pricePerBaseCop, sameBaseHabitual);

    return {
      id: c.id,
      displayName,
      priceCop: c.priceCop,
      listPriceCop: c.listPriceCop,
      totalQuantity,
      unit: c.unit,
      baseUnit,
      baseAmount,
      pricePerBaseCop,
      pricePer10gProteinCop,
      sodiumVerdict,
      dealStatus,
      habitualPriceCop: matchedNorm?.priceCop,
      habitualPricePerBaseCop: sameBaseHabitual,
      nutrition: c.nutrition,
    };
  });

  const uniqueBases = new Set(evaluated.map((e) => e.baseUnit));
  if (uniqueBases.size > 1) {
    return {
      comparable: false,
      incompatibilityNote:
        'Las opciones tienen unidades distintas (por ejemplo peso frente a unidades). Pon ambas en peso, volumen o unidades para comparar justo.',
      candidates: evaluated,
      verdictTone: 'dont_overthink',
      headline: 'Unidades distintas: ajusta ambas al mismo tipo para comparar precio real.',
      reasons: ['No inventamos equivalencias entre gramos, mililitros y unidades sueltas.'],
    };
  }

  const baseUnit = evaluated[0]!.baseUnit;
  const byPrice = [...evaluated].sort((a, b) => a.pricePerBaseCop - b.pricePerBaseCop);
  const cheapest = byPrice[0]!;
  const second = byPrice[1]!;
  const worst = byPrice[byPrice.length - 1]!;

  // Mark fake discounts (claims a listPriceCop discount, yet still costs more per base unit than another option or habitual price)
  for (const e of evaluated) {
    if (worst.pricePerBaseCop > 0) {
      e.savingsPercentVsWorst = Math.round(((worst.pricePerBaseCop - e.pricePerBaseCop) / worst.pricePerBaseCop) * 100);
    }
    const claimsDiscount = e.listPriceCop != null && e.listPriceCop > e.priceCop;
    if (
      claimsDiscount &&
      (e.pricePerBaseCop > cheapest.pricePerBaseCop * 1.05 ||
        (e.habitualPricePerBaseCop != null && e.pricePerBaseCop >= e.habitualPricePerBaseCop * 1.05))
    ) {
      e.fakeDiscount = true;
    }
  }

  const savingsPercent =
    second.pricePerBaseCop > 0
      ? Math.round(((second.pricePerBaseCop - cheapest.pricePerBaseCop) / second.pricePerBaseCop) * 100)
      : 0;
  const refUnits = Math.max(cheapest.baseAmount, second.baseAmount);
  const savingsCop = Math.round((second.pricePerBaseCop - cheapest.pricePerBaseCop) * refUnits);
  const packageDiffCop = Math.abs(second.priceCop - cheapest.priceCop);

  // Cheaper alternative in PriceBook (same aisle/category and same baseUnit, excluding matched candidates)
  const candidateBookIds = new Set(valid.map((c) => c.priceBookId).filter(Boolean));
  const candidateNames = new Set(valid.map((c) => (c.label ? norm(c.label) : '')).filter(Boolean));
  const aislesPresent = new Set(valid.map((c) => c.aisle).filter(Boolean));
  let cheaperAlternativeInBook: CheaperBookAlternative | undefined;
  for (const entry of book) {
    if (candidateBookIds.has(entry.id) || candidateNames.has(norm(entry.name))) continue;
    if (aislesPresent.size > 0 && !aislesPresent.has(entry.aisle)) continue;
    const normed = entryPricePerBase(entry);
    if (!normed || normed.baseUnit !== baseUnit) continue;
    if (normed.pricePerBaseCop < cheapest.pricePerBaseCop * 0.92) {
      if (!cheaperAlternativeInBook || normed.pricePerBaseCop < cheaperAlternativeInBook.pricePerBaseCop) {
        cheaperAlternativeInBook = {
          entryId: entry.id,
          name: entry.name,
          pricePerBaseCop: normed.pricePerBaseCop,
          baseUnit,
          store: entry.store,
        };
      }
    }
  }

  // Health / nutrition check
  const withSodium = evaluated.filter((e) => e.nutrition?.sodiumMgPer100g != null);
  const healthiest =
    withSodium.length >= 2
      ? [...withSodium].sort((a, b) => (a.nutrition!.sodiumMgPer100g ?? 0) - (b.nutrition!.sodiumMgPer100g ?? 0))[0]
      : undefined;

  const allExpensive = evaluated.every((e) => e.dealStatus === 'expensive');
  const cheapestHasHighSodium = careAboutSodium && cheapest.sodiumVerdict === 'avoid';
  const healthierAlternative =
    cheapestHasHighSodium && healthiest && healthiest.id !== cheapest.id && healthiest.sodiumVerdict !== 'avoid'
      ? healthiest
      : undefined;

  const reasons: string[] = [];
  let verdictTone: VerdictTone = 'clear_winner';
  let recommendedId: string | undefined = cheapest.id;
  let headline = '';

  if (allExpensive) {
    verdictTone = 'wait_expensive';
    recommendedId = cheapest.id;
    const refHabitual = cheapest.habitualPriceCop ? fmtCop(cheapest.habitualPriceCop) : 'menos';
    headline = `Ambos están más caros de lo que sueles pagar (${refHabitual} habitual). Si no es urgente, espera descuento o lleva el más pequeño.`;
    reasons.push(`${cheapest.displayName} es el menos caro hoy (${fmtCop(cheapest.pricePerBaseCop)} por ${baseLabel(baseUnit)}).`);
  } else if (healthierAlternative) {
    verdictTone = 'tradeoff';
    recommendedId = healthierAlternative.id;
    const extraCop = Math.max(0, Math.round((healthierAlternative.pricePerBaseCop - cheapest.pricePerBaseCop) * cheapest.baseAmount));
    headline = `${cheapest.displayName} ahorra ${fmtCop(extraCop)}, pero ${healthierAlternative.displayName} tiene mucho menos sodio. Si hoy cuidas el sodio, conviene ${healthierAlternative.displayName}.`;
    reasons.push(
      `${cheapest.displayName}: ${cheapest.nutrition?.sodiumMgPer100g} mg sodio/100 g (alto) vs ${healthierAlternative.nutrition?.sodiumMgPer100g} mg en ${healthierAlternative.displayName}.`,
    );
    if (savingsPercent > 0) {
      reasons.push(`Diferencia de precio real: ${savingsPercent}% por ${baseLabel(baseUnit)}.`);
    }
  } else if (savingsPercent <= 6 && packageDiffCop <= 500 && !cheapestHasHighSodium) {
    verdictTone = 'dont_overthink';
    recommendedId = cheapest.id;
    headline = `No te compliques: la diferencia es mínima (${fmtCop(Math.max(savingsCop, packageDiffCop))}). Llévate el que más te provoque.`;
    reasons.push(
      `${cheapest.displayName} (${fmtCop(cheapest.pricePerBaseCop)}/${baseLabel(baseUnit)}) y ${second.displayName} (${fmtCop(second.pricePerBaseCop)}/${baseLabel(baseUnit)}) cuestan casi lo mismo.`,
    );
  } else {
    verdictTone = 'clear_winner';
    recommendedId = cheapest.id;
    const sodiumBonus =
      healthiest?.id === cheapest.id && withSodium.length >= 2 ? ' y además tiene menos sodio' : '';
    headline = `Conviene más ${cheapest.displayName}: sale ${savingsPercent}% más barata por ${baseLabel(baseUnit)}${sodiumBonus}.`;
    if (savingsCop > 0) {
      const refUnitText =
        baseUnit === '100g'
          ? `${Math.round(refUnits * 100)} g`
          : baseUnit === '100ml'
            ? `${Math.round(refUnits * 100)} ml`
            : `${refUnits} ${baseUnit}`;
      reasons.push(`Te ahorras ${fmtCop(savingsCop)} por cada ${refUnitText}.`);
    }
    if (cheapest.dealStatus === 'good_deal') {
      reasons.push('Buena oferta frente a tu precio habitual en el libro.');
    }
  }

  const fakeItem = evaluated.find((e) => e.fakeDiscount);
  if (fakeItem && reasons.length < 3) {
    reasons.push(`Ojo: el descuento de ${fakeItem.displayName} sigue saliendo más caro por ${baseLabel(baseUnit)}.`);
  }
  if (cheaperAlternativeInBook && reasons.length < 3) {
    reasons.push(
      `En tu libro tienes ${cheaperAlternativeInBook.name} a ${fmtCop(cheaperAlternativeInBook.pricePerBaseCop)} por ${baseLabel(baseUnit)}.`,
    );
  }

  return {
    comparable: true,
    baseUnit,
    candidates: evaluated,
    verdictTone,
    recommendedId,
    cheapestId: cheapest.id,
    healthiestId: healthiest?.id,
    savingsCop,
    savingsPercent,
    headline,
    reasons: reasons.slice(0, 3),
    cheaperAlternativeInBook,
  };
}
