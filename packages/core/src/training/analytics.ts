import type {
  CalisthenicsExercise,
  MovementPattern,
  MuscleGroup,
  WorkoutSession,
} from "../schemas/training.ts";

export interface ExerciseHistoryPoint {
  sessionId: string;
  date: string;
  bestSet: number;
  totalVolume: number;
  loadNote?: string;
  exerciseNote?: string;
}

export interface ExerciseHistorySummary {
  exerciseId: string;
  points: ExerciseHistoryPoint[];
  bestSet: number | null;
  lastSession: ExerciseHistoryPoint | null;
  lastNote?: string;
  lastLoadNote?: string;
}

export type WeeklyPatternKey = "push" | "pull" | "legs" | "core";

export interface WeeklyPatternBalance {
  push: number;
  pull: number;
  legs: number;
  core: number;
  mobilitySessions: number;
  totalStrengthSets: number;
  hasActivity: boolean;
}

/**
 * Computes chronological history (up to the last `maxPoints` sessions),
 * all-time best single set, and latest note/load for an exercise.
 */
export function computeExerciseHistory(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
  maxPoints = 12,
): ExerciseHistorySummary {
  const allPoints: ExerciseHistoryPoint[] = [];

  for (const session of sessions) {
    if (session.deletedAt) continue;
    let bestSet = 0;
    let totalVolume = 0;
    let loadNote: string | undefined;
    let exerciseNote: string | undefined;
    for (const entry of session.entries) {
      if (entry.exerciseId !== exerciseId) continue;
      for (const set of entry.sets) {
        if (!set.completed || set.repsOrSec <= 0) continue;
        totalVolume += set.repsOrSec;
        exerciseNote = entry.exerciseNote?.trim() || exerciseNote;
        if (set.repsOrSec <= bestSet) continue;
        bestSet = set.repsOrSec;
        loadNote = set.loadNote?.trim() || entry.loadNote?.trim() || undefined;
      }
    }
    if (!bestSet) continue;

    allPoints.push({
      sessionId: session.id,
      date: session.finishedAt,
      bestSet,
      totalVolume,
      loadNote,
      exerciseNote,
    });
  }

  allPoints.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  let overallBest: number | null = null;
  let lastNote: string | undefined;
  let lastLoadNote: string | undefined;
  for (const pt of allPoints) {
    if (overallBest === null || pt.bestSet > overallBest) overallBest = pt.bestSet;
    if (pt.exerciseNote) lastNote = pt.exerciseNote;
    if (pt.loadNote) lastLoadNote = pt.loadNote;
  }

  const points = allPoints.slice(-Math.max(1, maxPoints));
  return {
    exerciseId,
    points,
    bestSet: overallBest,
    lastSession: allPoints[allPoints.length - 1] ?? null,
    lastNote,
    lastLoadNote,
  };
}

/**
 * Returns true only when `value` strictly beats the highest previously logged
 * completed set for `exerciseId` (and at least one previous record exists).
 */
export function isPersonalRecord(
  exerciseId: string,
  value: number,
  sessions: readonly WorkoutSession[],
): boolean {
  if (!Number.isFinite(value) || value <= 0) return false;
  let previousBest: number | null = null;

  for (const session of sessions) {
    if (session.deletedAt) continue;
    for (const entry of session.entries) {
      if (entry.exerciseId !== exerciseId) continue;
      for (const set of entry.sets) {
        if (!set.completed || set.repsOrSec <= 0) continue;
        if (previousBest === null || set.repsOrSec > previousBest) {
          previousBest = set.repsOrSec;
        }
      }
    }
  }

  return previousBest !== null && value > previousBest;
}

const PATTERN_TO_BUCKET: Partial<Record<MovementPattern, WeeklyPatternKey>> = {
  push_h: "push",
  push_v: "push",
  pull_h: "pull",
  pull_v: "pull",
  legs: "legs",
  core: "core",
};

