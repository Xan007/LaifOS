import { isDemo } from '../../lib/isDemo';
import type {
  CalisthenicsExercise,
  ExerciseEffort, SetEffort,
  WorkoutEntryLog,
  WorkoutSession,
  WorkoutTemplate,
} from '@laifos/core';

export const ACTIVE_WORKOUT_STORAGE_KEY = 'laifos.training.active-workout.v1';
export const ACTIVE_WORKOUT_CHANGED_EVENT = 'laifos:active-workout-changed';
export const SCRATCHPAD_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export type ScratchpadStatus = 'active' | 'pending_save';

/**
 * Minimal non-sensitive live workout snapshot.
 * Explicitly excludes private notes, load notes, journal data, history, and cryptographic keys.
 */
export interface ScratchpadExerciseSnapshot {
  exerciseId: string;
  name: string;
  mode: 'reps' | 'hold';
  targetSets: number;
  targetRepsOrSec: number;
  restSeconds: number;
  tempo?: string;
  groupId?: string;
  effort?: ExerciseEffort;
  // Only the encrypted draft keeps notes and per-set effort.
  loadNote?: string;
  exerciseNote?: string;
  note?: string;
  sets: Array<{ repsOrSec: number; completed: boolean; effort?: SetEffort }>;
}

export interface ActiveWorkoutScratchpad {
  v: 1;
  vaultBound?: boolean;
  status: ScratchpadStatus;
  templateId?: string;
  templateName: string;
  executionStyle: 'sets' | 'circuit';
  warmedUp: boolean;
  startedAt: string;
  finishedAt?: string;
  focusIdx: number;
  hold?: { phase: 'prep' | 'hold'; durationSec: number; pausedRemainingMs: number };
  restEndAtMs: number | null;
  restPausedLeftMs?: number;
  restTotalSec: number;
  restHint: string | null;
  items: ScratchpadExerciseSnapshot[];
  updatedAt: number;
}

function notifyChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ACTIVE_WORKOUT_CHANGED_EVENT));
  }
}

export function clearActiveWorkoutScratchpad(): void {
  if (isDemo || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ACTIVE_WORKOUT_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
  notifyChanged();
}

function isValidScratchpad(value: unknown): value is ActiveWorkoutScratchpad {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (obj.v !== 1) return false;
  if (obj.status !== 'active' && obj.status !== 'pending_save') return false;
  if (typeof obj.templateName !== 'string' || !obj.templateName.trim()) return false;
  if (obj.executionStyle !== 'sets' && obj.executionStyle !== 'circuit') return false;
  if (typeof obj.startedAt !== 'string' || typeof obj.updatedAt !== 'number') return false;
  if (!Array.isArray(obj.items)) return false;
  return true;
}

export function readActiveWorkoutScratchpad(nowMs = Date.now()): ActiveWorkoutScratchpad | null {
  if (isDemo || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_WORKOUT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidScratchpad(parsed)) {
      window.localStorage.removeItem(ACTIVE_WORKOUT_STORAGE_KEY);
      return null;
    }
    // Auto-expire abandoned active sessions after 6 hours; keep pending_save slightly safer (24h) or 6h if abandoned
    const maxAge = parsed.status === 'pending_save' ? 24 * 60 * 60 * 1000 : SCRATCHPAD_TTL_MS;
    if (nowMs - parsed.updatedAt > maxAge) {
      window.localStorage.removeItem(ACTIVE_WORKOUT_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeActiveWorkoutScratchpad(draft: ActiveWorkoutScratchpad): void {
  if (isDemo || typeof window === 'undefined') return;
  // Strip any accidental non-minimal fields before persisting
  const sanitized: ActiveWorkoutScratchpad = {
    v: 1,
    vaultBound: draft.vaultBound,
    status: draft.status,
    templateId: draft.templateId,
    templateName: draft.templateName,
    executionStyle: draft.executionStyle,
    warmedUp: Boolean(draft.warmedUp),
    startedAt: draft.startedAt,
    finishedAt: draft.finishedAt,
    focusIdx: Math.max(0, Math.floor(draft.focusIdx)),
    restEndAtMs: typeof draft.restEndAtMs === 'number' ? draft.restEndAtMs : null,
    restTotalSec: Math.max(0, Math.floor(draft.restTotalSec || 0)),
    restPausedLeftMs: !draft.restEndAtMs && draft.restPausedLeftMs && draft.restPausedLeftMs > 0
      ? draft.restPausedLeftMs : undefined,
    restHint: draft.restHint ?? null,
    items: draft.items.map((it) => ({
      exerciseId: it.exerciseId,
      name: it.name,
      mode: it.mode === 'hold' ? 'hold' : 'reps',
      targetSets: it.targetSets,
      targetRepsOrSec: it.targetRepsOrSec,
      restSeconds: it.restSeconds,
      tempo: it.tempo,
      groupId: it.groupId,
      effort: it.effort,
      sets: it.sets.map((s) => ({ repsOrSec: Math.max(0, s.repsOrSec), completed: Boolean(s.completed) })),
    })),
    updatedAt: draft.updatedAt,
  };
  try {
    window.localStorage.setItem(ACTIVE_WORKOUT_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore quota/private-mode errors.
  }
  notifyChanged();
}

export function scratchpadToWorkoutTemplate(draft: ActiveWorkoutScratchpad): WorkoutTemplate {
  return {
    id: draft.templateId ?? 'scratchpad-workout',
    name: draft.templateName,
    kind: 'strength',
    orderIndex: 0,
    executionStyle: draft.executionStyle,
    exercises: draft.items.map((it) => ({
      exerciseId: it.exerciseId,
      targetSets: it.targetSets,
      targetRepsOrSec: it.targetRepsOrSec,
      restSeconds: it.restSeconds,
      tempo: it.tempo,
      groupId: it.groupId,
    })),
    mediaLinks: [],
    archived: false,
    createdAt: draft.startedAt,
    updatedAt: new Date(draft.updatedAt).toISOString(),
    deletedAt: null,
  };
}

export function scratchpadToMinimalExercises(draft: ActiveWorkoutScratchpad): CalisthenicsExercise[] {
  const seen = new Set<string>();
  const list: CalisthenicsExercise[] = [];
  for (const it of draft.items) {
    if (seen.has(it.exerciseId)) continue;
    seen.add(it.exerciseId);
    list.push({
      id: it.exerciseId,
      name: it.name,
      pattern: 'other',
      mode: it.mode,
      equipment: 'none',
      primaryMuscles: [],
      secondaryMuscles: [],
      mediaLinks: [],
      createdAt: draft.startedAt,
      updatedAt: draft.startedAt,
      deletedAt: null,
    });
  }
  return list;
}

export function scratchpadToWorkoutSession(
  draft: ActiveWorkoutScratchpad,
  finishedAtIso = draft.finishedAt ?? new Date().toISOString(),
): WorkoutSession {
  const entries: WorkoutEntryLog[] = draft.items.map((it) => ({
    exerciseId: it.exerciseId,
    exerciseName: it.name,
    effort: it.effort,
    sets: it.sets.map((s) => ({ repsOrSec: s.repsOrSec, completed: s.completed })),
  }));
  return {
    id: crypto.randomUUID(),
    templateId: draft.templateId,
    templateName: draft.templateName,
    kind: 'strength',
    warmedUp: draft.warmedUp || undefined,
    startedAt: draft.startedAt,
    finishedAt: finishedAtIso,
    entries,
    updatedAt: finishedAtIso,
    deletedAt: null,
  };
}
