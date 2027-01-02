import { MUSCLE_GROUPS, type BodyFeelAfter, type CalisthenicsExercise, type MuscleFeelLog, type MuscleGroup, type WorkoutSession } from "../schemas/training.ts";
import { resolveEntryMuscles } from "./quick-session.ts";

export type MuscleReadinessState = "fresh" | "recovering" | "fatigued" | "pain";

export interface MuscleReadiness {
  muscle: MuscleGroup;
  state: MuscleReadinessState;
  /** Fatigue load from 0 (fresh) to 135 (very fatigued). */
  score: number;
  source: "feel" | "workout" | "rested";
  detailEs: string;
  lastWorkedAt?: string;
  /** Estimated hours until transitioning from fatigued -> recovering (exponential decay). */
  hoursToRecovering?: number;
  /** Estimated hours until transitioning to fresh (< 22). Omitted for fresh and pain. */
  hoursToFresh?: number;
  /** Short natural Spanish estimate of the next recovery milestone. */
  nextTransitionEs?: string;
}

export type MuscleReadinessMap = Record<MuscleGroup, MuscleReadiness>;

const HOUR_MS = 3_600_000;
const PAIN_EXPIRY_HOURS = 72;
const RBE_LOOKBACK_HOURS = 14 * 24;
const SESSION_LOOKBACK_HOURS = 168;
const FATIGUED_THRESHOLD = 52;
const RECOVERING_THRESHOLD = 22;

/**
 * Muscle-group biological recovery half-lives (hours), grounded in resistance
 * training recovery literature (Korak et al. 2015, Vieira et al. 2019,
 * Moran-Navarro et al. 2017).
 */
export const MUSCLE_HALF_LIFE_HOURS: Record<MuscleGroup, number> = {
  abs: 20,
  obliques: 20,
  calves: 22,
  forearm: 22,
  biceps: 24,
  deltoids: 25,
  triceps: 26,
  trapezius: 26,
  chest: 28,
  "upper-back": 28,
  gluteal: 34,
  quadriceps: 36,
  hamstring: 38,
  "lower-back": 38,
};

const SET_EFFORT_FACTOR = { easy: 0.75, good: 1.0, hard: 1.3 } as const;
const SESSION_FEEL_FACTOR: Record<BodyFeelAfter, number> = {
  energized: 0.72,
  good: 1.0,
  tired: 1.22,
  drained: 1.45,
};

const hoursBetween = (fromMs: number, toMs: number): number =>
  Number.isFinite(fromMs) && Number.isFinite(toMs) ? Math.max(0, (toMs - fromMs) / HOUR_MS) : Infinity;

function formatAgoEs(hours: number): string {
  if (hours < 1) return "hace menos de 1 h";
  if (hours < 48) return `hace ${Math.round(hours)} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? "hace 1 día" : `hace ${days} días`;
}

export function formatRemainingEs(hours: number): string {
  if (hours <= 1) return "menos de 1 h";
  if (hours < 48) return `~${Math.round(hours)} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? "~1 día" : `~${days} días`;
}

function stateFromScore(score: number): MuscleReadinessState {
  if (score >= FATIGUED_THRESHOLD) return "fatigued";
  if (score >= RECOVERING_THRESHOLD) return "recovering";
  return "fresh";
}

function decayWithHalfLife(load: number, elapsedHours: number, halfLifeHours: number): number {
  if (load <= 0 || elapsedHours >= SESSION_LOOKBACK_HOURS) return 0;
  const next = load * Math.exp((-elapsedHours * Math.LN2) / halfLifeHours);
  return next < 3 ? 0 : next;
}

/** Exact analytical time remaining from current score along exponential decay curve. */
function estimateRecoveryTiming(
  score: number,
  state: MuscleReadinessState,
  halfLifeHours: number,
): Pick<MuscleReadiness, "hoursToRecovering" | "hoursToFresh" | "nextTransitionEs"> {
  if (state === "fresh" || state === "pain" || score < RECOVERING_THRESHOLD) return {};
  const hoursToFresh = Math.max(1, Math.ceil(halfLifeHours * Math.log2(score / RECOVERING_THRESHOLD)));
  if (state === "fatigued") {
    const hoursToRecovering = Math.max(1, Math.ceil(halfLifeHours * Math.log2(score / FATIGUED_THRESHOLD)));
    return {
      hoursToRecovering,
      hoursToFresh,
      nextTransitionEs: `Recuperando en ${formatRemainingEs(hoursToRecovering)}, listo en ${formatRemainingEs(hoursToFresh)}`,
    };
  }
  return {
    hoursToFresh,
    nextTransitionEs: `Listo en ${formatRemainingEs(hoursToFresh)}`,
  };
}

