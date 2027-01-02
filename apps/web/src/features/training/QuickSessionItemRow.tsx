import { motion, useReducedMotion } from 'motion/react';
import { Minus, Plus, X } from 'lucide-react';
import { QUICK_SESSION_PATTERNS, type QuickSessionDraftItem } from '@laifos/core';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

function CompactStepper({
  value,
  unit,
  step,
  min,
  max,
  ariaLabel,
  onChange,
}: {
  value: number;
  unit: string;
  step: number;
  min: number;
  max: number;
  ariaLabel: string;
  onChange: (next: number) => void;
}) {
  return (
    <div className="inline-flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        aria-label={`Restar ${ariaLabel}`}
        disabled={value <= min}
        onClick={() => {
          triggerHaptic('selection');
          onChange(Math.max(min, value - step));
        }}
        className="tr-press grid size-8 !min-h-8 !min-w-8 shrink-0 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink)] transition-colors hover:bg-[var(--line)] disabled:opacity-35"
      >
        <Minus size={13} />
      </button>
      <input aria-label={ariaLabel} inputMode="numeric" key={value}
        defaultValue={value} onFocus={event => event.currentTarget.select()}
        onBlur={event => {
          const raw = event.currentTarget.value.trim();
          const next = /^\d+$/.test(raw) ? Math.min(max, Math.max(min, Number(raw))) : value;
          event.currentTarget.value = String(next);
          onChange(next);
        }}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
        className="h-9 w-11 rounded-lg bg-[var(--bg-inset)] text-center font-semibold tabular-nums" />
      <button
        type="button"
        aria-label={`Sumar ${ariaLabel}`}
        disabled={value >= max}
        onClick={() => {
          triggerHaptic('selection');
          onChange(Math.min(max, value + step));
        }}
        className="tr-press grid size-8 !min-h-8 !min-w-8 shrink-0 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink)] transition-colors hover:bg-[var(--line)] disabled:opacity-35"
      >
        <Plus size={13} />
      </button>
      <span className="text-xs text-[var(--ink-soft)]">{unit}</span>
    </div>
  );
}

export function QuickSessionItemRow({
  item,
  onUpdate,
  onRemove,
}: {
  item: QuickSessionDraftItem;
  onUpdate: (patch: Partial<QuickSessionDraftItem>) => void;
  onRemove: () => void;
}) {
  const reduced = useReducedMotion();
  const isHold = item.mode === 'hold';
  const repStep = isHold ? 5 : 1;
  const repUnit = isHold ? 'seg' : 'reps';
  const patternLabel = item.isAdHoc
    ? QUICK_SESSION_PATTERNS.find((p) => p.id === item.quickPattern)?.labelEs
    : undefined;

  const toggleDetailed = () => {
    triggerHaptic('selection');
    if (item.detailed) {
      const first = item.detailedSets[0] ?? item.repsOrSec;
      onUpdate({
        detailed: false,
        setsCount: Math.max(1, Math.min(20, item.detailedSets.length)),
        repsOrSec: first,
      });
      return;
    }
    onUpdate({
      detailed: true,
      detailedSets: Array.from({ length: item.setsCount }, () => item.repsOrSec),
    });
  };

  const updateDetailedSet = (idx: number, next: number) => {
    const copy = [...item.detailedSets];
    copy[idx] = next;
    onUpdate({ detailedSets: copy, setsCount: copy.length });
  };

  const removeDetailedSet = (idx: number) => {
    if (item.detailedSets.length <= 1) return;
    triggerHaptic('selection');
    const next = item.detailedSets.filter((_, i) => i !== idx);
    onUpdate({ detailedSets: next, setsCount: next.length });
  };

  const addDetailedSet = () => {
    if (item.detailedSets.length >= 20) return;
    triggerHaptic('selection');
    const last = item.detailedSets[item.detailedSets.length - 1] ?? item.repsOrSec;
    const next = [...item.detailedSets, last];
    onUpdate({ detailedSets: next, setsCount: next.length });
  };

  return (
    <motion.li
      layout="position"
      transition={reduced ? { duration: 0 } : SPRING_TACTILE}
      className="space-y-2 py-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-sm font-medium text-[var(--ink)]">{item.name}</span>
          {item.isAdHoc && <button type="button" className="text-xs text-[var(--accent)]"
            onClick={() => onUpdate({ mode: isHold ? 'reps' : 'hold' })}>
            {isHold ? 'Usar reps' : 'Usar segundos'}
          </button>}
          {patternLabel && (
            <span className="shrink-0 text-[11px] text-[var(--ink-faint)]">{patternLabel}</span>
          )}
        </div>
        <button
          type="button"
          aria-label={`Quitar ${item.name}`}
          onClick={() => {
            triggerHaptic('selection');
            onRemove();
          }}
          className="grid size-8 !min-h-8 !min-w-8 shrink-0 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
        >
          <X size={14} />
        </button>
      </div>

      {!item.detailed ? (
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <CompactStepper
              value={item.setsCount}
              unit={item.setsCount === 1 ? 'serie' : 'series'}
              step={1}
              min={1}
              max={20}
              ariaLabel={`series de ${item.name}`}
              onChange={(setsCount) => onUpdate({ setsCount })}
            />
            <span className="text-xs text-[var(--ink-faint)]" aria-hidden="true">
              ×
            </span>
            <CompactStepper
              value={item.repsOrSec}
              unit={repUnit}
              step={repStep}
              min={1}
              max={3600}
              ariaLabel={`${repUnit} de ${item.name}`}
              onChange={(repsOrSec) => onUpdate({ repsOrSec })}
            />
          </div>
          <button
            type="button"
            onClick={toggleDetailed}
            className="!min-h-8 !min-w-0 cursor-pointer px-1 text-xs text-[var(--ink-faint)] underline decoration-[var(--line)] underline-offset-4 transition-colors hover:text-[var(--ink)]"
          >
            Detallar series
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          {item.detailedSets.map((val, idx) => (
            <div key={idx} className="flex items-center justify-between gap-2">
              <span className="text-xs tabular-nums text-[var(--ink-soft)]">Serie {idx + 1}</span>
              <div className="flex items-center gap-1.5">
                <CompactStepper
                  value={val}
                  unit={repUnit}
                  step={repStep}
                  min={1}
                  max={3600}
                  ariaLabel={`${repUnit} serie ${idx + 1} de ${item.name}`}
                  onChange={(next) => updateDetailedSet(idx, next)}
                />
                {item.detailedSets.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Quitar serie ${idx + 1} de ${item.name}`}
                    onClick={() => removeDetailedSet(idx)}
                    className="grid size-7 !min-h-7 !min-w-7 shrink-0 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>
          ))}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              disabled={item.detailedSets.length >= 20}
              onClick={addDetailedSet}
              className="inline-flex !min-h-8 !min-w-0 cursor-pointer items-center gap-1 px-1 text-xs font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] disabled:opacity-40"
            >
              <Plus size={12} /> Serie
            </button>
            <button
              type="button"
              onClick={toggleDetailed}
              className="!min-h-8 !min-w-0 cursor-pointer px-1 text-xs text-[var(--ink-faint)] underline decoration-[var(--line)] underline-offset-4 hover:text-[var(--ink)]"
            >
              Vista compacta
            </button>
          </div>
        </div>
      )}
    </motion.li>
  );
}
