import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, MoreHorizontal } from 'lucide-react';
import type {
  CalisthenicsExercise,
  SupersetGroupInfo,
  WorkoutTemplateExercise,
} from '@laifos/core';
import { Popover } from '../../components/ui/Popover';
import { SPRING_TACTILE } from '../../lib/motion';

export function RoutineExerciseRow({
  item,
  exercise,
  index,
  total,
  isMobility = false,
  groupInfo,
  linkedWithNext = false,
  onUpdate,
  onMove,
  onLinkNext,
  onUnlink,
  onRemove,
}: {
  item: WorkoutTemplateExercise;
  exercise?: CalisthenicsExercise;
  index: number;
  total: number;
  isMobility?: boolean;
  groupInfo?: SupersetGroupInfo;
  linkedWithNext?: boolean;
  onUpdate: (patch: Partial<WorkoutTemplateExercise>) => void;
  onMove: (dir: -1 | 1) => void;
  onLinkNext?: () => void;
  onUnlink?: () => void;
  onRemove: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(
    Boolean(item.repRangeMin || item.repRangeMax || item.tempo),
  );
  const isHold = isMobility || exercise?.mode === 'hold';
  const canLinkNext = !isMobility && index < total - 1 && !linkedWithNext && Boolean(onLinkNext);
  const canUnlink = Boolean(groupInfo && onUnlink);

  const parseOptInt = (raw: string): number | undefined => {
    const n = Number(raw);
    return raw.trim() && Number.isFinite(n) && n >= 1 ? Math.min(600, Math.round(n)) : undefined;
  };

  return (
    <motion.li
      layout="position"
      transition={SPRING_TACTILE}
      className={`space-y-2 py-3 ${
        groupInfo ? 'border-l-2 border-l-[var(--accent)]/60 pl-3' : ''
      }`}
    >
      {groupInfo?.isFirst && (
        <span className="block text-[10px] font-medium tracking-[0.06em] uppercase text-[var(--accent)]">
          {groupInfo.labelEs}
        </span>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 flex-1 break-words text-base font-medium text-[var(--ink)]">
          {exercise?.name ?? 'Ejercicio'}
        </span>
        <div className="relative flex shrink-0 items-center gap-0.5">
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
            aria-label="Más opciones del ejercicio"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
            className="grid size-7 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            <MoreHorizontal size={14} />
          </button>
          <Popover open={menuOpen} onClose={() => setMenuOpen(false)} label="Opciones del ejercicio">
            <div className="flex min-w-44 flex-col gap-0.5 text-xs">
              {!isMobility && (
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); setDetailsOpen((v) => !v); }}
                  className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                >
                  {detailsOpen ? 'Ocultar' : 'Más ajustes'}
                </button>
              )}
              {canLinkNext && (
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); onLinkNext?.(); }}
                  className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                >
                  Unir en pareja
                </button>
              )}
              {canUnlink && (
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); onUnlink?.(); }}
                  className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                >
                  Separar
                </button>
              )}
              <button
                type="button"
                onClick={() => { setMenuOpen(false); onRemove(); }}
                className="cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--tr-muscle-pain)] hover:bg-[var(--bg-inset)]"
              >
                Quitar
              </button>
            </div>
          </Popover>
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
              className="w-12 min-h-12 rounded-xl bg-[var(--bg-inset)] px-2 py-1.5 text-center text-base font-medium tabular-nums text-[var(--ink)]"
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
          className="w-14 min-h-12 rounded-xl bg-[var(--bg-inset)] px-2 py-1.5 text-center text-base font-medium tabular-nums text-[var(--ink)]"
        />
        <span>{isHold ? 's' : 'reps'}</span>
        {isMobility && <span className="ml-1 text-xs">(5 s cambio)</span>}
      </div>

      {!isMobility && detailsOpen && (
        <div className="grid grid-cols-1 gap-3 pt-1 text-sm sm:grid-cols-3 text-[var(--ink-faint)]">
          <label className="space-y-1">
            <span>Rango ({isHold ? 's' : 'reps'})</span>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                max={600}
                placeholder="Min"
                value={item.repRangeMin ?? ''}
                onChange={(e) => onUpdate({ repRangeMin: parseOptInt(e.target.value) })}
                className="min-h-12 min-w-0 w-full rounded-lg bg-[var(--bg-inset)] px-2 py-1 text-center text-xs tabular-nums text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />
              <span>a</span>
              <input
                type="number"
                min={1}
                max={600}
                placeholder="Max"
                value={item.repRangeMax ?? ''}
                onChange={(e) => onUpdate({ repRangeMax: parseOptInt(e.target.value) })}
                className="min-h-12 min-w-0 w-full rounded-lg bg-[var(--bg-inset)] px-2 py-1 text-center text-xs tabular-nums text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />
            </div>
          </label>
          <label className="space-y-1">
            <span>Tempo</span>
            <input
              type="text"
              maxLength={24}
              placeholder="ej. 2-1-2"
              value={item.tempo ?? ''}
              onChange={(e) => onUpdate({ tempo: e.target.value.trim() || undefined })}
              className="min-h-12 min-w-0 w-full rounded-lg bg-[var(--bg-inset)] px-2 py-1 text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
          </label>
          <label className="space-y-1">
            <span>Descanso (s)</span>
            <input
              type="number"
              min={0}
              max={600}
              value={item.restSeconds}
              onChange={(e) => onUpdate({ restSeconds: Math.max(0, Math.min(600, Number(e.target.value) || 0)) })}
              className="min-h-12 min-w-0 w-full rounded-lg bg-[var(--bg-inset)] px-2 py-1 text-center text-xs tabular-nums text-[var(--ink)]"
            />
          </label>
        </div>
      )}
    </motion.li>
  );
}