interface SessionMuscleExposure {
  finishedAt: string;
  finishedMs: number;
  templateName: string;
  bodyFeelAfter?: BodyFeelAfter;
  effectiveSets: Partial<Record<MuscleGroup, number>>;
}

function extractSessionExposures(
  sessions: readonly WorkoutSession[],
  exerciseById: Map<string, CalisthenicsExercise>,
  nowMs: number,
): SessionMuscleExposure[] {
  const exposures: SessionMuscleExposure[] = [];
  for (const session of sessions) {
    if (session.deletedAt || session.kind === "mobility") continue;
    const finishedMs = Date.parse(session.finishedAt);
    if (!Number.isFinite(finishedMs) || finishedMs > nowMs) continue;
    const elapsed = hoursBetween(finishedMs, nowMs);
    if (elapsed > SESSION_LOOKBACK_HOURS + RBE_LOOKBACK_HOURS) continue;

    const effectiveSets: Partial<Record<MuscleGroup, number>> = {};
    for (const entry of session.entries) {
      const { primary, secondary } = resolveEntryMuscles(entry, exerciseById.get(entry.exerciseId));
      if (!primary.length && !secondary.length) continue;
      for (const set of entry.sets) {
        if (!set.completed) continue;
        const effortMult = set.effort ? SET_EFFORT_FACTOR[set.effort] : 1.0;
        for (const m of primary) effectiveSets[m] = (effectiveSets[m] ?? 0) + 1.0 * effortMult;
        for (const m of secondary) effectiveSets[m] = (effectiveSets[m] ?? 0) + 0.45 * effortMult;
      }
    }
    exposures.push({
      finishedAt: session.finishedAt,
      finishedMs,
      templateName: session.templateName,
      bodyFeelAfter: session.bodyFeelAfter,
      effectiveSets,
    });
  }
  return exposures;
}

/**
 * Evidence-based deterministic muscle readiness calculator with real biological
 * remaining-time estimates derived from each muscle's decay half-life.
 */
