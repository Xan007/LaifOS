import { fresherRoutine, routineReadiness } from "./routine-readiness.ts";
import type {
  CalisthenicsExercise,
  MuscleGroup,
  TrainingSettings,
  WorkoutSession,
  WorkoutTemplate,
} from "../schemas/training.ts";
import type { MuscleReadinessMap } from "./fatigue.ts";
import { formatFatiguedMusclesSentence, formatPainMusclesPhrase } from "./muscle-grammar.ts";

export interface NextSessionRecommendation {
  mode: "rotation" | "free";
  template: WorkoutTemplate | null;
  isManualOverride: boolean;
  daysSinceLastWorkout: number | null;
  targetMuscles: MuscleGroup[];
  fatiguedTargetMuscles: MuscleGroup[];
  painTargetMuscles: MuscleGroup[];
  whisperEs: string | null;
  alternativeTemplate: WorkoutTemplate | null;
}

const DAY_MS = 86_400_000;

function isSameLocalCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function getTemplatePrimaryMuscles(
  template: WorkoutTemplate,
  exercises: readonly CalisthenicsExercise[],
): MuscleGroup[] {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const set = new Set<MuscleGroup>();
  for (const item of template.exercises) {
    const ex = byId.get(item.exerciseId);
    if (!ex) continue;
    for (const m of ex.primaryMuscles) set.add(m);
  }
  return [...set];
}

function templateReadinessPenalty(
  template: WorkoutTemplate,
  exercises: readonly CalisthenicsExercise[],
  muscleMap: MuscleReadinessMap,
): number {
  const fit = routineReadiness(template, exercises, muscleMap);
  return fit ? fit.rank * 101 + (100 - fit.score) : Infinity;
}

/**
 * Flexible circular rotation picker without rigid weekdays or guilt.
 * Supports free mode and manual "set as next" override.
 */
export function routineFamily(t: WorkoutTemplate) {
  return t.familyId ?? t.id;
}

export function groupRoutines(templates: readonly WorkoutTemplate[], selectedId?: string) {
  const groups = new Map<string, WorkoutTemplate>();
  for (const t of templates) {
    const key = routineFamily(t);
    const current = groups.get(key);
    if (!current || t.id === selectedId || (current.id !== selectedId && t.id === key)) groups.set(key, t);
  }
  return [...groups.values()];
}

export function pickNextSession(
  templates: readonly WorkoutTemplate[],
  sessions: readonly WorkoutSession[],
  exercises: readonly CalisthenicsExercise[],
  muscleMap: MuscleReadinessMap,
  settings?: Pick<TrainingSettings, "schedulingMode" | "nextTemplateId">,
  now: Date = new Date(),
): NextSessionRecommendation {
  const mode = settings?.schedulingMode ?? "rotation";
  const available = templates
    .filter((t) => !t.archived && !t.deletedAt && t.kind !== "mobility")
    .sort((a, b) => a.orderIndex - b.orderIndex || a.createdAt.localeCompare(b.createdAt));

  const active = groupRoutines(available, settings?.nextTemplateId ?? undefined);
  const families = new Map(available.map(t => [t.id, routineFamily(t)]));
  const sortedSessions = sessions
    .filter((s) => !s.deletedAt && s.kind !== "mobility")
    .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));

  const lastSession = sortedSessions[0];
  const daysSinceLastWorkout = lastSession
    ? Math.max(0, Math.floor((now.getTime() - Date.parse(lastSession.finishedAt)) / DAY_MS))
    : null;

  if (!active.length) {
    return {
      mode,
      template: null,
      isManualOverride: false,
      daysSinceLastWorkout,
      targetMuscles: [],
      fatiguedTargetMuscles: [],
      painTargetMuscles: [],
      whisperEs: null,
      alternativeTemplate: null,
    };
  }

  const manualTemplate = settings?.nextTemplateId
    ? active.find((t) => t.id === settings.nextTemplateId) ?? null
    : null;

  let chosen: WorkoutTemplate;
  if (manualTemplate) {
    chosen = manualTemplate;
  } else if (mode === "free") {
    chosen = [...active].sort(
      (a, b) =>
        templateReadinessPenalty(a, exercises, muscleMap) -
        templateReadinessPenalty(b, exercises, muscleMap),
    )[0]!;
  } else {
    const lastWithTemplate = sortedSessions.find(
      (s) => s.templateId && families.has(s.templateId),
    );
    if (!lastWithTemplate?.templateId) {
      chosen = active[0]!;
    } else {
      const idx = active.findIndex((t) => routineFamily(t) === families.get(lastWithTemplate.templateId!));
      chosen = active[(idx + 1) % active.length]!;
    }
  }

  const targetMuscles = getTemplatePrimaryMuscles(chosen, exercises);
  const painTargetMuscles = targetMuscles.filter((m) => muscleMap[m].state === "pain");
  const fatiguedTargetMuscles = targetMuscles.filter((m) => muscleMap[m].state === "fatigued");

  const completedTodayIds = new Set<string>();
  for (const session of sortedSessions) {
    if (!session.templateId) continue;
    const finished = new Date(session.finishedAt);
    if (Number.isFinite(finished.getTime()) && isSameLocalCalendarDay(finished, now)) {
      completedTodayIds.add(families.get(session.templateId) ?? session.templateId);
    }
  }

  const bestAlternative = fresherRoutine(
    chosen, available.filter(t => !completedTodayIds.has(routineFamily(t))), exercises, muscleMap,
  );

  let whisperEs: string | null = null;
  if (painTargetMuscles.length > 0) {
    const names = formatPainMusclesPhrase(painTargetMuscles);
    whisperEs = bestAlternative
      ? `Marcaste molestia en ${names}. Otra opción es ${bestAlternative.name}.`
      : `Marcaste molestia en ${names}. Evita los movimientos que molesten.`;
  } else if (fatiguedTargetMuscles.length > 0) {
    const fatiguedLead = formatFatiguedMusclesSentence(fatiguedTargetMuscles);
    whisperEs = bestAlternative
      ? `${fatiguedLead}. Otra opción es ${bestAlternative.name}.`
      : `${fatiguedLead}. Puedes ajustar las series.`;
  }

  return {
    mode,
    template: chosen,
    isManualOverride: Boolean(manualTemplate),
    daysSinceLastWorkout,
    targetMuscles,
    fatiguedTargetMuscles,
    painTargetMuscles,
    whisperEs,
    alternativeTemplate: bestAlternative,
  };
}

/** Keep the rotation intact until a session is actually logged. */
export function pickDailySession(...args: Parameters<typeof pickNextSession>): NextSessionRecommendation {
  const scheduled = pickNextSession(...args);
  if (scheduled.isManualOverride || !scheduled.alternativeTemplate) return scheduled;
  const [templates, sessions, exercises, map, settings, now] = args;
  const suggested = pickNextSession(templates, sessions, exercises, map, {
    schedulingMode: settings?.schedulingMode ?? "rotation",
    nextTemplateId: scheduled.alternativeTemplate.id,
  }, now);
  return { ...suggested, isManualOverride: false };
}
