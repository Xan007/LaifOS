import type { Habit, HabitTrainingLink } from "../schemas/habits.ts";
import type {
  CalisthenicsExercise,
  WorkoutSession,
  WorkoutTemplate,
} from "../schemas/training.ts";
import { routineFamily } from "./rotation.ts";

export interface LinkedHabitCandidate {
  id: string;
  name: string;
  paused?: boolean;
  linkedTraining?: HabitTrainingLink | null;
}

export function sessionCivilDate(session: Pick<WorkoutSession, "finishedAt">): string {
  const date = new Date(session.finishedAt);
  if (Number.isNaN(date.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isCardioOrJumpRopeSession(
  session: Pick<WorkoutSession, "templateName" | "kind" | "entries">,
  exercises: readonly CalisthenicsExercise[] = [],
): boolean {
  if (session.kind === "mobility") return true;
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const nameNorm = session.templateName
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  if (/cuerda|comba|cardio|correr|trot|bici|salto|jump|rope|hiit|movilidad/.test(nameNorm)) {
    return true;
  }
  return session.entries.some((entry) => {
    const ex = exById.get(entry.exerciseId);
    if (ex?.equipment === "jump_rope") return true;
    const label = (entry.exerciseName ?? ex?.name ?? "")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase();
    return /cuerda|comba|cardio|salto|jump|rope/.test(label);
  });
}

export function matchesLinkedTraining(
  link: HabitTrainingLink | null | undefined,
  session: Pick<WorkoutSession, "templateId" | "templateName" | "kind" | "entries">,
  templates: readonly WorkoutTemplate[] = [],
  exercises: readonly CalisthenicsExercise[] = [],
): boolean {
  if (!link) return false;
  if (link.mode === "any") return true;
  if (link.mode === "cardio") return isCardioOrJumpRopeSession(session, exercises);
  if (link.mode === "routine") {
    if (!session.templateId) return false;
    if (link.templateId && session.templateId === link.templateId) return true;
    const tpl = templates.find((t) => t.id === session.templateId);
    if (tpl && link.familyId && routineFamily(tpl) === link.familyId) return true;
    if (tpl && link.templateId) {
      const target = templates.find((t) => t.id === link.templateId);
      if (target && routineFamily(tpl) === routineFamily(target)) return true;
    }
    return false;
  }
  return false;
}

export function resolveWorkoutLeafKind(
  session: Pick<WorkoutSession, "kind" | "entries">,
  options?: { gentle?: boolean },
): "full" | "minimal" {
  if (options?.gentle) return "minimal";
  if (session.kind === "mobility") return "minimal";
  return "full";
}

export function describeTrainingLinkEs(
  link: HabitTrainingLink | null | undefined,
  templates: readonly WorkoutTemplate[] = [],
): string | null {
  if (!link) return null;
  if (link.mode === "any") return "Cualquier entreno";
  if (link.mode === "cardio") return "Cuerda o cardio";
  if (link.mode === "routine") {
    const target = templates.find(
      (t) =>
        (link.templateId && t.id === link.templateId) ||
        (link.familyId && routineFamily(t) === link.familyId && !t.familyId),
    ) ?? templates.find((t) => link.familyId && routineFamily(t) === link.familyId);
    return target ? `Rutina ${target.name}` : "Rutina específica";
  }
  return null;
}

export function findLinkedHabitsForSession<T extends LinkedHabitCandidate>(
  habits: readonly T[],
  session: Pick<WorkoutSession, "templateId" | "templateName" | "kind" | "entries">,
  templates: readonly WorkoutTemplate[] = [],
  exercises: readonly CalisthenicsExercise[] = [],
  legacyLinkedHabitId?: string | null,
): T[] {
  const active = habits.filter((h) => !h.paused);
  const matched: T[] = [];
  for (const habit of active) {
    if (matchesLinkedTraining(habit.linkedTraining, session, templates, exercises)) {
      matched.push(habit);
    }
  }
  if (matched.length > 0) return matched;
  if (legacyLinkedHabitId) {
    const legacy = active.find((h) => h.id === legacyLinkedHabitId && h.linkedTraining === undefined);
    if (legacy) return [legacy];
  }
  return [];
}

export function habitLinkedTrainingLabel(
  habit: Pick<Habit, "linkedTraining">,
  templates: readonly WorkoutTemplate[] = [],
): string | null {
  return describeTrainingLinkEs(habit.linkedTraining, templates);
}
