import { useCallback, useMemo, useRef, useState } from 'react';
import {
  FREE_SESSION_TEMPLATE_ID, adjustWorkoutCount, computeWorkoutRoundState,
  normalizeSupersetGroups, resolveCircuitPostSetAdvance, resolveFocusAfterStyleSwitch,
  resolvePostSetAdvance,
  type CalisthenicsExercise, type ExerciseEffort, type SetEffort, type WorkoutEntryLog,
  type WorkoutExecutionStyle, type WorkoutSession, type WorkoutTemplate,
} from '@laifos/core';
import { playCheckSoft, triggerHaptic } from '../../../lib/sound-haptics';
import {
  clearActiveWorkoutScratchpad, writeActiveWorkoutScratchpad,
  type ActiveWorkoutScratchpad,
} from '../activeWorkoutScratchpad';

export interface ActiveExerciseState {
  exerciseId: string;
  nameFallback: string;
  modeFallback: 'reps' | 'hold';
  targetSets: number;
  targetRepsOrSec: number;
  restSeconds: number;
  tempo?: string;
  note?: string;
  groupId?: string;
  loadNote: string;
  exerciseNote: string;
  effort?: ExerciseEffort;
  sets: Array<{ repsOrSec: number; completed: boolean; effort?: SetEffort }>;
}

function buildInitialItems(
  template: WorkoutTemplate,
  exById: Map<string, CalisthenicsExercise>,
  scratchpad?: ActiveWorkoutScratchpad | null,
): ActiveExerciseState[] {
  if (scratchpad) {
    return scratchpad.items.map((it) => ({
      exerciseId: it.exerciseId, nameFallback: it.name, modeFallback: it.mode,
      targetSets: it.targetSets, targetRepsOrSec: it.targetRepsOrSec, restSeconds: it.restSeconds,
      tempo: it.tempo, groupId: it.groupId, loadNote: '', exerciseNote: '', effort: it.effort,
      sets: it.sets.map((s) => ({ repsOrSec: s.repsOrSec, completed: s.completed })),
    }));
  }
  return template.exercises.map((tplEx) => {
    const ex = exById.get(tplEx.exerciseId);
    return {
      exerciseId: tplEx.exerciseId, nameFallback: ex?.name ?? 'Ejercicio', modeFallback: ex?.mode ?? 'reps',
      targetSets: tplEx.targetSets, targetRepsOrSec: tplEx.targetRepsOrSec, restSeconds: tplEx.restSeconds,
      tempo: tplEx.tempo, note: tplEx.note, groupId: tplEx.groupId, loadNote: '', exerciseNote: '',
      sets: Array.from({ length: tplEx.targetSets }, () => ({ repsOrSec: tplEx.targetRepsOrSec, completed: false, effort: 'good' as SetEffort })),
    };
  });
}

