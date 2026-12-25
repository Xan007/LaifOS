import { useState } from 'react';
import NumberFlow from '@number-flow/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Minus, Play, Plus, Square } from 'lucide-react';
import {
  EXERCISE_EFFORT_LABELS_ES,
  isPersonalRecord,
  type CalisthenicsExercise,
  type ExerciseEffort,
  type SetEffort,
  type TimerPhase,
  type WorkoutSession,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { TactileCheck } from '../../components/ui/TactileCheck';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { WorkoutRingClock } from './WorkoutRingClock';

export interface ActiveHoldState {
  phase: 'prep' | 'hold';
  startedAtMs: number;
  durationSec: number;
  remainingMs: number;
  progress: number;
  countdownTick: 3 | 2 | 1 | null;
}

const EFFORT_OPTIONS: readonly ExerciseEffort[] = ['easy', 'target', 'failure'];

function getPreviousReps(sessions: readonly WorkoutSession[], exerciseId: string, setIdx: number): number | null {
  for (const s of sessions) {
    if (s.deletedAt) continue;
    const entry = s.entries.find((e) => e.exerciseId === exerciseId);
    const prevSet = entry?.sets[setIdx];
    if (prevSet?.completed) return prevSet.repsOrSec;
  }
  return null;
}

export function ActiveExerciseSets({
  exerciseId, exercise, targetRepsOrSec, sets, sessions, holdState, loadNote, exerciseNote, effort,
  lastLoadPlaceholder, hideSetCounter = false, hidePrivateNotes = false,
  onChangeLoadNote, onChangeExerciseNote, onChangeEffort, onToggleHold, onAdjustSet, onToggleSetDone, onAddSet,
}: {
  exerciseId: string;
  exercise?: CalisthenicsExercise;
  targetRepsOrSec: number;
  sets: Array<{ repsOrSec: number; completed: boolean; effort?: SetEffort }>;
  sessions: readonly WorkoutSession[];
  holdState: ActiveHoldState | null;
  loadNote: string;
  exerciseNote: string;
  effort?: ExerciseEffort;
  lastLoadPlaceholder?: string;
  hideSetCounter?: boolean;
  hidePrivateNotes?: boolean;
  onChangeLoadNote: (value: string) => void;
  onChangeExerciseNote: (value: string) => void;
  onChangeEffort: (value: ExerciseEffort | undefined) => void;
  onToggleHold: () => void;
  onAdjustSet: (idx: number, delta: number) => void;
  onToggleSetDone: (idx: number) => void;
  onAddSet?: () => void;
}) {
  const reduced = useReducedMotion();
  const [showAllSets, setShowAllSets] = useState(false);
  const [metaOpen, setMetaOpen] = useState(Boolean(loadNote || exerciseNote));
  const isHold = exercise?.mode === 'hold';
  const step = isHold ? 5 : 1;

  const firstPendingIdx = sets.findIndex((s) => !s.completed);
  const activeIdx = firstPendingIdx >= 0 ? firstPendingIdx : Math.max(0, sets.length - 1);
  const doneCount = sets.filter((s) => s.completed).length;
  const lastSetCompleted = sets.length > 0 && Boolean(sets[sets.length - 1]?.completed);
  const visibleIndices =
    showAllSets || sets.length <= 1 ? sets.map((_, idx) => idx) : [activeIdx];

  const ringPhase: TimerPhase | null = holdState
    ? {
        index: 0,
        kind: holdState.phase === 'prep' ? 'prep' : 'work',
        label: exercise?.name ?? 'Hold',
        durationSec: holdState.durationSec,
        round: 1,
        totalRounds: 1,
        cycle: 1,
        totalCycles: 1,
      }
    : null;

  const hasMeta = Boolean(loadNote.trim() || exerciseNote.trim());

  return (
    <div className="space-y-3">
      {isHold && (
        <div className="flex flex-col items-center gap-3 border-b border-[var(--line)] pb-4">
          {holdState && ringPhase && (
            <WorkoutRingClock
              phase={ringPhase}
              displayMs={holdState.remainingMs}
              progress={holdState.progress}
              countdownTick={holdState.countdownTick}
              compact
            />
          )}
          <Button
            type="button"
            variant={holdState ? 'quiet' : 'primary'}
            onClick={onToggleHold}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-5 text-xs font-medium"
          >
            {holdState ? <Square size={12} /> : <Play size={13} />}
            {holdState ? 'Detener' : `${targetRepsOrSec} s (prep 5 s)`}
          </Button>
        </div>
      )}

      {sets.length > 1 && (
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-faint)]">
          <span className="tabular-nums">
            {hideSetCounter
              ? firstPendingIdx >= 0 ? 'Objetivo actual' : `${doneCount} de ${sets.length} listas`
              : firstPendingIdx >= 0 ? `Serie ${activeIdx + 1} de ${sets.length}` : `${doneCount} de ${sets.length} series listas`}
          </span>
          <button type="button" onClick={() => setShowAllSets((v) => !v)} className="cursor-pointer font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline">
            {showAllSets ? 'Solo actual' : 'Ver todas'}
          </button>
        </div>
      )}

      <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
        {visibleIndices.map((idx) => {
          const set = sets[idx]!;
          const prev = getPreviousReps(sessions, exerciseId, idx);
          const isPr = set.completed && isPersonalRecord(exerciseId, set.repsOrSec, sessions);
          return (
            <li
              key={idx}
              className={`flex items-center justify-between gap-2 px-1 py-3 transition-colors duration-200 ${
                set.completed ? 'rounded-xl bg-[color-mix(in_oklch,var(--accent)_9%,transparent)] px-2.5' : ''
              }`}
            >
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span className="w-5 text-sm font-semibold tabular-nums text-[var(--ink-soft)]">
                  {idx + 1}
                </span>
                {prev !== null && (
                  <span className="truncate text-xs tabular-nums text-[var(--ink-faint)]">
                    ant. {prev}
                    {isHold ? ' s' : ''}
                  </span>
                )}
                <AnimatePresence>
                  {isPr && (
                    <motion.span
                      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 2 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={SPRING_TACTILE}
                      className="text-[11px] font-medium text-[var(--accent)]"
                    >
                      Nueva marca
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Menos"
                  onClick={() => { triggerHaptic('selection'); onAdjustSet(idx, -step); }}
                  className="tr-press grid size-9 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                >
                  <Minus size={14} />
                </button>
                <span className="min-w-12 text-center text-base font-semibold tabular-nums text-[var(--ink)]">
                  <NumberFlow value={set.repsOrSec} suffix={isHold ? ' s' : ''} />
                </span>
                <button
                  type="button"
                  aria-label="Más"
                  onClick={() => { triggerHaptic('selection'); onAdjustSet(idx, step); }}
                  className="tr-press grid size-9 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                >
                  <Plus size={14} />
                </button>
                <button
                  type="button"
                  aria-pressed={set.completed}
                  aria-label={set.completed ? 'Serie completada' : 'Marcar serie'}
                  onClick={() => onToggleSetDone(idx)}
                  className={`tr-press ml-1.5 grid size-10 cursor-pointer place-items-center rounded-full border transition-colors ${
                    set.completed
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'border-[var(--line)] bg-[var(--bg-inset)] text-transparent hover:border-[var(--ink-faint)]'
                  }`}
                >
                  <TactileCheck checked={set.completed} size={18} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <AnimatePresence>
        {lastSetCompleted && (
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={SPRING_TACTILE}
            className="space-y-1.5 border-t border-[var(--line)] pt-3"
          >
            <p className="text-xs text-[var(--ink-faint)]">¿Cómo la sentiste?</p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Esfuerzo percibido">
              {EFFORT_OPTIONS.map((opt) => {
                const active = effort === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      triggerHaptic('selection');
                      onChangeEffort(active ? undefined : opt);
                    }}
                    className={`tr-press min-h-8 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[var(--ink)] text-[var(--bg-canvas)]'
                        : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {EXERCISE_EFFORT_LABELS_ES[opt]}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-wrap items-center gap-2">
        {onAddSet && (
          <button
            type="button"
            onClick={() => { triggerHaptic('selection'); onAddSet(); }}
            className="tr-press flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
          >
            <Plus size={14} /> Añadir serie
          </button>
        )}
        {!hidePrivateNotes && (
          <button
            type="button"
            aria-expanded={metaOpen}
            onClick={() => { triggerHaptic('selection'); setMetaOpen((v) => !v); }}
            className={`tr-press inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-2xl px-3.5 text-xs font-medium transition-colors ${
              hasMeta || metaOpen
                ? 'bg-[var(--bg-elevated)] text-[var(--ink)]'
                : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            {loadNote.trim() ? loadNote.trim() : '+ Peso / Nota'}
          </button>
        )}
      </div>

      {!hidePrivateNotes && metaOpen && (
        <div className="grid gap-2 pt-0.5 sm:grid-cols-2">
          <input
            type="text"
            value={loadNote}
            onChange={(e) => onChangeLoadNote(e.target.value)}
            maxLength={120}
            aria-label="Lastre o asistencia"
            placeholder={lastLoadPlaceholder ? `Lastre (ej. ${lastLoadPlaceholder})` : 'Lastre o banda (ej. +5 kg)'}
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:text-sm"
          />
          <input
            type="text"
            value={exerciseNote}
            onChange={(e) => onChangeExerciseNote(e.target.value)}
            maxLength={400}
            aria-label="Nota para la próxima vez"
            placeholder="Nota para la próxima vez"
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:text-sm"
          />
        </div>
      )}
    </div>
  );
}