const MUSCLE_TO_BUCKET: Partial<Record<MuscleGroup, WeeklyPatternKey>> = {
  chest: "push",
  deltoids: "push",
  triceps: "push",
  "upper-back": "pull",
  trapezius: "pull",
  biceps: "pull",
  forearm: "pull",
  quadriceps: "legs",
  hamstring: "legs",
  gluteal: "legs",
  calves: "legs",
  abs: "core",
  obliques: "core",
  "lower-back": "core",
};

function resolvePatternBucket(
  pattern?: MovementPattern,
  primaryMuscles?: readonly MuscleGroup[],
): WeeklyPatternKey | null {
  if (pattern) {
    const byPattern = PATTERN_TO_BUCKET[pattern];
    if (byPattern) return byPattern;
    if (pattern === "mobility") return null;
  }
  for (const muscle of primaryMuscles ?? []) {
    const byMuscle = MUSCLE_TO_BUCKET[muscle];
    if (byMuscle) return byMuscle;
  }
  return null;
}

/**
 * Counts completed strength sets in the last 7 days grouped into Push/Pull/Legs/Core,
 * plus the number of Mobility sessions completed in the same 7-day window.
 */
export function computeWeeklyPatternBalance(
  sessions: readonly WorkoutSession[],
  exercises: readonly CalisthenicsExercise[],
  now: Date = new Date(),
): WeeklyPatternBalance {
  const nowMs = now.getTime();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  const cutoffMs = start.getTime();
  const exerciseById = new Map(exercises.map((e) => [e.id, e]));

  const balance: WeeklyPatternBalance = {
    push: 0,
    pull: 0,
    legs: 0,
    core: 0,
    mobilitySessions: 0,
    totalStrengthSets: 0,
    hasActivity: false,
  };

  for (const session of sessions) {
    if (session.deletedAt) continue;
    const finishedMs = Date.parse(session.finishedAt);
    if (!Number.isFinite(finishedMs) || finishedMs < cutoffMs || finishedMs > nowMs) {
      continue;
    }
    if (session.kind === "mobility") {
      balance.mobilitySessions += 1;
      continue;
    }

    for (const entry of session.entries) {
      const exercise = exerciseById.get(entry.exerciseId);
      const pattern = entry.pattern ?? exercise?.pattern;
      const primaryMuscles = entry.primaryMuscles?.length ? entry.primaryMuscles : exercise?.primaryMuscles;
      if (!exercise && !pattern && !primaryMuscles?.length) continue;
      const bucket = resolvePatternBucket(pattern, primaryMuscles);
      if (!bucket) continue;
      const completedSets = entry.sets.filter((s) => s.completed && s.repsOrSec > 0).length;
      if (completedSets <= 0) continue;
      balance[bucket] += completedSets;
      balance.totalStrengthSets += completedSets;
    }
  }

  balance.hasActivity = balance.totalStrengthSets > 0 || balance.mobilitySessions > 0;
  return balance;
}

/** Local calendar days keep adjacent windows disjoint across DST changes. */
export function computeTrainingProgress(
  sessions: readonly WorkoutSession[],
  exercises: readonly CalisthenicsExercise[],
  now = new Date(),
) {
  const previousEnd = new Date(now);
  previousEnd.setDate(previousEnd.getDate() - 6);
  previousEnd.setHours(0, 0, 0, -1);
  const days = Array.from({ length: 28 }, (_, index) => {
    const date = new Date(now);
    date.setDate(date.getDate() - 27 + index);
    return { date, active: false };
  });
  const byDay = new Map(days.map(day => [day.date.toDateString(), day]));
  for (const session of sessions) {
    if (session.deletedAt) continue;
    const date = new Date(session.finishedAt);
    if (date > now) continue;
    const day = byDay.get(date.toDateString());
    if (day && (session.kind === "mobility" || session.entries.some(entry =>
      entry.sets.some(set => set.completed && set.repsOrSec > 0)))) {
      day.active = true;
    }
  }
  return {
    days,
    balance: computeWeeklyPatternBalance(sessions, exercises, now),
    previous: computeWeeklyPatternBalance(sessions, exercises, previousEnd),
  };
}