export function computeMuscleReadiness(
  sessions: readonly WorkoutSession[],
  exercises: readonly CalisthenicsExercise[],
  feelLogs: readonly MuscleFeelLog[],
  now: Date = new Date(),
): MuscleReadinessMap {
  const nowMs = now.getTime();
  const exerciseById = new Map(exercises.map((e) => [e.id, e]));
  const exposures = extractSessionExposures(sessions, exerciseById, nowMs);

  const loads: Record<MuscleGroup, number> = {} as Record<MuscleGroup, number>;
  const lastWorked: Partial<Record<MuscleGroup, { at: string; templateName: string; ms: number }>> = {};
  for (const muscle of MUSCLE_GROUPS) loads[muscle] = 0;
  for (const exp of exposures) {
    const elapsed = hoursBetween(exp.finishedMs, nowMs);
    if (elapsed > SESSION_LOOKBACK_HOURS) continue;
    const feelMult = exp.bodyFeelAfter ? SESSION_FEEL_FACTOR[exp.bodyFeelAfter] : 1.0;

    for (const muscle of MUSCLE_GROUPS) {
      const effSets = exp.effectiveSets[muscle];
      if (!effSets || effSets <= 0) continue;

      let priorCount = 0;
      for (const other of exposures) {
        if (other === exp) continue;
        const deltaH = (exp.finishedMs - other.finishedMs) / HOUR_MS;
        if (deltaH > 12 && deltaH <= RBE_LOOKBACK_HOURS && (other.effectiveSets[muscle] ?? 0) >= 0.9) {
          priorCount += 1;
        }
      }
      const rbeMult = priorCount >= 2 ? 0.88 : priorCount === 0 && effSets >= 3 ? 1.1 : 1.0;
      const sessionLoad = Math.min(135, 26 * Math.pow(effSets, 0.78) * feelMult * rbeMult);
      loads[muscle] += decayWithHalfLife(sessionLoad, elapsed, MUSCLE_HALF_LIFE_HOURS[muscle]);

      if (!lastWorked[muscle] || exp.finishedMs > lastWorked[muscle]!.ms) {
        lastWorked[muscle] = { at: exp.finishedAt, templateName: exp.templateName, ms: exp.finishedMs };
      }
    }
  }

  const latestFeel: Partial<Record<MuscleGroup, { log: MuscleFeelLog; ms: number }>> = {};
  for (const log of feelLogs) {
    if (log.deletedAt) continue;
    const recordedMs = Date.parse(log.recordedAt);
    const elapsed = hoursBetween(recordedMs, nowMs);
    if (!Number.isFinite(elapsed) || elapsed > SESSION_LOOKBACK_HOURS) continue;
    const prev = latestFeel[log.muscle];
    if (!prev || recordedMs > prev.ms) latestFeel[log.muscle] = { log, ms: recordedMs };
  }

  const map = {} as MuscleReadinessMap;
  for (const muscle of MUSCLE_GROUPS) {
    const rawWorkoutScore = Math.min(135, loads[muscle]);
    const workoutScore = Math.round(rawWorkoutScore);
    const worked = lastWorked[muscle];
    const feelEntry = latestFeel[muscle];
    const halfLife = MUSCLE_HALF_LIFE_HOURS[muscle];

    if (feelEntry) {
      const { log: feel, ms: feelMs } = feelEntry;
      const elapsed = hoursBetween(feelMs, nowMs);
      const workoutAfterFeel = Boolean(worked && worked.ms > feelMs + 60_000);

      if (feel.status === "pain" && elapsed <= PAIN_EXPIRY_HOURS) {
        map[muscle] = {
          muscle,
          state: "pain",
          score: 100,
          source: "feel",
          detailEs: `Marcaste molestia ${formatAgoEs(elapsed)}${feel.note ? `: ${feel.note}` : ""}`,
          lastWorkedAt: worked?.at,
        };
        continue;
      }

      if (!workoutAfterFeel && feel.status !== "pain") {
        if (feel.status === "fresh" && elapsed <= 48) {
          map[muscle] = {
            muscle,
            state: "fresh",
            score: 0,
            source: "feel",
            detailEs: `Marcaste listo ${formatAgoEs(elapsed)}${feel.note ? `: ${feel.note}` : ""}`,
            lastWorkedAt: worked?.at,
          };
          continue;
        }
        const initialFeelScore = feel.status === "tired" ? 78 : feel.status === "sore" ? 44 : 0;
        const decayedExact = decayWithHalfLife(initialFeelScore, elapsed, halfLife);
        const decayedScore = Math.round(decayedExact);
        const feelState = stateFromScore(decayedScore);
        if (feelState !== "fresh") {
          const feelLabel = feel.status === "tired" ? "Marcaste cansado" : "Marcaste recuperando";
          map[muscle] = {
            muscle,
            state: feelState,
            score: decayedScore,
            source: "feel",
            detailEs: `${feelLabel} ${formatAgoEs(elapsed)}${feel.note ? `: ${feel.note}` : ""}`,
            lastWorkedAt: worked?.at,
            ...estimateRecoveryTiming(decayedExact, feelState, halfLife),
          };
          continue;
        }
      }
    }

    const state = stateFromScore(workoutScore);
    if (worked && state !== "fresh") {
      const elapsed = hoursBetween(worked.ms, nowMs);
      const stateLabel = state === "fatigued" ? "Cansado" : "Recuperando";
      map[muscle] = {
        muscle,
        state,
        score: workoutScore,
        source: "workout",
        detailEs: `${stateLabel}: trabajado ${formatAgoEs(elapsed)} en ${worked.templateName}`,
        lastWorkedAt: worked.at,
        ...estimateRecoveryTiming(rawWorkoutScore, state, halfLife),
      };
    } else {
      map[muscle] = {
        muscle,
        state: "fresh",
        score: 0,
        source: "rested",
        detailEs: worked
          ? `Listo: última vez ${formatAgoEs(hoursBetween(worked.ms, nowMs))}`
          : "Listo para entrenar cuando quieras",
        lastWorkedAt: worked?.at,
      };
    }
  }
  return map;
}
