import { motion } from 'motion/react';
import type { SchedulingMode, WorkoutTemplate } from '@laifos/core';
import { SPRING_TACTILE } from '../../lib/motion';

export function TrainingRoutineStrip({
  templates,
  selectedId,
  schedulingMode,
  onSelect,
  onHover,
  onModeChange,
}: {
  templates: readonly WorkoutTemplate[];
  selectedId?: string;
  nextTemplateId?: string;
  schedulingMode: SchedulingMode;
  onSelect: (id: string) => void;
  onHover?: (id: string | null) => void;
  onModeChange: (mode: SchedulingMode) => void;
}) {
  if (templates.length === 0) return null;
  const strengthCount = templates.filter((t) => t.kind !== 'mobility').length;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5" role="tablist" aria-label="Rutinas">
        {templates.map((tpl) => {
          const active = tpl.id === selectedId;
          const isMobility = tpl.kind === 'mobility';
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
              className={`relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors ${
                active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="training-routine-chip"
                  transition={SPRING_TACTILE}
                  className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-inset)]"
                />
              )}
              <span className="truncate">{tpl.name}</span>
              {isMobility && (
                <span className="shrink-0 text-[10px] font-normal text-[var(--ink-faint)]">
                  Movilidad
                </span>
              )}
            </button>
          );
        })}
      </div>

      {strengthCount > 1 && (
        <div className="relative flex shrink-0 rounded-full bg-[var(--bg-inset)] p-0.5 text-[11px]">
          {(['rotation', 'free'] as const).map((m) => {
            const active = schedulingMode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => onModeChange(m)}
                className={`relative z-10 cursor-pointer rounded-full px-2.5 py-1 transition-colors ${
                  active ? 'font-medium text-[var(--ink)]' : 'text-[var(--ink-faint)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="training-mode-desktop"
                    transition={SPRING_TACTILE}
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-elevated)]"
                  />
                )}
                {m === 'rotation' ? 'Rotación' : 'Libre'}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
