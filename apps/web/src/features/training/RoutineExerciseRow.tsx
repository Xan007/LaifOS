import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import type { CalisthenicsExercise, WorkoutTemplateExercise } from '@laifos/core';
import { SPRING_TACTILE } from '../../lib/motion';

export function RoutineExerciseRow({
  item,
  exercise,
  index,
  total,
  isMobility = false,
  onUpdate,
  onMove,
  onRemove,
}: {
  item: WorkoutTemplateExercise;
  exercise?: CalisthenicsExercise;
  index: number;
  total: number;
  isMobility?: boolean;
  onUpdate: (patch: Partial<WorkoutTemplateExercise>) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const isHold = isMobility || exercise?.mode === 'hold';
  return (
    <motion.li layout="position" transition={SPRING_TACTILE} className="space-y-2 py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--ink)]">
          {exercise?.name ?? 'Ejercicio'}
        </span>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            aria-label="Subir"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            className="grid size-7 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] hover:text-[var(--ink)] disabled:opacity-30"
          >
            <ArrowUp size={13} />
          </button>
          <button
            type="button"
            aria-label="Bajar"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            className="grid size-7 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] hover:text-[var(--ink)] disabled:opacity-30"
          >
            <ArrowDown size={13} />
          </button>
          <button
            type="button"
            aria-label="Quitar"
            onClick={onRemove}
            className="grid size-7 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] hover:text-[var(--tr-muscle-pain)]"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
      <div className="flex items-center gap-2 text-xs text-[var(--ink-faint)]">
        {!isMobility && (
          <>
            <input
              type="number"
              aria-label="Series"
              min={1}
              max={20}
              value={item.targetSets}
              onChange={(e) => onUpdate({ targetSets: Math.max(1, Number(e.target.value) || 1) })}
              className="w-12 rounded-xl bg-[var(--bg-inset)] px-2 py-1.5 text-center text-sm font-medium tabular-nums text-[var(--ink)]"
            />
            <span>×</span>
          </>
        )}
        <input
          type="number"
          aria-label={isHold ? 'Segundos' : 'Repeticiones'}
          min={1}
          max={600}
          value={item.targetRepsOrSec}
          onChange={(e) => onUpdate({ targetRepsOrSec: Math.max(1, Number(e.target.value) || 1) })}
          className="w-14 rounded-xl bg-[var(--bg-inset)] px-2 py-1.5 text-center text-sm font-medium tabular-nums text-[var(--ink)]"
        />
        <span>{isHold ? 's' : 'reps'}</span>
        {isMobility && <span className="ml-1 text-[11px]">(5 s cambio)</span>}
      </div>
    </motion.li>
  );
}
