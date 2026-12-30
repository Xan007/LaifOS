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
  const muscles = getTemplatePrimaryMuscles(template, exercises);
  if (!muscles.length) return 0;
  let penalty = 0;
  for (const m of muscles) {
    const info = muscleMap[m];
    if (info.state === "pain") penalty += 200;
    else if (info.state === "fatigued") penalty += 60 + info.score;
    else if (info.state === "recovering") penalty += 20 + info.score * 0.4;
  }
  return penalty / muscles.length;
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

  const others = active
    .filter((t) => t.id !== chosen.id && !completedTodayIds.has(routineFamily(t)))
    .sort(
      (a, b) =>
        templateReadinessPenalty(a, exercises, muscleMap) -
        templateReadinessPenalty(b, exercises, muscleMap),
    );
  const bestAlternative = others[0] ?? null;

  let whisperEs: string | null = null;
  if (painTargetMuscles.length > 0) {
    const names = formatPainMusclesPhrase(painTargetMuscles);
    whisperEs = bestAlternative
      ? `Tienes molestia en ${names}. Si prefieres, hoy puedes pasar a ${bestAlternative.name} o ir muy suave.`
      : `Tienes molestia en ${names}. Escucha tu cuerpo y haz solo lo que no moleste.`;
  } else if (fatiguedTargetMuscles.length > 0) {
    const fatiguedLead = formatFatiguedMusclesSentence(fatiguedTargetMuscles);
    whisperEs = bestAlternative
      ? `${fatiguedLead}. Si te provoca, puedes pasar a ${bestAlternative.name} hoy o hacer una versión suave.`
      : `${fatiguedLead}. Puedes hacer menos series o descansar sin problema.`;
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
    alternativeTemplate:
      painTargetMuscles.length > 0 || fatiguedTargetMuscles.length > 0 ? bestAlternative : null,
  };
}
