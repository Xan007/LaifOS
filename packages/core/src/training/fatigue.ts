import type {
  CalisthenicsExercise,
  MuscleFeelLog,
  MuscleGroup,
  WorkoutSession,
} from "../schemas/training.ts";
import { MUSCLE_GROUPS } from "../schemas/training.ts";

export type MuscleReadinessState = "fresh" | "recovering" | "fatigued" | "pain";

export interface MuscleReadiness {
  muscle: MuscleGroup;
  state: MuscleReadinessState;
  /** Fatigue load from 0 (fresh) to 100+ (very fatigued). */
  score: number;
  source: "feel" | "workout" | "rested";
  detailEs: string;
  lastWorkedAt?: string;
}

export type MuscleReadinessMap = Record<MuscleGroup, MuscleReadiness>;

const HOUR_MS = 3_600_000;
const FEEL_DECAY_HOURS = 72;
const EFFORT_FACTOR = { easy: 0.7, good: 1.0, hard: 1.3 } as const;

function hoursAgo(iso: string, nowMs: number): number {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return Infinity;
  return Math.max(0, (nowMs - parsed) / HOUR_MS);
}

function formatAgoEs(hours: number): string {
  if (hours < 1) return "hace menos de 1 h";
  if (hours < 48) return `hace ${Math.round(hours)} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? "hace 1 día" : `hace ${days} días`;
}

function stateFromScore(score: number): MuscleReadinessState {
  if (score >= 55) return "fatigued";
  if (score >= 22) return "recovering";
  return "fresh";
}

function loadFromSet(effort: "easy" | "good" | "hard" | undefined, weight: number): number {
  const baseLoad = 16;
  const mult = effort ? EFFORT_FACTOR[effort] : 1.0;
  return baseLoad * weight * mult;
}

function decayLoad(load: number, elapsedHours: number): number {
  if (elapsedHours >= 144) return 0; // 100% fresh within 6 days
  const factor = Math.exp((-elapsedHours * Math.LN2) / 32);
  const next = load * factor;
  return next < 3 ? 0 : next;
}

/**
 * Pure deterministic muscle readiness calculator.
 * Rule: The user's own subjective MuscleFeelLog always wins over calculated math.
 */
export function computeMuscleReadiness(
  sessions: readonly WorkoutSession[],
  exercises: readonly CalisthenicsExercise[],
  feelLogs: readonly MuscleFeelLog[],
  now: Date = new Date(),
): MuscleReadinessMap {
  const nowMs = now.getTime();
  const exerciseById = new Map(exercises.map((e) => [e.id, e]));
  const loads: Record<MuscleGroup, number> = {} as Record<MuscleGroup, number>;
  const lastWorked: Partial<Record<MuscleGroup, { at: string; templateName: string; ms: number }>> = {};

  for (const muscle of MUSCLE_GROUPS) loads[muscle] = 0;

  for (const session of sessions) {
    if (session.deletedAt) continue;
    const elapsed = hoursAgo(session.finishedAt, nowMs);
    if (!Number.isFinite(elapsed) || elapsed > 168) continue;
    const finishedMs = Date.parse(session.finishedAt);

    for (const entry of session.entries) {
      const exercise = exerciseById.get(entry.exerciseId);
      if (!exercise) continue;
      for (const set of entry.sets) {
        if (!set.completed) continue;
        for (const m of exercise.primaryMuscles) {
          loads[m] += decayLoad(loadFromSet(set.effort, 1.0), elapsed);
          if (!lastWorked[m] || finishedMs > lastWorked[m]!.ms) {
            lastWorked[m] = { at: session.finishedAt, templateName: session.templateName, ms: finishedMs };
          }
        }
        for (const m of exercise.secondaryMuscles) {
          loads[m] += decayLoad(loadFromSet(set.effort, 0.45), elapsed);
          if (!lastWorked[m] || finishedMs > lastWorked[m]!.ms) {
            lastWorked[m] = { at: session.finishedAt, templateName: session.templateName, ms: finishedMs };
          }
        }
      }
    }
  }

  const latestFeel: Partial<Record<MuscleGroup, MuscleFeelLog>> = {};
  for (const log of feelLogs) {
    if (log.deletedAt) continue;
    const elapsed = hoursAgo(log.recordedAt, nowMs);
    if (elapsed > FEEL_DECAY_HOURS) continue;
    const prev = latestFeel[log.muscle];
    if (!prev || Date.parse(log.recordedAt) > Date.parse(prev.recordedAt)) {
      latestFeel[log.muscle] = log;
    }
  }

  const map = {} as MuscleReadinessMap;
  for (const muscle of MUSCLE_GROUPS) {
    const score = Math.round(Math.min(120, loads[muscle]));
    const worked = lastWorked[muscle];
    const feel = latestFeel[muscle];

    if (feel) {
      const elapsed = hoursAgo(feel.recordedAt, nowMs);
      const state: MuscleReadinessState =
        feel.status === "fresh"
          ? "fresh"
          : feel.status === "sore"
            ? "recovering"
            : feel.status === "tired"
              ? "fatigued"
              : "pain";
      const feelLabel =
        feel.status === "fresh"
          ? "Marcaste fresco"
          : feel.status === "sore"
            ? "Marcaste cargado"
            : feel.status === "tired"
              ? "Marcaste cansado"
              : "Marcaste molestia";
      map[muscle] = {
        muscle,
        state,
        score: feel.status === "fresh" ? 0 : feel.status === "sore" ? 38 : feel.status === "tired" ? 72 : 100,
        source: "feel",
        detailEs: `${feelLabel} ${formatAgoEs(elapsed)}${feel.note ? ` — ${feel.note}` : ""}`,
        lastWorkedAt: worked?.at,
      };
      continue;
    }

    const state = stateFromScore(score);
    if (worked && state !== "fresh") {
      const elapsed = hoursAgo(worked.at, nowMs);
      const stateLabel = state === "fatigued" ? "Cansado" : "Recuperando";
      map[muscle] = {
        muscle,
        state,
        score,
        source: "workout",
        detailEs: `${stateLabel} — trabajado ${formatAgoEs(elapsed)} en ${worked.templateName}`,
        lastWorkedAt: worked.at,
      };
    } else {
      map[muscle] = {
        muscle,
        state: "fresh",
        score: 0,
        source: "rested",
        detailEs: worked
          ? `Listo — última vez ${formatAgoEs(hoursAgo(worked.at, nowMs))}`
          : "Listo para entrenar cuando quieras",
        lastWorkedAt: worked?.at,
      };
    }
  }
  return map;
}
