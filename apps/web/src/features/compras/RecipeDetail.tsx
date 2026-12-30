import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Check, Clock, Pencil, Plus, Users } from 'lucide-react';
import {
  computeRecipeCostSummary,
  estimateRecipeNutritionPerServing,
  formatRecipeTimingSummary,
  mergeGroupsIntoShoppingList,
  resolveGroupItemPriceCop,
  resolveIngredientRecipeAmount,
  upsertPriceBookFromItem,
  type ShoppingGroup,
} from '@laifos/core';
import { TactileCheck } from '../../components/ui/TactileCheck';
import { springs } from '../../lib/motion';
import { Button, Switcher } from './Controls';
import { groupEstimate } from './pricing';
import { useCurrency } from './currency';
import { measure } from './presentation';
import { EFFORT_LABELS, MEAL_LABELS } from './RecipeFilters';
import type { Controls } from './types';
import { savedScale, scaledRecipe } from './cook/cookScale';
import { useRecipeVoicePrefetch } from './cook/useRecipeVoicePrefetch';

function readCookedSteps(groupId: string): string[] {
  try {
    const raw = sessionStorage.getItem('laifos_cook_steps_' + groupId);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function formatLastCooked(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (!Number.isFinite(days) || days < 0) return '';
  if (days === 0) return 'Cocinado hoy';
  if (days === 1) return 'Cocinado ayer';
  return `Hace ${days} días`;
}

export function RecipeDetail({
  data: { list, book },
  group,
  initialTab = 'ingredients',
  save,
  edit,
  loaded,
  startCook,
}: Controls & {
  group: ShoppingGroup;
  initialTab?: 'ingredients' | 'steps';
  edit: (g: ShoppingGroup) => void;
  loaded: (name: string) => void;
  startCook?: (g: ShoppingGroup, scale: number) => void;
}) {
  const { money } = useCurrency();
  const steps = group.steps ?? [];
  const hasSteps = steps.length > 0;
  const [tab, setTab] = useState<'ingredients' | 'steps'>(
    (initialTab === 'steps' || !group.items.length) && hasSteps ? 'steps' : 'ingredients',
  );
  const [scale, setScale] = useState(() => savedScale(group.id));
  const [excluded, setExcluded] = useState<string[]>(() =>
    group.items.filter((it) => it.pantryStaple).map((it) => it.name),
  );
  const [cooked, setCooked] = useState<string[]>(() => readCookedSteps(group.id));

  useEffect(() => {
    try {
      sessionStorage.setItem('laifos_cook_steps_' + group.id, JSON.stringify(cooked));
    } catch {
      // Ignore storage quota errors in private browsing.
    }
  }, [group.id, cooked]);

  const scaledGroup = scaledRecipe(group, scale);
  const scaledSteps = scaledGroup.steps ?? [];
  useRecipeVoicePrefetch(scaledSteps);
  const mainItems = scaledGroup.items.filter((it) => !it.pantryStaple);
  const pantryItems = scaledGroup.items.filter((it) => it.pantryStaple);
  const activeItems = scaledGroup.items.filter((it) => !excluded.includes(it.name));
  const estimate = groupEstimate({ ...scaledGroup, items: activeItems }, book, list.items, money);
  const costSummary = computeRecipeCostSummary(group, book, list.items, scale);
  const timing = formatRecipeTimingSummary(group);
  const nutrition = estimateRecipeNutritionPerServing(group, book);
  const lastCookedLabel = group.lastCookedAt ? formatLastCooked(group.lastCookedAt) : '';

  function toggleExclude(name: string) {
    setExcluded((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]));
  }

  function toggleStep(id: string) {
    setCooked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function sendToList() {
    if (!activeItems.length) return;
    let nextBook = book;
    for (const it of activeItems) {
      nextBook = upsertPriceBookFromItem(nextBook, {
        ...it,
        store: it.store ?? group.store ?? 'exito',
      }).book;
    }
    const items = mergeGroupsIntoShoppingList(list.items, [group], nextBook, {
      scale,
      excludeNames: excluded,
    });
    if (await save({ list: { ...list, items }, book: nextBook })) {
      loaded(group.name);
    }
  }

  const renderIngredientRow = (x: ShoppingGroup['items'][number], i: number) => {
    const kept = !excluded.includes(x.name);
    const resolved = resolveGroupItemPriceCop(x, group.store, book, list.items);
    const rowTotal = resolved.unitPriceCop != null ? resolved.totalCop : undefined;
    const priceSource = resolved.source;
    const displayMeasure =
      x.recipeQuantity != null || x.recipeUnit != null
        ? resolveIngredientRecipeAmount(x, 1).displayText.replace(x.name, '').trim()
        : measure(x, book);
    return (
      <Button
        key={x.name + '-' + i}
        className="ingredient recipe-ing-row"
        aria-pressed={kept}
        onClick={() => toggleExclude(x.name)}
      >
        <TactileCheck checked={kept} size={14} className="check" />
        <span className="grow">
          <span className="recipe-ing-name">{x.name}</span>
          <small>
            {displayMeasure}
            {!kept && <span className="recipe-have-tag">{x.pantryStaple ? 'Despensa' : 'Ya tengo'}</span>}
          </small>
        </span>
        {rowTotal != null && kept && (
          <span className={'price-pill ' + priceSource}>
            {priceSource === 'store' ? (
              <>
                <Check size={11} /> {money(rowTotal)}
              </>
            ) : (
              <>~{money(rowTotal)}</>
            )}
          </span>
        )}
      </Button>
    );
  };

  const secondaryMeta = [
    ...timing.breakdownParts,
    timing.restLeadLabel,
    group.effort ? EFFORT_LABELS[group.effort] : undefined,
    group.mealType ? MEAL_LABELS[group.mealType] : undefined,
    group.onePan ? '1 sartén' : undefined,
    costSummary.costPerServingCop != null ? `~${money(costSummary.costPerServingCop)}/porc` : undefined,
    nutrition?.proteinG != null ? `${nutrition.proteinG} g prot` : undefined,
    nutrition?.sodiumMg != null ? `${nutrition.sodiumMg} mg sodio` : undefined,
    lastCookedLabel || undefined,
  ].filter(Boolean);

  return (
    <>
      <div className="fields">
        <div className="recipe-meta-bar">
          <div className="meta">
            {group.servings != null && (
              <span>
                <Users size={13} /> {Math.round(group.servings * scale)} porciones
              </span>
            )}
            {timing.totalLabel && (
              <span>
                <Clock size={13} /> {timing.totalLabel}
              </span>
            )}
            {estimate && (
              <span>
                <strong>{estimate}</strong>
              </span>
            )}
          </div>
          <Button className="recipe-edit-btn" onClick={() => edit(group)}>
            <Pencil size={14} />
            Editar
          </Button>
        </div>

        {secondaryMeta.length > 0 && (
          <div className="recipe-submeta">{secondaryMeta.map((part) => <span key={part}>{part}</span>)}</div>
        )}

        {!!group.equipment?.length && (
          <div className="recipe-equipment-line">
            <small>Utensilios</small>
            <span>{group.equipment.join(', ')}</span>
          </div>
        )}

        {hasSteps && group.items.length > 0 && (
          <div className="modes recipe-tabs" role="tablist" aria-label="Vista de receta">
            {(
              [
                ['ingredients', `Ingredientes (${group.items.length})`],
                ['steps', `Paso a paso (${steps.length})`],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                role="tab"
                aria-selected={tab === key}
                aria-pressed={tab === key}
                onClick={() => setTab(key)}
              >
                {tab === key && (
                  <motion.span className="indicator" layoutId="recipe-detail-tab" transition={springs.snappy} />
                )}
                {label}
              </Button>
            ))}
          </div>
        )}

        {tab === 'ingredients' ? (
          <>
            <div className="recipe-controls">
              <Switcher
                label="Escalar porciones"
                current={scale}
                select={setScale}
                options={[1, 2, 4]}
                format={(n) => '×' + n}
              />
              <small>Desmarca lo que ya tienes</small>
            </div>
            <div>{mainItems.map(renderIngredientRow)}</div>
            {pantryItems.length > 0 && (
              <div className="recipe-pantry-group">
                <small className="recipe-pantry-label">Básicos de despensa</small>
                {pantryItems.map(renderIngredientRow)}
              </div>
            )}
          </>
        ) : (
          <ol className="recipe-steps">
            {scaledSteps.map((step, idx) => {
              const done = cooked.includes(step.id);
              return (
                <li key={step.id} className={done ? 'step-done' : ''}>
                  <Button
                    className="recipe-step-btn"
                    aria-pressed={done}
                    onClick={() => toggleStep(step.id)}
                  >
                    <TactileCheck checked={done} size={15} className="check" />
                    <div className="recipe-step-body">
                      <div className="recipe-step-head">
                        <span className="step-num">Paso {idx + 1}</span>
                        {step.durationMinutes != null && (
                          <span className="step-timer">
                            <Clock size={12} /> {step.durationMinutes} min
                          </span>
                        )}
                      </div>
                      <p>{step.text}</p>
                      {!!step.ingredients?.length && (
                        <small className="step-ing-list">{step.ingredients.join(', ')}</small>
                      )}
                      {step.tip && <small className="step-tip">{step.tip}</small>}
                    </div>
                  </Button>
                </li>
              );
            })}
          </ol>
        )}

        {group.notes && (
          <div className="recipe-notes">
            <h3>Notas</h3>
            <p>{group.notes}</p>
          </div>
        )}
      </div>

      {hasSteps && startCook && (
        <Button variant="primary" onClick={() => startCook(group, scale)}>
          Empezar a cocinar
        </Button>
      )}
      {tab === 'ingredients' && group.items.length > 0 && (
        <Button variant={hasSteps && startCook ? undefined : 'primary'} disabled={!activeItems.length} onClick={() => void sendToList()}>
          <Plus size={16} />
          Mandar faltantes a mi lista ({activeItems.length})
        </Button>
      )}
    </>
  );
}
