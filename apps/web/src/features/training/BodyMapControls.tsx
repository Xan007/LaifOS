import { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import type { BodyMapMode } from './muscleMapHelpers';

export function BodyMapToolbar({
  canToggleMode,
  mode,
  onChangeMode,
  side,
  onChangeSide,
  compact,
}: {
  canToggleMode: boolean;
  mode: BodyMapMode;
  onChangeMode: (next: BodyMapMode) => void;
  side: 'front' | 'back';
  onChangeSide: (next: 'front' | 'back') => void;
  compact: boolean;
}) {
  const reduced = useReducedMotion();
  const modePillId = useId();
  const sidePillId = useId();

  return (
    <div className="flex min-h-9 flex-wrap items-center justify-between gap-2 md:justify-center">
      {canToggleMode && (
        <div
          role="group"
          aria-label="Modo del mapa corporal"
          className="relative inline-flex rounded-full bg-[var(--bg-inset)] p-0.5 text-xs"
        >
          {([
            ['routine', 'Esta rutina'],
            ['readiness', 'Mi estado'],
          ] as const).map(([id, label]) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (!active) {
                    triggerHaptic('selection');
                    onChangeMode(id);
                  }
                }}
                className={`relative z-10 !min-h-8 !min-w-0 cursor-pointer rounded-full px-3.5 py-1 font-medium transition-colors ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={reduced ? undefined : modePillId}
                    transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                    className="absolute inset-0 -z-10 rounded-full border border-[var(--line)] bg-[var(--bg-canvas)] dark:bg-[var(--bg-elevated)]"
                  />
                )}
                {label}
              </button>
            );
          })}
        </div>
      )}

      <div className={`flex items-center gap-4 md:hidden ${canToggleMode ? '' : 'mx-auto'}`}>
        {(['front', 'back'] as const).map((nextSide) => {
          const active = side === nextSide;
          return (
            <button
              key={nextSide}
              type="button"
              onClick={() => {
                if (!active) triggerHaptic('selection');
                onChangeSide(nextSide);
              }}
              aria-pressed={active}
              className={`relative !min-h-9 !min-w-0 cursor-pointer px-1.5 text-sm font-medium transition-colors ${
                active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)]'
              }`}
            >
              {nextSide === 'front' ? 'Frente' : 'Espalda'}
              {active && (
                <motion.span
                  layoutId={reduced ? undefined : (compact ? `body-side-compact-${sidePillId}` : `body-side-main-${sidePillId}`)}
                  transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                  className="workspace-underline"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function BodyMapLegend({ mode }: { mode: BodyMapMode }) {
  if (mode === 'routine') {
    return (
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[11px] text-[var(--ink-soft)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[var(--tr-muscle-primary)]" aria-hidden="true" />
          Principal
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[var(--tr-muscle-secondary)]" aria-hidden="true" />
          Apoyo
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[11px] text-[var(--ink-soft)]">
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-[var(--tr-muscle-fresh)]" aria-hidden="true" />
        Listo
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-[var(--tr-muscle-recovering)]" aria-hidden="true" />
        Recuperando
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-[var(--tr-muscle-fatigued)]" aria-hidden="true" />
        Cansado
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-[var(--tr-muscle-pain)]" aria-hidden="true" />
        Molestia
      </span>
    </div>
  );
}
