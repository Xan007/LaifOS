import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Check, Clock, Pencil, Plus, Users } from 'lucide-react';
import {
  calculateGroupTotalCop,
  findPrice,
  getEffectivePrice,
  mergeGroupsIntoShoppingList,
  upsertPriceBookFromItem,
  type ShoppingGroup,
} from '@laifos/core';
import { TactileCheck } from '../../components/ui/TactileCheck';
import { springs } from '../../lib/motion';
import { Button, Switcher } from './Controls';
import { useCurrency } from './currency';
import { measure } from './presentation';
import type { Controls } from './types';

function readCookedSteps(groupId: string): string[] {
  try {
    const raw = sessionStorage.getItem('laifos_cook_steps_' + groupId);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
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
  startCook?: (g: ShoppingGroup) => void;
}) {
  const { money } = useCurrency();
  const steps = group.steps ?? [];
  const hasSteps = steps.length > 0;
  const [tab, setTab] = useState<'ingredients' | 'steps'>(
    initialTab === 'steps' && hasSteps ? 'steps' : 'ingredients',
  );
  const [scale, setScale] = useState(1);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [cooked, setCooked] = useState<string[]>(() => readCookedSteps(group.id));

  useEffect(() => {
    try {
      sessionStorage.setItem('laifos_cook_steps_' + group.id, JSON.stringify(cooked));
    } catch {
      // Ignore storage quota errors in private browsing.
    }
  }, [group.id, cooked]);

  const scaledGroup: ShoppingGroup = {
    ...group,
    items: group.items.map((it) => ({ ...it, quantity: Number((it.quantity * scale).toFixed(3)) })),
  };
  const activeItems = scaledGroup.items.filter((it) => !excluded.includes(it.name));
  const totalCop = calculateGroupTotalCop({ ...scaledGroup, items: activeItems }, book);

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
            {group.prepMinutes != null && (
              <span>
                <Clock size={13} /> {group.prepMinutes} min
              </span>
            )}
            <span>
              <strong>{money(totalCop)}</strong>
            </span>
          </div>
          <Button className="recipe-edit-btn" onClick={() => edit(group)}>
            <Pencil size={14} />
            Editar
          </Button>
        </div>

        {hasSteps && (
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
              <small>Toca lo que ya tienes en casa</small>
            </div>
            <div>
              {scaledGroup.items.map((x, i) => {
                const kept = !excluded.includes(x.name);
                const cached = findPrice({ ...x, store: x.store ?? group.store }, book);
                const eff = cached ? getEffectivePrice(cached) : undefined;
                const unitPrice = eff?.priceCop ?? x.estimatedPriceCop;
                const priceSource = eff?.priceCop != null ? eff.source : unitPrice != null ? 'web' : 'none';
                const rowTotal = unitPrice != null ? Math.round(unitPrice * x.quantity) : undefined;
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
                      <small>{measure(x, book)}</small>
                    </span>
                    {rowTotal != null && (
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
              })}
            </div>
          </>
        ) : (
          <ol className="recipe-steps">
            {steps.map((step, idx) => {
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
        <Button variant="primary" onClick={() => startCook(group)}>
          Empezar a cocinar
        </Button>
      )}
      {tab === 'ingredients' && (
        <Button variant={hasSteps && startCook ? undefined : 'primary'} disabled={!activeItems.length} onClick={() => void sendToList()}>
          <Plus size={16} />
          Mandar faltantes a mi lista ({activeItems.length})
        </Button>
      )}
    </>
  );
}
