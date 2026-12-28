import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Pencil } from 'lucide-react';
import { computeShoppingSummary } from '@laifos/core';
import { EASE_EDITORIAL, SPRING_GENTLE } from '../../lib/motion';
import { RollingNumber } from '../../components/ui/RollingNumber';
import { Button, Input } from './Controls';
import { ShoppingHeaderActions } from './ShoppingHeaderActions';
import { useCurrency } from './currency';
import { type Controls } from './types';

export { ShoppingHeaderActions };

export function AnimatedCop({ value }: { value: number }) {
  const { money } = useCurrency();
  const formatted = money(value);
  return <RollingNumber value={formatted} ariaLabel={formatted} />;
}

export function Budget({
  data: { list },
  save,
  store,
}: Controls & {
  store: boolean;
}) {
  const fx = useCurrency();
  const { money } = fx;
  const reduced = useReducedMotion();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [invalid, setInvalid] = useState('');

  const { items, budgetCop } = list;
  const s = computeShoppingSummary(items, budgetCop);
  const total = store ? s.inCartTotalCop : s.estimatedTotalCop;
  const left = budgetCop == null ? undefined : budgetCop - total;
  const fraction = (n: number) => (budgetCop == null ? 0 : Math.min(1, n / (budgetCop || 1)));

  function startEdit() {
    setDraft(fx.formattedInput(budgetCop));
    setInvalid('');
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setInvalid('');
  }

  async function commitEdit() {
    if (invalid) return;
    const trimmed = draft.trim();
    if (!trimmed) {
      setEditing(false);
      setInvalid('');
      await save({ list: { ...list, budgetCop: undefined } });
      return;
    }
    const parsed = fx.parse(trimmed, budgetCop);
    if (parsed == null) {
      setInvalid(`Ingresa un monto válido en ${fx.code}`);
      return;
    }
    setEditing(false);
    setInvalid('');
    await save({ list: { ...list, budgetCop: parsed } });
  }

  return (
    <div className="market-top">
      <div className="budget-row">
        <div className="budget-left" aria-live="polite">
          <div className="budget-headline">
            <AnimatedCop value={total} />
            {!editing && (
              <Button className="budget-edit-trigger" aria-label="Editar presupuesto" onClick={startEdit}>
                <span>{budgetCop == null ? 'Fijar presupuesto' : `de ${money(budgetCop)}`}</span>
                <Pencil size={12} />
              </Button>
            )}
          </div>
          {store && <span className="budget-caption">En carrito</span>}
        </div>

        <div className="budget-right">
          {left != null && (
            <span className={`budget-remaining ${left < 0 ? 'avoid' : ''}`}>
              {left < 0 ? 'Te pasas por ' : 'Quedan '}
              {money(Math.abs(left))}
            </span>
          )}
          {!!s.unpricedCount && (
            <span className="budget-unpriced">
              {s.unpricedCount === 1 ? '1 sin precio' : `${s.unpricedCount} sin precio`}
            </span>
          )}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {editing && (
          <motion.form
            key="budget-editor"
            className="budget-editor"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -5 }}
            transition={reduced ? { duration: 0.01 } : { duration: 0.18, ease: EASE_EDITORIAL }}
            onSubmit={(e) => {
              e.preventDefault();
              void commitEdit();
            }}
          >
            <div className="budget-editor-inner">
              <div className="budget-input-wrap">
                <span className="budget-prefix" aria-hidden="true">
                  {fx.symbol}
                </span>
                <Input
                  autoFocus
                  aria-label={`Presupuesto en ${fx.code}`}
                  placeholder="1.000.000"
                  inputMode="numeric"
                  maxLength={16}
                  aria-invalid={Boolean(invalid)}
                  value={draft}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const negative = /[-−]/.test(raw);
                    setInvalid(negative ? `El presupuesto debe ser ${fx.symbol}0 o mayor` : '');
                    setDraft(negative ? raw : fx.formatDraft(raw));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      cancelEdit();
                    }
                  }}
                />
              </div>
              <div className="budget-editor-actions">
                <Button type="button" className="budget-cancel" onClick={cancelEdit}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" className="budget-save" disabled={Boolean(invalid)}>
                  Guardar
                </Button>
              </div>
            </div>
            {invalid && <p role="alert" className="budget-error">{invalid}</p>}
          </motion.form>
        )}
      </AnimatePresence>

      {budgetCop != null && (
        <motion.div className={'track ' + (left != null && left < 0 ? 'exceeded' : '')} aria-hidden>
          <motion.div
            className="forecast"
            animate={{ scaleX: fraction(s.estimatedTotalCop) }}
            transition={SPRING_GENTLE}
          />
          <motion.div
            className="paid"
            animate={{ scaleX: fraction(s.inCartTotalCop) }}
            transition={SPRING_GENTLE}
          />
        </motion.div>
      )}
    </div>
  );
}
