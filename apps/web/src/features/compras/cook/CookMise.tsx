import { useState } from 'react';
import { scaleIngredientLabel, type ShoppingGroup } from '@laifos/core';
import { TactileCheck } from '../../../components/ui/TactileCheck';
import { Button } from '../Controls';

export function CookMise({
  items,
  scale = 1,
  onStart,
  onSkip,
}: {
  items: ShoppingGroup['items'];
  scale?: number;
  onStart: () => void;
  onSkip: () => void;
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
      <div className="cook-step-eyebrow">Antes de encender el fuego</div>
      <h2 className="cook-step-title">Alista esto primero</h2>
      <ul className="cook-mise-list">
        {items.map((item, idx) => {
          const key = `${idx}-${item.name}`;
          const isChecked = checked.has(key);
          return (
            <li key={key}>
              <button
                type="button"
                className="cook-mise-row"
                aria-pressed={isChecked}
                onClick={() => toggle(key)}
              >
                <TactileCheck checked={isChecked} size={20} />
                <span className={isChecked ? 'is-checked' : ''}>
                  {scaleIngredientLabel(item.quantity, item.unit, item.name, scale)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="cook-mise-actions">
        <Button variant="primary" className="cook-btn-lg" onClick={onStart}>
          Ya tengo todo, empezar
        </Button>
        <Button className="cook-btn-skip" onClick={onSkip}>
          Saltar este paso
        </Button>
      </div>
    </div>
  );
}
