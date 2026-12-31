import {
  nextTreeMilestone,
  REBIRTH_LEAF_THRESHOLD,
  TREE_STAGES,
} from '@laifos/core';
import { motion } from 'motion/react';
import { timing } from '../../lib/motion';
import type { VitalityInfo } from './leaves';

interface Props {
  count: number;
  vitality: VitalityInfo;
  color: string;
  reduce: boolean;
}

const STAGE_TICKS = TREE_STAGES.filter((s) => s.start > 0 && s.start < REBIRTH_LEAF_THRESHOLD);

export function TreeProgressBar({ count, vitality, color, reduce }: Props) {
  const capped = Math.min(count, REBIRTH_LEAF_THRESHOLD);
  const ratio = capped / REBIRTH_LEAF_THRESHOLD;
  const milestone = nextTreeMilestone(count);

  const fillColor =
    vitality.state === 'dormant'
      ? 'oklch(0.61 0.036 78)'
      : vitality.state === 'autumn'
        ? 'oklch(0.69 0.115 74)'
        : color;

  const milestoneText =
    count >= REBIRTH_LEAF_THRESHOLD
      ? 'Ciclo de 30 días completo'
      : milestone
        ? `${milestone.remaining === 1 ? 'Falta 1' : `Faltan ${milestone.remaining}`} para ${milestone.label}`
        : '';

  const showVitality = vitality.state !== 'vibrant' || vitality.reawakening;

  return (
    <div className="mx-auto mt-3 w-full max-w-xs space-y-1.5 px-1">
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className="font-medium tabular-nums text-[var(--ink)]">
          {count < REBIRTH_LEAF_THRESHOLD
            ? `${count} / ${REBIRTH_LEAF_THRESHOLD} hojas`
            : `${count} hojas`}
        </span>
        {milestoneText && (
          <span className="truncate text-[var(--ink-soft)]">{milestoneText}</span>
        )}
      </div>

      <div
        role="progressbar"
        aria-label="Progreso del árbol"
        aria-valuenow={capped}
        aria-valuemin={0}
        aria-valuemax={REBIRTH_LEAF_THRESHOLD}
        className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]"
      >
        <motion.div
          className="h-full origin-left rounded-full"
          style={{ backgroundColor: fillColor }}
          initial={false}
          animate={{ scaleX: ratio }}
          transition={reduce ? { duration: 0 } : timing.section}
        />
        {STAGE_TICKS.map((stage) => (
          <span
            key={stage.id}
            aria-hidden="true"
            style={{ left: `${(stage.start / REBIRTH_LEAF_THRESHOLD) * 100}%` }}
            className="pointer-events-none absolute inset-y-0 w-px bg-[var(--bg-canvas)]/60"
          />
        ))}
      </div>

      {showVitality && (
        <p className="flex items-center justify-center gap-1.5 pt-0.5 text-center text-[11px] text-[var(--ink-soft)]">
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: fillColor }}
          />
          <span>{vitality.label}</span>
        </p>
      )}
    </div>
  );
}
