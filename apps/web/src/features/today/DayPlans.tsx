import { useMemo, useState, type CSSProperties } from 'react';
import type { Plan as CorePlan } from '@laifos/core';
import { ArrowUpRight, RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button, IconButton } from '../../components/ui/Controls';
import { springs, staggerDelay, timing, vaultEase } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { getTodayPlans, type PlanAttention } from '../plans/planDates';
import type { Plan as UiPlan } from '../plans/types';

const DISMISS_KEY = 'laifos.plan-nudge-dismissed';

function readDismissed(today: string): string[] {
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { date?: string; ids?: string[] };
    return parsed.date === today && Array.isArray(parsed.ids) ? parsed.ids : [];
  } catch {
    return [];
  }
}

function writeDismissed(today: string, ids: string[]) {
  try {
    window.localStorage.setItem(DISMISS_KEY, JSON.stringify({ date: today, ids }));
  } catch {
    /* ignore storage errors */
  }
}

function planTone(entry: PlanAttention): string {
  return entry.followTheme ? 'var(--accent)' : `oklch(0.68 0.14 ${entry.hue})`;
}

export function DayPlans({
  plans,
  today,
  onOpenPlans,
  onOpenPlan,
  onRestartPlan,
}: {
  plans: readonly (CorePlan | UiPlan)[];
  today: string;
  onOpenPlans?: () => void;
  onOpenPlan?: (planId: string) => void;
  onRestartPlan?: (planId: string) => void | Promise<unknown>;
}) {
  const reduced = useReducedMotion();
  const [dismissed, setDismissed] = useState<string[]>(() => readDismissed(today));
  const [restartingId, setRestartingId] = useState<string | null>(null);

  const items = useMemo(() => {
    const all = getTodayPlans(plans, today).filter((entry) => !dismissed.includes(entry.id));
    const due = all.filter((entry) => entry.isDueToday);
    if (due.length >= 2) return due.slice(0, 3);
    const inProgress = all.filter((entry) => entry.kind === 'in-progress');
    const combined = [...due, ...inProgress].slice(0, 3);
    if (combined.length > 0) return combined;
    return all.filter((entry) => entry.kind === 'upcoming').slice(0, 1);
  }, [plans, today, dismissed]);

  if (items.length === 0) return null;

  function dismissForToday(id: string) {
    triggerHaptic('selection');
    setDismissed((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      writeDismissed(today, next);
      return next;
    });
  }

  async function handleRestart(id: string) {
    if (!onRestartPlan || restartingId) return;
    setRestartingId(id);
    try {
      triggerHaptic('light');
      await onRestartPlan(id);
      onOpenPlan?.(id);
    } finally {
      setRestartingId(null);
    }
  }

  return (
    <section aria-label="Planes para hoy" className="min-w-0 border-t border-[var(--line)] pt-5 pb-4">
      <div className="flex items-center justify-between">
        <Button
          onClick={onOpenPlans}
          className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-base font-semibold tracking-tight"
        >
          Planes
          {onOpenPlans && <ArrowUpRight size={14} className="text-[var(--ink-soft)]" />}
        </Button>
      </div>

      <div className="mt-0.5 space-y-1">
        <AnimatePresence initial={false} mode="popLayout">
          {items.map((entry, index) => {
            const tone = planTone(entry);
            const detail =
              entry.kind === 'new-round'
                ? entry.cue
                : entry.nextStep
                  ? `${entry.cue} — ${entry.nextStep}`
                  : entry.cue;

            return (
              <motion.div
                key={entry.id}
                layout={reduced ? false : 'position'}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: reduced ? 0 : 10, transition: timing.leave }}
                transition={{
                  duration: 0.22,
                  delay: reduced ? 0 : staggerDelay(index, 0.04, 0.12),
                  ease: vaultEase,
                  layout: springs.gentle,
                }}
                data-warm={entry.isDueToday ? 'true' : undefined}
                style={{ '--plan-tone': tone } as CSSProperties}
                className="calm-plan-row -mx-2.5 flex min-h-12 items-center gap-2 px-2.5 py-1.5"
              >
                {entry.kind === 'new-round' && !reduced && (
                  <span
                    aria-hidden
                    className="calm-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-1/2"
                    style={{
                      background: `linear-gradient(90deg, transparent, color-mix(in oklch, ${tone} 16%, transparent), transparent)`,
                    }}
                  />
                )}

                <button
                  type="button"
                  onClick={() => onOpenPlan?.(entry.id)}
                  className="relative z-10 flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl py-1 text-left active:scale-[0.99]"
                >
                  <span
                    aria-hidden
                    className="h-4 w-1 shrink-0 rounded-full"
                    style={{
                      background: tone,
                      opacity: entry.isDueToday ? 0.85 : 0.45,
                    }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="relative inline-block max-w-full truncate pb-0.5 text-sm font-medium text-[var(--ink)]">
                        {entry.title}
                        {entry.isDueToday && (
                          <motion.span
                            aria-hidden
                            initial={reduced ? false : { scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ duration: 0.36, delay: 0.08 + index * 0.04, ease: vaultEase }}
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] origin-left rounded-full"
                            style={{
                              background: `linear-gradient(90deg, color-mix(in oklch, ${tone} 72%, transparent) 0%, color-mix(in oklch, ${tone} 22%, transparent) 82%, transparent 100%)`,
                            }}
                          />
                        )}
                      </span>
                      {entry.total > 0 && entry.kind !== 'new-round' && (
                        <span className="shrink-0 text-[11px] tabular-nums text-[var(--ink-soft)]">
                          {entry.completed}/{entry.total}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-[var(--ink-soft)]">
                      {detail}
                    </span>
                  </span>
                </button>

                {entry.kind === 'new-round' && onRestartPlan && (
                  <Button
                    variant="quiet"
                    disabled={restartingId === entry.id}
                    className="relative z-10 inline-flex min-h-9 shrink-0 items-center gap-1.5 bg-[var(--bg-elevated)] px-3 text-xs text-[var(--ink)]"
                    onClick={() => void handleRestart(entry.id)}
                  >
                    <RotateCcw size={13} />
                    {restartingId === entry.id ? 'Abriendo…' : 'Nueva vuelta'}
                  </Button>
                )}

                <IconButton
                  variant="compact"
                  aria-label={`Ocultar aviso de ${entry.title} por hoy`}
                  title="Ahora no"
                  className="calm-dismiss relative z-10 text-[var(--ink-faint)] hover:text-[var(--ink-soft)]"
                  onClick={() => dismissForToday(entry.id)}
                >
                  <X size={14} />
                </IconButton>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </section>
  );
}