export function useActiveWorkoutState({
  template, exById, warmedUp, initialScratchpad, vaultLocked, persistScratchpad,
  startRest, clearHold, onComplete, onFinishWhileLocked, onCancel,
}: {
  template: WorkoutTemplate;
  exById: Map<string, CalisthenicsExercise>;
  warmedUp: boolean;
  initialScratchpad?: ActiveWorkoutScratchpad | null;
  vaultLocked: boolean;
  persistScratchpad: boolean;
  startRest: (s: number, hint?: string | null) => void;
  clearHold: () => void;
  onComplete: (session: WorkoutSession) => void;
  onFinishWhileLocked?: (draft: ActiveWorkoutScratchpad) => void;
  onCancel: () => void;
}) {
  const startedAtRef = useRef(initialScratchpad?.startedAt ?? new Date().toISOString());
  const isFreeSession = template.id === FREE_SESSION_TEMPLATE_ID;
  const [executionStyle, setExecutionStyle] = useState<WorkoutExecutionStyle>(
    initialScratchpad?.executionStyle ?? (template.executionStyle === 'circuit' ? 'circuit' : 'sets'),
  );
  const [items, setItems] = useState<ActiveExerciseState[]>(() => buildInitialItems(template, exById, initialScratchpad));
  const [focusIdx, setFocusIdx] = useState(() =>
    Math.min(Math.max(0, initialScratchpad?.focusIdx ?? 0), Math.max(0, (initialScratchpad?.items.length ?? template.exercises.length) - 1)),
  );
  const [direction, setDirection] = useState(1);
  const [showGuide, setShowGuide] = useState(false);

  const roundState = useMemo(() => computeWorkoutRoundState(items, focusIdx, executionStyle), [items, focusIdx, executionStyle]);
  const totalSetsCount = items.reduce((s, it) => s + it.sets.length, 0);
  const completedCount = items.reduce((s, it) => s + it.sets.filter((st) => st.completed).length, 0);

  const buildScratchpad = useCallback(
    (
      status: 'active' | 'pending_save',
      rest: { restEndAtMs: number | null; restTotalSec: number; restHint: string | null },
      finishedAt?: string,
    ): ActiveWorkoutScratchpad => ({
      v: 1, status, templateId: isFreeSession ? undefined : template.id, templateName: template.name,
      executionStyle, warmedUp, startedAt: startedAtRef.current, finishedAt, focusIdx,
      restEndAtMs: rest.restEndAtMs, restTotalSec: rest.restTotalSec, restHint: rest.restHint,
      items: items.map((it) => ({
        exerciseId: it.exerciseId, name: exById.get(it.exerciseId)?.name ?? it.nameFallback,
        mode: exById.get(it.exerciseId)?.mode ?? it.modeFallback, targetSets: it.targetSets,
        targetRepsOrSec: it.targetRepsOrSec, restSeconds: it.restSeconds, tempo: it.tempo,
        groupId: it.groupId, effort: it.effort, sets: it.sets.map((s) => ({ repsOrSec: s.repsOrSec, completed: s.completed })),
      })),
      updatedAt: Date.now(),
    }),
    [isFreeSession, template.id, template.name, executionStyle, warmedUp, focusIdx, items, exById],
  );

  const advanceAfterSet = useCallback(
    (snapshotItems: ActiveExerciseState[], itemIdx: number, setIdx: number) => {
      const item = snapshotItems[itemIdx];
      if (!item) return;
      if (executionStyle === 'circuit' && snapshotItems.length > 1) {
        const decision = resolveCircuitPostSetAdvance(snapshotItems, itemIdx, setIdx);
        if (decision.action === 'jump') {
          setDirection(decision.targetIdx > itemIdx ? 1 : -1); setFocusIdx(decision.targetIdx); setShowGuide(false);
          return;
        }
        if (decision.action === 'rest') {
          const nextName = exById.get(snapshotItems[decision.nextExerciseIdx]?.exerciseId ?? '')?.name ?? snapshotItems[decision.nextExerciseIdx]?.nameFallback;
          startRest(item.restSeconds, nextName ? `Vuelta ${decision.nextRoundNumber}: ${nextName}` : null);
          setDirection(-1); setFocusIdx(decision.nextExerciseIdx); setShowGuide(false);
        }
        return;
      }
      const decision = resolvePostSetAdvance(snapshotItems, itemIdx, setIdx);
      if (decision.action === 'jump') {
        setDirection(decision.targetIdx > itemIdx ? 1 : -1); setFocusIdx(decision.targetIdx); setShowGuide(false);
        return;
      }
      const nextEx = decision.nextExerciseIdx !== undefined ? exById.get(snapshotItems[decision.nextExerciseIdx]?.exerciseId ?? '') : undefined;
      const nextItem = snapshotItems[decision.nextExerciseIdx ?? itemIdx];
      const round = decision.nextRoundNumber ? `Ronda ${decision.nextRoundNumber}, ` : '';
      const hint = 'Sigue: ' + round + (nextEx?.name ?? exById.get(nextItem.exerciseId)?.name ?? nextItem.nameFallback);
      startRest(item.restSeconds, hint);
      if (decision.nextExerciseIdx !== undefined && decision.nextExerciseIdx !== itemIdx) {
        setDirection(decision.nextExerciseIdx > itemIdx ? 1 : -1); setFocusIdx(decision.nextExerciseIdx); setShowGuide(false);
      }
    },
    [executionStyle, exById, startRest],
  );

  const toggleSetDone = useCallback(
    (setIdx: number) => {
      const current = items[focusIdx];
      if (!current) return;
      const nextDone = !current.sets[setIdx]!.completed;
      const nextItems = items.map((it, i) => (i !== focusIdx ? it : { ...it, sets: it.sets.map((s, si) => (si === setIdx ? { ...s, completed: nextDone } : s)) }));
      setItems(nextItems);
      if (nextDone) { playCheckSoft(); triggerHaptic('light'); advanceAfterSet(nextItems, focusIdx, setIdx); }
    },
    [items, focusIdx, advanceAfterSet],
  );

  const completeFirstIncompleteSet = useCallback(() => {
    const current = items[focusIdx];
    if (!current) return;
    const firstIncomplete = current.sets.findIndex((s) => !s.completed);
    if (firstIncomplete < 0) { startRest(current.restSeconds); return; }
    const nextItems = items.map((it, i) => (i !== focusIdx ? it : { ...it, sets: it.sets.map((s, si) => (si === firstIncomplete ? { ...s, completed: true } : s)) }));
    setItems(nextItems);
    advanceAfterSet(nextItems, focusIdx, firstIncomplete);
  }, [items, focusIdx, advanceAfterSet, startRest]);

  const handleDiscardAndCancel = () => {
    if (!vaultLocked && persistScratchpad) clearActiveWorkoutScratchpad();
    onCancel();
  };

  const handleFinish = () => {
    if (completedCount === 0) { handleDiscardAndCancel(); return; }
    const now = new Date().toISOString();
    if (vaultLocked) {
      const pending = buildScratchpad('pending_save', { restEndAtMs: null, restTotalSec: 0, restHint: null }, now);
      if (persistScratchpad) writeActiveWorkoutScratchpad(pending);
      onFinishWhileLocked?.(pending);
      return;
    }
    if (persistScratchpad) clearActiveWorkoutScratchpad();
    const entries: WorkoutEntryLog[] = items.map((it) => ({
      exerciseId: it.exerciseId, exerciseName: exById.get(it.exerciseId)?.name ?? it.nameFallback,
      loadNote: it.loadNote.trim() || undefined, exerciseNote: it.exerciseNote.trim() || undefined, effort: it.effort, sets: it.sets,
    }));
    onComplete({
      id: crypto.randomUUID(), templateId: isFreeSession ? undefined : template.id, templateName: template.name,
      kind: 'strength', warmedUp: warmedUp || undefined, startedAt: startedAtRef.current, finishedAt: now, entries, updatedAt: now, deletedAt: null,
    });
  };

  const setExecutionStyleLive = useCallback(
    (next: WorkoutExecutionStyle) => {
      if (next === executionStyle) return;
      triggerHaptic('selection');
      setExecutionStyle(next);
      const nextIdx = resolveFocusAfterStyleSwitch(items, focusIdx, next);
      if (nextIdx !== focusIdx) {
        setDirection(nextIdx > focusIdx ? 1 : -1);
        setFocusIdx(nextIdx);
      }
      setShowGuide(false);
      clearHold();
    },
    [executionStyle, items, focusIdx, clearHold],
  );

  return {
    executionStyle,
    setExecutionStyleLive,
    toggleExecutionStyle: () => setExecutionStyleLive(executionStyle === 'circuit' ? 'sets' : 'circuit'),
    items, focusIdx, direction, showGuide, setShowGuide, roundState, totalSetsCount, completedCount,
    goTo: (nextIdx: number) => { setDirection(nextIdx > focusIdx ? 1 : -1); setFocusIdx(nextIdx); setShowGuide(false); clearHold(); },
    updateCurrentItem: (patch: Partial<ActiveExerciseState>) => setItems((prev) => prev.map((it, i) => (i === focusIdx ? { ...it, ...patch } : it))),
    adjustSet: (setIdx: number, delta: number) =>
      setItems((prev) => prev.map((it, i) => (i !== focusIdx ? it : { ...it, sets: it.sets.map((s, si) => (si === setIdx ? { ...s, repsOrSec: Math.max(0, s.repsOrSec + delta) } : s)) }))),
    adjustCount: (delta: 1 | -1) => setItems((prev) => adjustWorkoutCount(prev, focusIdx, executionStyle, delta)),
    toggleSetDone, completeFirstIncompleteSet,
    addSet: () => setItems((prev) => prev.map((it, i) => (i !== focusIdx ? it : { ...it, sets: [...it.sets, { repsOrSec: it.sets[it.sets.length - 1]?.repsOrSec ?? it.targetRepsOrSec, completed: false, effort: 'good' as SetEffort }] }))),
    addExerciseToday: (ex: CalisthenicsExercise) => {
      const targetRepsOrSec = ex.mode === 'hold' ? 30 : 8;
      const nextItem: ActiveExerciseState = {
        exerciseId: ex.id, nameFallback: ex.name, modeFallback: ex.mode, targetSets: 3, targetRepsOrSec, restSeconds: ex.mode === 'hold' ? 60 : 90,
        loadNote: '', exerciseNote: '', sets: Array.from({ length: 3 }, () => ({ repsOrSec: targetRepsOrSec, completed: false, effort: 'good' as SetEffort })),
      };
      setItems((prev) => { const next = [...prev, nextItem]; setDirection(1); setFocusIdx(next.length - 1); return next; });
      setShowGuide(false); clearHold();
    },
    removeCurrentToday: () => {
      setItems((prev) => {
        const next = normalizeSupersetGroups(prev.filter((_, i) => i !== focusIdx));
        setFocusIdx((idx) => Math.max(0, Math.min(idx, next.length - 1)));
        return next;
      });
      setShowGuide(false); clearHold();
    },
    handleDiscardAndCancel, handleFinish, buildScratchpad,
  };
}
