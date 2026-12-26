import { motion } from 'motion/react';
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
  if (templates.length === 0) return null;

  return (
    <div
      className="flex min-w-0 items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="tablist"
      aria-label="Rutinas"
    >
      {templates.map((tpl) => {
        const active = tpl.id === selectedId;
        const isMobility = tpl.kind === 'mobility';
        const isNext =
          !isMobility && schedulingMode === 'rotation' && nextTemplateId === tpl.id;
        return (
          <button
            key={tpl.id}
            type="button"
            role="tab"
            aria-selected={active}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse' && window.matchMedia?.('(hover: hover)').matches) {
                onHover?.(tpl.id);
              }
            }}
            onPointerLeave={() => onHover?.(null)}
            onClick={() => {
              onHover?.(null);
              onSelect(tpl.id);
            }}
            className={`relative inline-flex min-h-12 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors ${
              active
                ? 'text-[var(--ink)]'
                : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId="training-routine-chip"
                transition={SPRING_TACTILE}
                className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-inset)]"
              />
            )}
            {isNext && (
              <span
                aria-hidden="true"
                className="size-1.5 shrink-0 rounded-full bg-[var(--accent)]"
              />
            )}
            <span>{tpl.name}</span>
          </button>
        );
      })}
    </div>
  );
}
