import { useState } from 'react';
import type { HabitBurnedLeaf, WeeklyQuotaStatus } from '@laifos/core';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronDown, Flame, Pause, Play } from 'lucide-react';
import { EASE_EDITORIAL, SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

const TARGET_OPTIONS: readonly { value: number | null; label: string }[] = [
  { value: null, label: 'Libre' },
  { value: 3, label: '3 días/sem' },
  { value: 4, label: '4 días/sem' },
  { value: 5, label: '5 días/sem' },
  { value: 7, label: 'Todos los días' },
];

const quietBtn =
  'inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]';

export interface WeeklyQuotaStripProps {
  quota: WeeklyQuotaStatus;
  accentColor: string;
  habitPaused: boolean;
  recentBurn?: HabitBurnedLeaf | null;
  onDismissBurn?: () => void;
  onOpenHistory?: () => void;
  onChangeTarget: (nextTarget: number | null) => void;
  onTogglePauseWeek: () => void;
}

export function WeeklyQuotaStrip({
  quota,
  accentColor,
  habitPaused,
  recentBurn,
  onDismissBurn,
  onOpenHistory,
  onChangeTarget,
  onTogglePauseWeek,
}: WeeklyQuotaStripProps) {
  const reduced = Boolean(useReducedMotion());
  const [pickerOpen, setPickerOpen] = useState(false);

  const pipCount = quota.target ?? Math.min(7, Math.max(3, quota.completed));
  const extraCount = quota.target !== null ? Math.max(0, quota.completed - quota.target) : 0;
  const summaryText = quota.isWeekPaused
    ? 'Semana en pausa'
    : quota.target === null
      ? quota.labelEs
      : quota.met
        ? 'Meta semanal lista'
        : `${quota.completed} de ${quota.target} esta semana`;

  return (
    <section aria-label="Meta semanal" className="mt-4 border-t border-[var(--line)] pt-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={pickerOpen}
          onClick={() => { triggerHaptic('selection'); setPickerOpen((o) => !o); }}
          className="inline-flex min-h-10 cursor-pointer items-center gap-2.5 rounded-full px-1.5 text-left transition-colors hover:bg-[var(--bg-inset)]"
        >
          <span className="flex items-center gap-1" aria-hidden="true">
            {Array.from({ length: pipCount }, (_, i) => {
              const filled = i < quota.completed;
              return (
                <motion.span
                  key={i}
                  initial={false}
                  animate={reduced ? { opacity: filled ? 1 : 0.45 } : { scale: filled ? 1 : 0.92, opacity: filled ? 1 : 0.55 }}
                  transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                  className={filled ? 'h-2.5 w-4 rounded-full' : 'h-2.5 w-4 rounded-full border border-[var(--line)] bg-transparent'}
                  style={filled ? { backgroundColor: quota.isWeekPaused ? 'var(--ink-faint)' : accentColor } : undefined}
                />
              );
            })}
            {extraCount > 0 && (
              <span className="ml-0.5 text-[11px] font-semibold tabular-nums" style={{ color: accentColor }}>
                +{extraCount}
              </span>
            )}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink)]">
            {quota.met && !quota.isWeekPaused && <Check size={13} style={{ color: accentColor }} />}
            <span>{summaryText}</span>
            <ChevronDown size={13} className={`text-[var(--ink-faint)] transition-transform ${pickerOpen ? 'rotate-180' : ''}`} />
          </span>
        </button>

        {quota.isWeekPaused && !habitPaused && (
          <button
            type="button"
            onClick={() => { triggerHaptic('selection'); onTogglePauseWeek(); }}
            className={quietBtn}
          >
            <Play size={12} />
            <span>Reanudar semana</span>
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {pickerOpen && (
          <motion.div
            initial={{ opacity: 0, y: reduced ? 0 : -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduced ? 0 : -4 }}
            transition={{ duration: reduced ? 0 : 0.18, ease: EASE_EDITORIAL }}
            role="group"
            aria-label="Cambiar meta semanal"
            className="mt-2.5 flex flex-wrap items-center gap-1.5 pb-1"
          >
            {TARGET_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                type="button"
                aria-pressed={quota.target === opt.value}
                onClick={() => { triggerHaptic('selection'); onChangeTarget(opt.value); setPickerOpen(false); }}
                className={`min-h-9 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors ${
                  quota.target === opt.value
                    ? 'bg-[var(--ink)] text-[var(--bg-canvas)]'
                    : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {quota.atRisk && quota.warningEs && (
        <div role="status" className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[oklch(0.72_0.13_72/0.3)] bg-[oklch(0.76_0.11_74/0.09)] px-3 py-2 text-xs">
          <p className="flex min-w-0 flex-1 items-start gap-1.5 text-[var(--ink)]">
            <Flame size={14} className="mt-0.5 shrink-0 text-[oklch(0.68_0.13_72)]" aria-hidden="true" />
            <span>{quota.warningEs}</span>
          </p>
          <button type="button" onClick={() => { triggerHaptic('selection'); onTogglePauseWeek(); }} className={quietBtn}>
            <Pause size={12} />
            <span>Pausar esta semana</span>
          </button>
        </div>
      )}

      {recentBurn && (
        <div role="status" className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[oklch(0.64_0.12_45/0.3)] bg-[oklch(0.68_0.10_48/0.08)] px-3 py-2 text-xs">
          <p className="flex min-w-0 flex-1 items-start gap-1.5 text-[var(--ink)]">
            <Flame size={14} className="mt-0.5 shrink-0 text-[oklch(0.62_0.14_42)]" aria-hidden="true" />
            <span>{recentBurn.reason}</span>
          </p>
          <div className="flex shrink-0 items-center gap-1">
            {onOpenHistory && <button type="button" onClick={onOpenHistory} className={quietBtn}>Ver historial</button>}
            {onDismissBurn && <button type="button" onClick={onDismissBurn} className={quietBtn}>Entendido</button>}
          </div>
        </div>
      )}
    </section>
  );
}
