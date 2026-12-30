import { useState } from 'react';
import {
  resolveIngredientRecipeAmount,
  scaleIngredientLabel,
  type CookActiveSwap,
  type PriceBookEntry,
  type ShoppingGroup,
} from '@laifos/core';
import { TactileCheck } from '../../../components/ui/TactileCheck';
import { Button } from '../Controls';
import { measure } from '../presentation';

function formatCookIngredient(
  item: ShoppingGroup['items'][number],
  scale: number,
  book: PriceBookEntry[],
  activeSwaps?: readonly CookActiveSwap[],
): { text: string; swapped?: boolean } {
  const hasSwap = activeSwaps?.some(
    (s) => s.originalName.toLowerCase() === item.name.toLowerCase(),
  );
  if (item.recipeQuantity != null || item.recipeUnit != null || hasSwap) {
    const resolved = resolveIngredientRecipeAmount(item, scale, activeSwaps);
    return { text: resolved.displayText, swapped: Boolean(resolved.swappedFrom) };
  }
  const scaledItem =
    scale === 1 ? item : { ...item, quantity: Number((item.quantity * scale).toFixed(3)) };
  const amount = measure(scaledItem, book);
  if (amount) return { text: `${amount} ${item.name}`.trim() };
  return { text: scaleIngredientLabel(item.quantity, item.unit, item.name, scale) };
}

export function CookMise({
  items,
  equipment,
  book = [],
  scale = 1,
  activeSwaps,
  onStart,
}: {
  items: ShoppingGroup['items'];
  equipment?: readonly string[];
  book?: PriceBookEntry[];
  scale?: number;
  activeSwaps?: readonly CookActiveSwap[];
  onStart: () => void;
  onSkip?: () => void;
}) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());

  function toggle(key: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <div className="cook-mise">
      {!!equipment?.length && (
        <section className="cook-mise-section" aria-label="Utensilios">
          <h2 className="cook-mise-heading">Utensilios</h2>
          <ul className="cook-mise-list">
            {equipment.map((tool, idx) => {
              const key = `eq-${idx}-${tool}`;
              const isChecked = checked.has(key);
              return (
                <li key={key}>
                  <button
                    type="button"
                    className="cook-mise-row"
                    aria-pressed={isChecked}
                    onClick={() => toggle(key)}
                  >
                    <span className={`cook-mise-check ${isChecked ? 'is-checked' : ''}`}>
                      <TactileCheck checked={isChecked} size={15} />
                    </span>
                    <span className={isChecked ? 'is-checked' : ''}>{tool}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <h2 className="cook-step-title">Ingredientes</h2>
      <ul className="cook-mise-list">
        {items.map((item, idx) => {
          const key = `${idx}-${item.name}`;
          const isChecked = checked.has(key);
          const formatted = formatCookIngredient(item, scale, book, activeSwaps);
          return (
            <li key={key}>
              <button
                type="button"
                className="cook-mise-row"
                aria-pressed={isChecked}
                onClick={() => toggle(key)}
              >
                <span className={`cook-mise-check ${isChecked ? 'is-checked' : ''}`}>
                  <TactileCheck checked={isChecked} size={15} />
                </span>
                <span className={`cook-mise-label ${isChecked ? 'is-checked' : ''}`}>
                  <span>{formatted.text}</span>
                  {item.pantryStaple && <small className="cook-mise-tag">Despensa</small>}
                  {formatted.swapped && <small className="cook-mise-tag">Reemplazo</small>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="cook-mise-actions">
        <Button variant="primary" className="cook-btn-lg" onClick={onStart}>
          Empezar
        </Button>
      </div>
    </div>
  );
}
