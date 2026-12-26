import { motion } from 'motion/react';
import { Minus, Plus } from 'lucide-react';
import type { WorkoutExecutionStyle } from '@laifos/core';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

const STYLE_OPTIONS: ReadonlyArray<{
  id: WorkoutExecutionStyle;
  label: string;
  description: string;
}> = [
  {
    id: 'sets',
    label: 'Uno a uno',
    description: 'Terminas todas las series de un ejercicio antes de pasar al siguiente.',
  },
  {
    id: 'circuit',
    label: 'Rotando',
    description: 'Haces 1 serie de cada ejercicio en orden y repites la vuelta.',
  },
];

export function RoutineExecutionStylePicker({
  value,
  rounds,
  showRoundsStepper,
  onChange,
  onChangeRounds,
}: {
  value: WorkoutExecutionStyle;
  rounds: number;
  showRoundsStepper: boolean;
  onChange: (next: WorkoutExecutionStyle) => void;
  onChangeRounds: (nextRounds: number) => void;
}) {
  const activeOption = STYLE_OPTIONS.find((opt) => opt.id === value) ?? STYLE_OPTIONS[0]!;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="radiogroup"
          aria-label="Cómo se ejecuta esta rutina"
          className="relative flex w-fit rounded-full bg-[var(--bg-inset)] p-0.5 text-xs"
        >
          {STYLE_OPTIONS.map((opt) => {
            const active = value === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  triggerHaptic('selection');
                  onChange(opt.id);
                }}
                className={`relative z-10 cursor-pointer rounded-full px-3.5 py-1.5 font-medium transition-colors ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)] hover:text-[var(--ink-soft)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="routine-style-pill"
                    transition={SPRING_TACTILE}
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-elevated)]"
                  />
                )}
                {opt.label}
              </button>
            );
          })}
        </div>

        {value === 'circuit' && showRoundsStepper && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[var(--ink-soft)]">Vueltas</span>
            <div className="flex items-center gap-1.5" role="group" aria-label="Cantidad de vueltas">
              <button
                type="button"
                aria-label="Menos vueltas"
                disabled={rounds <= 1}
                onClick={() => {
                  triggerHaptic('selection');
                  onChangeRounds(Math.max(1, rounds - 1));
                }}
                className="tr-press grid size-12 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)] disabled:opacity-35"
              >
                <Minus size={13} />
              </button>
              <span className="min-w-6 text-center text-sm font-semibold tabular-nums text-[var(--ink)]">
                {rounds}
              </span>
              <button
                type="button"
                aria-label="Más vueltas"
                disabled={rounds >= 20}
                onClick={() => {
                  triggerHaptic('selection');
                  onChangeRounds(Math.min(20, rounds + 1));
                }}
                className="tr-press grid size-12 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)] disabled:opacity-35"
              >
                <Plus size={13} />
              </button>
            </div>
          </div>
        )}
      </div>

      <p className="text-xs leading-relaxed text-[var(--ink-faint)]">
        {activeOption.description}
      </p>
    </div>
  );
}
