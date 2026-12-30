import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, ChefHat, HeartPulse, Scale, X } from 'lucide-react';
import { computeShoppingItemTotalCop, computeShoppingSummary } from '@laifos/core';
import { timing } from '../../lib/motion';
import { Skeleton } from '../../components/ui/Skeleton';
import { Button } from './Controls';
import { askShoppingAssist, type ShoppingAssistKind, type SodiumSwapSuggestion } from './ask';
import { useCurrency } from './currency';
import { normalized } from './presentation';
import type { Controls } from './types';

interface NudgeSpec {
  id: string;
  kind: ShoppingAssistKind;
  headline: string;
  cta: string;
  payload: string;
}

export function ShoppingAiNudge({
  data: { list },
  prefs,
  vault,
  save,
  store,
  notify,
}: Controls & { store: boolean; notify: (msg: string) => void }) {
  const { money } = useCurrency();
  const reduced = useReducedMotion();
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [confirmingId, setConfirmingId] = useState('');
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<{ id: string; text?: string; swaps?: SodiumSwapSuggestion[] } | null>(null);
  const [error, setError] = useState('');

  const pending = list.items.filter((x) => !x.inCart);
  const summary = computeShoppingSummary(list.items, list.budgetCop);
  const highSodiumNoSwap = prefs.careAboutSodium
    ? pending.filter((x) => x.nutrition?.healthVerdict === 'avoid' && !x.lowSodiumSwap)
    : [];

  let nudge: NudgeSpec | null = null;
  const activeTotalCop = store ? summary.inCartTotalCop : summary.estimatedTotalCop;
  const activeOverCop = list.budgetCop != null ? Math.max(0, activeTotalCop - list.budgetCop) : 0;
  if (list.budgetCop != null && activeOverCop > 0) {
    const pricedLines = list.items
      .filter((x) => (!store || x.inCart) && (x.confirmedPriceCop ?? x.estimatedPriceCop) != null)
      .map((x) => `- ${x.name}: ${money(computeShoppingItemTotalCop(x))}`);
    nudge = {
      id: `budget:${store ? 'store' : 'plan'}:${activeOverCop}:${list.items.length}`,
      kind: 'budget',
      headline: `Te pasas por ${money(activeOverCop)}`,
      cta: 'Ajustar con IA',
      payload: [
        `Presupuesto: ${money(list.budgetCop)}. Total actual: ${money(activeTotalCop)} (exceso ${money(activeOverCop)}).`,
        'Productos:',
        ...pricedLines,
      ].join('\n'),
    };
  } else if (highSodiumNoSwap.length > 0) {
    const names = highSodiumNoSwap.map((x) => x.name);
    nudge = {
      id: `sodium:${names.join(',')}`,
      kind: 'sodium',
      headline:
        highSodiumNoSwap.length === 1
          ? `${highSodiumNoSwap[0].name} es alto en sodio`
          : `${highSodiumNoSwap.length} productos altos en sodio sin alternativa`,
      cta: 'Sugerir cambio',
      payload: `Productos altos en sodio en mi lista: ${names.join(', ')}.`,
    };
  } else if (!store && pending.length >= 3) {
    const names = pending.slice(0, 12).map((x) => x.name);
    nudge = {
      id: `cook:${names.join(',')}`,
      kind: 'cook_ideas',
      headline: '¿Ideas rápidas con lo que ya tienes en lista?',
      cta: 'Ver 2 ideas',
      payload: `Ingredientes en mi lista: ${names.join(', ')}.`,
    };
  }

  if (!nudge || dismissedIds.includes(nudge.id)) return null;
  const active = nudge;
  const activeAnswer = answer?.id === active.id ? answer : null;
  const quickPreview = prefs.proactiveAi && active.payload.length <= 100;
  const isConfirming = confirmingId === active.id;

  async function runAssist() {
    setConfirmingId('');
    setLoading(true);
    setError('');
    try {
      const res = await askShoppingAssist(vault, active.kind, active.payload);
      setAnswer({ id: active.id, ...res });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'No pudimos consultar ahora.');
    } finally {
      setLoading(false);
    }
  }

  function handleActionClick() {
    setError('');
    if (quickPreview) {
      void runAssist();
    } else {
      setConfirmingId(isConfirming ? '' : active.id);
    }
  }

  async function applySwaps(swaps: SodiumSwapSuggestion[]) {
    if (!swaps.length) return;
    const swapMap = new Map(swaps.map((s) => [normalized(s.name), s.swap.trim()]));
    const nextItems = list.items.map((item) => {
      const match = swapMap.get(normalized(item.name));
      return match ? { ...item, lowSodiumSwap: match } : item;
    });
    if (await save({ list: { ...list, items: nextItems } })) {
      setAnswer(null);
      notify('Alternativas bajas en sodio guardadas');
    }
  }

  const Icon = active.kind === 'budget' ? Scale : active.kind === 'sodium' ? HeartPulse : ChefHat;

  return (
    <AnimatePresence initial={false}>
      <motion.div
        key={active.id}
        className="ai-nudge"
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
        transition={timing.quick}
      >
        <div className="ai-nudge-row">
          <span className="ai-nudge-label">
            <Icon size={15} className="ai-nudge-icon" aria-hidden />
            <span>{quickPreview ? active.payload : active.headline}</span>
          </span>
          <div className="ai-nudge-actions">
            {!activeAnswer && (
              <Button className="ai-nudge-cta" disabled={loading} onClick={handleActionClick}>
                {loading ? 'Pensando…' : quickPreview ? 'Enviar a IA' : active.cta}
                {!loading && <ArrowRight size={13} />}
              </Button>
            )}
            <Button
              className="ai-nudge-dismiss"
              aria-label="Ocultar sugerencia"
              onClick={() => {
                setDismissedIds((prev) => [...prev, active.id]);
                setConfirmingId('');
                setError('');
              }}
            >
              <X size={14} />
            </Button>
          </div>
        </div>

        {isConfirming && !loading && (
          <div className="ai-nudge-panel">
            <small className="whitespace-pre-wrap">{active.payload}</small>
            <div className="bar">
              <Button onClick={() => setConfirmingId('')}>Cancelar</Button>
              <Button variant="primary" onClick={() => void runAssist()}>
                Enviar a IA
              </Button>
            </div>
          </div>
        )}

        {loading && <Skeleton kind="ai-thinking" immediate label="Preparando sugerencia…" />}
        {error && <p role="alert" className="ai-nudge-error">{error}</p>}

        {activeAnswer?.text && (
          <div className="ai-nudge-panel">
            <p className="ai-nudge-answer">{activeAnswer.text}</p>
          </div>
        )}

        {activeAnswer?.swaps && activeAnswer.swaps.length > 0 && (
          <div className="ai-nudge-panel">
            <ul className="ai-nudge-swaps">
              {activeAnswer.swaps.map((s) => (
                <li key={s.name}>
                  <strong>{s.name}</strong> → {s.swap}
                </li>
              ))}
            </ul>
            <div className="bar">
              <Button variant="primary" onClick={() => void applySwaps(activeAnswer.swaps!)}>
                <Check size={14} />
                Guardar alternativas
              </Button>
            </div>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
