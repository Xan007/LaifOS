import { groupRoutines, routineFamily } from '@laifos/core';
import { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { SchedulingMode, WorkoutTemplate } from '@laifos/core';
import { SPRING_TACTILE } from '../../lib/motion';

export function TrainingRoutineStrip({
  templates,
  selectedId,
  nextTemplateId,
  schedulingMode,
  onSelect,
  onHover,
}: {
  templates: readonly WorkoutTemplate[];
  selectedId?: string;
  nextTemplateId?: string;
  schedulingMode: SchedulingMode;
  onSelect: (id: string) => void;
  onHover?: (id: string | null) => void;
}) {
  const selection = templates.find(t => t.id === selectedId);
  const reduced = useReducedMotion();
  const id = useId();
  if (templates.length === 0) return null;

  return (
    <div
      className="tr-routine-list" aria-orientation="vertical"
      role="tablist"
      onKeyDown={(event) => {
        const step = ['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : ['ArrowUp', 'ArrowLeft'].includes(event.key) ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
        const next = tabs[(tabs.indexOf(event.target as HTMLButtonElement) + step + tabs.length) % tabs.length];
        next?.focus({ preventScroll: true });
        next?.click();
      }}
      aria-label="Rutinas"
    >
      {groupRoutines(templates).map((tpl) => {
        const active = !!selection && routineFamily(tpl) === routineFamily(selection);
        const isMobility = tpl.kind === 'mobility';
        const isNext =
          !isMobility && schedulingMode === 'rotation' && nextTemplateId === tpl.id;
        return (
          <button
            key={tpl.id}
            type="button"
            role="tab"
            tabIndex={active || (!selectedId && tpl === templates[0]) ? 0 : -1}
            aria-selected={active}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse' && window.matchMedia?.('(hover: hover)').matches) {
                onHover?.(tpl.id);
              }
            }}
            onPointerLeave={() => onHover?.(null)}
            onClick={(event) => {
              event.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: reduced ? 'instant' : 'smooth' });
              onHover?.(null);
              if (!active) onSelect(tpl.id);
            }}
            className={`relative isolate flex w-full cursor-pointer items-center gap-2 rounded-2xl px-3 py-3 text-left text-sm font-medium transition-colors ${
              active
                ? 'text-[var(--ink)]'
                : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={id}
                transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                className="absolute inset-0 -z-10 rounded-2xl bg-[var(--bg-inset)]"
              />
            )}
            {isNext && (
              <span
                aria-hidden="true"
                className="size-1.5 shrink-0 rounded-full bg-[var(--accent)]"
              />
            )}
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{tpl.name}</span>
            <span className="text-xs text-[var(--ink-soft)]" aria-label={tpl.exercises.length + ' ejercicios'}>{tpl.exercises.length}</span>
          </button>
        );
      })}
    </div>
  );
}
