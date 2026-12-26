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
  exerciseId, exercise, targetRepsOrSec, sets, activeSetIdx, sessions, holdState,
  loadNote, exerciseNote, effort, lastLoadPlaceholder, hidePrivateNotes = false,
  showAllSets, onToggleShowAllSets,
  onChangeLoadNote, onChangeExerciseNote, onChangeEffort, onToggleHold, onAdjustSet, onToggleSetDone, onAddSet,
}: {
  exerciseId: string;
  exercise?: CalisthenicsExercise;
  targetRepsOrSec: number;
  sets: Array<{ repsOrSec: number; completed: boolean; effort?: SetEffort }>;
  activeSetIdx: number;
  sessions: readonly WorkoutSession[];
  holdState: ActiveHoldState | null;
  loadNote: string;
  exerciseNote: string;
  effort?: ExerciseEffort;
  lastLoadPlaceholder?: string;
  hidePrivateNotes?: boolean;
  showAllSets: boolean;
  onToggleShowAllSets: () => void;
  onChangeLoadNote: (value: string) => void;
  onChangeExerciseNote: (value: string) => void;
  onChangeEffort: (value: ExerciseEffort | undefined) => void;
  onToggleHold: () => void;
  onAdjustSet: (idx: number, delta: number) => void;
  onToggleSetDone: (idx: number) => void;
  onAddSet?: () => void;
}) {
  const reduced = useReducedMotion();
  const [metaOpen, setMetaOpen] = useState(Boolean(loadNote || exerciseNote));
  const isHold = exercise?.mode === 'hold';
  const step = isHold ? 5 : 1;
  const safeIdx = Math.max(0, Math.min(activeSetIdx, Math.max(0, sets.length - 1)));
  const activeSet = sets[safeIdx];
  const prevActive = activeSet ? getPreviousReps(sessions, exerciseId, safeIdx) : null;
  const isActivePr = Boolean(activeSet?.completed && isPersonalRecord(exerciseId, activeSet.repsOrSec, sessions));
  const lastSetCompleted = sets.length > 0 && Boolean(sets[sets.length - 1]?.completed);

  const ringPhase: TimerPhase | null = holdState
    ? { index: 0, kind: holdState.phase === 'prep' ? 'prep' : 'work', label: exercise?.name ?? 'Hold', durationSec: holdState.durationSec, round: 1, totalRounds: 1, cycle: 1, totalCycles: 1 }
    : null;

  return (
    <div className="space-y-6">
      {isHold && (
        <div className="flex flex-col items-center gap-3">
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
            className="inline-flex min-h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-5 text-sm font-medium"
          >
            {holdState ? <Square size={12} /> : <Play size={13} />}
            {holdState ? 'Detener' : `Iniciar ${targetRepsOrSec} s`}
          </Button>
        </div>
      )}

      {!showAllSets && activeSet ? (
        <div className="flex flex-col items-center gap-4 py-2">
          <div className="flex items-center justify-center gap-6 sm:gap-8">
            <button
              type="button"
              aria-label="Restar"
              onClick={() => { triggerHaptic('selection'); onAdjustSet(safeIdx, -step); }}
              className="tr-press grid size-12 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
            >
              <Minus size={18} />
            </button>
            <div className="min-w-[5.5rem] text-center">
              <span className="block text-5xl font-semibold tracking-tight tabular-nums text-[var(--ink)]">
                <NumberFlow value={activeSet.repsOrSec} />
              </span>
              <span className="mt-0.5 block text-sm font-medium text-[var(--ink-faint)]">
                {isHold ? 'seg' : 'reps'}
              </span>
            </div>
            <button
              type="button"
              aria-label="Sumar"
              onClick={() => { triggerHaptic('selection'); onAdjustSet(safeIdx, step); }}
              className="tr-press grid size-12 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
            >
              <Plus size={18} />
            </button>
          </div>

          {(prevActive !== null || isActivePr) && (
            <div className="flex flex-wrap items-center justify-center gap-3 text-sm tabular-nums">
              {prevActive !== null && (
                <span className="text-[var(--ink-faint)]">
                  Anterior: {prevActive}{isHold ? ' seg' : ''}
                </span>
              )}
              {isActivePr && <span className="font-medium text-[var(--accent)]">Nueva marca</span>}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-5 pt-1 text-sm">
            {!hidePrivateNotes && (
              <button
                type="button"
                aria-expanded={metaOpen}
                onClick={() => { triggerHaptic('selection'); setMetaOpen((v) => !v); }}
                className="min-h-12 cursor-pointer font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] hover:underline"
              >
                {loadNote.trim() ? loadNote.trim() : '+ Nota'}
              </button>
            )}
            {sets.length > 1 && (
              <button
                type="button"
                onClick={onToggleShowAllSets}
                className="min-h-12 cursor-pointer font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] hover:underline"
              >
                Ver todas
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3 border-t border-[var(--line)] pt-4">
          <div className="flex items-center justify-between text-sm text-[var(--ink-faint)]">
            <span>Todas las series</span>
            <button
              type="button"
              onClick={onToggleShowAllSets}
              className="min-h-12 cursor-pointer font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline"
            >
              Solo actual
            </button>
          </div>
          <ul className="divide-y divide-[var(--line)]">
            {sets.map((set, idx) => {
              const prev = getPreviousReps(sessions, exerciseId, idx);
              return (
                <li
                  key={idx}
                  className={`flex items-center justify-between gap-2 py-2.5 ${
                    set.completed ? 'rounded-xl bg-[color-mix(in_oklch,var(--accent)_9%,transparent)] px-2.5' : 'px-1'
                  }`}
                >
                  <div className="flex min-w-0 flex-col gap-0.5 text-sm">
                    <span className="font-semibold tabular-nums text-[var(--ink-soft)]">Serie {idx + 1}</span>
                    {prev !== null && <span className="tabular-nums text-[var(--ink-faint)]">Anterior: {prev}</span>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button type="button" aria-label="Menos" onClick={() => { triggerHaptic('selection'); onAdjustSet(idx, -step); }} className="tr-press grid size-12 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]">
                      <Minus size={13} />
                    </button>
                    <span className="min-w-11 text-center text-sm font-semibold tabular-nums text-[var(--ink)]">
                      <NumberFlow value={set.repsOrSec} suffix={isHold ? ' s' : ''} />
                    </span>
                    <button type="button" aria-label="Más" onClick={() => { triggerHaptic('selection'); onAdjustSet(idx, step); }} className="tr-press grid size-12 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]">
                      <Plus size={13} />
                    </button>
                    <button
                      type="button"
                      aria-pressed={set.completed}
                      aria-label={set.completed ? 'Serie completada' : 'Marcar serie'}
                      onClick={() => onToggleSetDone(idx)}
                      className={`tr-press ml-1 grid size-12 cursor-pointer place-items-center rounded-full border transition-colors ${
                        set.completed
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'border-[var(--line)] bg-[var(--bg-inset)] text-transparent hover:border-[var(--ink-faint)]'
                      }`}
                    >
                      <TactileCheck checked={set.completed} size={16} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-sm">
            {onAddSet && (
              <button type="button" onClick={() => { triggerHaptic('selection'); onAddSet(); }} className="inline-flex cursor-pointer items-center gap-1 font-medium text-[var(--accent)] hover:underline">
                <Plus size={13} /> Añadir serie
              </button>
            )}
            {!hidePrivateNotes && (
              <button type="button" aria-expanded={metaOpen} onClick={() => { triggerHaptic('selection'); setMetaOpen((v) => !v); }} className="min-h-12 cursor-pointer font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] hover:underline">
                {loadNote.trim() ? loadNote.trim() : '+ Nota'}
              </button>
            )}
          </div>
        </div>
      )}

      {!hidePrivateNotes && metaOpen && (
        <div className="grid gap-2 sm:grid-cols-2">
          <input type="text" value={loadNote} onChange={(e) => onChangeLoadNote(e.target.value)} maxLength={120} aria-label="Lastre o asistencia" placeholder={lastLoadPlaceholder ? `Lastre (ej. ${lastLoadPlaceholder})` : 'Lastre o banda (ej. +5 kg)'} className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:text-sm" />
          <input type="text" value={exerciseNote} onChange={(e) => onChangeExerciseNote(e.target.value)} maxLength={400} aria-label="Nota para la próxima vez" placeholder="Nota para la próxima vez" className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:text-sm" />
        </div>
      )}

      <AnimatePresence>
        {lastSetCompleted && (
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={SPRING_TACTILE}
            className="flex flex-col items-center gap-2 pt-1"
          >
            <p className="text-sm text-[var(--ink-faint)]">¿Cómo la sentiste?</p>
            <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Esfuerzo percibido">
              {EFFORT_OPTIONS.map((opt) => {
                const active = effort === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={active}
                    onClick={() => { triggerHaptic('selection'); onChangeEffort(active ? undefined : opt); }}
                    className={`tr-press min-h-12 cursor-pointer rounded-full px-3 text-sm font-medium transition-colors ${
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
    </div>
  );
}
