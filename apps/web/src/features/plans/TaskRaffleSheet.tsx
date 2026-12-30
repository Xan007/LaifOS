import { Check, Dices, Focus, Timer } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { TodoItem } from '@laifos/core';
import { Bloom } from '../../components/ui/Completion';
import { Button } from '../../components/ui/Controls';
import { SPRING_TACTILE, timing, vaultEase } from '../../lib/motion';
import { TodaySheet } from '../today/TodaySheet';
import { useTaskRaffle } from './hooks/useTaskRaffle';

interface TaskRaffleSheetProps {
  todos: readonly TodoItem[];
  today: string;
  onClose: () => void;
  onComplete?: (item: TodoItem) => void | Promise<unknown>;
  onFocus?: (item: TodoItem) => void;
  onStartBlock?: (item: TodoItem) => void;
}

export function TaskRaffleSheet({
  todos,
  today,
  onClose,
  onComplete,
  onFocus,
  onStartBlock,
}: TaskRaffleSheetProps) {
  const reduced = useReducedMotion();
  const raffle = useTaskRaffle(todos, today, reduced, onComplete);
  const {
    candidates,
    excluded,
    pool,
    spinning,
    activeWinner,
    displayTask,
    rollId,
    busy,
    allIncluded,
    toggleItem,
    toggleAll,
    draw,
    markDone,
  } = raffle;

  return (
    <TodaySheet title="Sorteo" close={() => { if (!busy) onClose(); }}>
      <div className="grid min-w-0 gap-4">
        <div
          className="relative overflow-hidden rounded-2xl bg-[var(--bg-inset)] px-4 py-4 transition-colors duration-200"
          style={
            !spinning && activeWinner
              ? {
                  background:
                    'linear-gradient(135deg, color-mix(in oklch, var(--accent) 11%, var(--bg-inset)) 0%, var(--bg-inset) 76%)',
                }
              : undefined
          }
        >
          {!spinning && activeWinner && !reduced && (
            <span
              key={`sheen-${rollId}`}
              aria-hidden
              className="calm-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-1/2"
              style={{
                background:
                  'linear-gradient(90deg, transparent, color-mix(in oklch, var(--accent) 18%, transparent), transparent)',
              }}
            />
          )}
          {!spinning && activeWinner && (
            <div className="pointer-events-none absolute top-3 right-3 size-8">
              <Bloom key={rollId} color="var(--accent)" finish />
            </div>
          )}

          {displayTask ? (
            <div className="relative z-10 grid gap-3">
              <div className="min-h-12">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.p
                    key={spinning ? `spin-${displayTask.id}-${rollId}` : `win-${displayTask.id}-${rollId}`}
                    initial={
                      reduced
                        ? { opacity: 0.7 }
                        : spinning
                          ? { opacity: 0.35, y: 10, filter: 'blur(1.5px)' }
                          : { opacity: 0, y: 6, scale: 0.97, filter: 'blur(1.5px)' }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                    exit={
                      reduced
                        ? { opacity: 0 }
                        : { opacity: 0, y: -10, filter: 'blur(1.5px)' }
                    }
                    transition={
                      spinning
                        ? { duration: 0.055, ease: 'linear' }
                        : { duration: 0.24, ease: vaultEase }
                    }
                    className={`text-base font-semibold tracking-tight wrap-anywhere ${
                      spinning ? 'text-[var(--ink-soft)]' : 'text-[var(--ink)]'
                    }`}
                  >
                    {displayTask.text}
                  </motion.p>
                </AnimatePresence>
                {!spinning && activeWinner?.note && (
                  <motion.p
                    initial={reduced ? false : { opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={timing.quick}
                    className="mt-1 text-xs text-[var(--ink-soft)] wrap-anywhere"
                  >
                    {activeWinner.note}
                  </motion.p>
                )}
              </div>

              {!spinning && activeWinner && (
                <motion.div
                  initial={reduced ? false : { opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: 0.05, ease: vaultEase }}
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {onStartBlock && (
                    <Button
                      variant="primary"
                      disabled={busy}
                      className="inline-flex min-h-9 items-center gap-1.5"
                      onClick={() => {
                        onStartBlock(activeWinner);
                        onClose();
                      }}
                    >
                      <Timer size={14} />
                      Empezar bloque
                    </Button>
                  )}
                  {!onStartBlock && onFocus && (
                    <Button
                      variant="primary"
                      disabled={busy}
                      className="inline-flex min-h-9 items-center gap-1.5"
                      onClick={() => {
                        onFocus(activeWinner);
                        onClose();
                      }}
                    >
                      <Focus size={14} />
                      Enfocar
                    </Button>
                  )}
                  {onComplete && (
                    <Button
                      variant="quiet"
                      disabled={busy}
                      className="inline-flex min-h-9 items-center gap-1.5 bg-[var(--bg-canvas)] text-[var(--ink)]"
                      onClick={() => void markDone(activeWinner)}
                    >
                      <Check size={14} />
                      Hecho
                    </Button>
                  )}
                  {pool.length > 1 && (
                    <Button
                      variant="quiet"
                      disabled={busy}
                      className="ml-auto inline-flex min-h-9 items-center gap-1.5"
                      onClick={draw}
                    >
                      <Dices size={14} />
                      Otro
                    </Button>
                  )}
                </motion.div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-[var(--ink-soft)]">
                {pool.length === 0
                  ? 'Elige al menos uno'
                  : pool.length === 1
                    ? '1 listo'
                    : `${pool.length} en el sorteo`}
              </span>
              <Button
                variant="primary"
                disabled={pool.length === 0 || busy}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5"
                onClick={draw}
              >
                <motion.span
                  className="inline-flex"
                  animate={reduced ? undefined : { rotate: rollId * 180 }}
                  transition={SPRING_TACTILE}
                >
                  <Dices size={15} />
                </motion.span>
                Sortear
              </Button>
            </div>
          )}
        </div>

        {candidates.length > 0 ? (
          <div className="grid gap-1.5 border-t border-[var(--line)] pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--ink-soft)]">
                Participan ({pool.length})
              </span>
              <Button variant="quiet" className="!min-h-8 px-2.5 text-xs" onClick={toggleAll}>
                {allIncluded ? 'Quitar todos' : 'Todos'}
              </Button>
            </div>
            <ul className="max-h-[38dvh] divide-y divide-[var(--line)] overflow-y-auto">
              {candidates.map(({ item, tag }) => {
                const included = !excluded.has(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={included}
                      disabled={spinning}
                      onClick={() => toggleItem(item.id)}
                      className="flex min-h-11 w-full cursor-pointer items-center gap-3 py-2 text-left transition-opacity active:opacity-80"
                    >
                      <motion.span
                        aria-hidden
                        animate={reduced ? undefined : { scale: included ? 1 : 0.9 }}
                        transition={SPRING_TACTILE}
                        className={`grid size-[18px] shrink-0 place-items-center rounded-full border transition-colors ${
                          included
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'border-[var(--line)] bg-transparent'
                        }`}
                      >
                        {included && <Check size={11} strokeWidth={2.5} />}
                      </motion.span>
                      <span
                        className={`min-w-0 flex-1 text-sm wrap-anywhere transition-opacity ${
                          included ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] opacity-55'
                        }`}
                      >
                        {item.text}
                      </span>
                      {tag && (
                        <span className="shrink-0 text-[11px] text-[var(--ink-soft)]">{tag}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p className="py-4 text-center text-sm text-[var(--ink-soft)]">
            No hay pendientes disponibles por ahora.
          </p>
        )}
      </div>
    </TodaySheet>
  );
}
