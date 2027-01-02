import type {
  BodyFeelAfter,
  CalisthenicsExercise,
  ExerciseMode,
  MovementPattern,
  MuscleGroup,
  WorkoutEntryLog,
  WorkoutSession,
} from "../schemas/training.ts";

export type QuickSessionPatternId = "push" | "pull" | "legs" | "core" | "mobility";

export interface QuickSessionPatternOption {
  id: QuickSessionPatternId;
  labelEs: string;
  pattern: MovementPattern;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
}

export const QUICK_SESSION_PATTERNS: readonly QuickSessionPatternOption[] = [
  {
    id: "push",
    labelEs: "Empuje",
    pattern: "push_h",
    primaryMuscles: ["chest", "deltoids", "triceps"],
    secondaryMuscles: ["abs"],
  },
  {
    id: "pull",
    labelEs: "Tirón",
    pattern: "pull_v",
    primaryMuscles: ["upper-back", "biceps"],
    secondaryMuscles: ["forearm", "trapezius"],
  },
  {
    id: "legs",
    labelEs: "Pierna",
    pattern: "legs",
    primaryMuscles: ["quadriceps", "gluteal", "hamstring"],
    secondaryMuscles: ["calves"],
  },
  {
    id: "core",
    labelEs: "Core",
    pattern: "core",
    primaryMuscles: ["abs", "obliques"],
    secondaryMuscles: ["lower-back"],
  },
  {
    id: "mobility",
    labelEs: "Movilidad",
    pattern: "mobility",
    primaryMuscles: [],
    secondaryMuscles: [],
  },
];

export function defaultMusclesForPattern(pattern: MovementPattern): {
  primary: MuscleGroup[];
  secondary: MuscleGroup[];
} {
  if (pattern === "push_h" || pattern === "push_v") {
    return { primary: ["chest", "deltoids", "triceps"], secondary: ["abs"] };
  }
  if (pattern === "pull_h" || pattern === "pull_v") {
    return { primary: ["upper-back", "biceps"], secondary: ["forearm", "trapezius"] };
  }
  if (pattern === "legs") {
    return { primary: ["quadriceps", "gluteal", "hamstring"], secondary: ["calves"] };
  }
  if (pattern === "core") {
    return { primary: ["abs", "obliques"], secondary: ["lower-back"] };
  }
  return { primary: [], secondary: [] };
}

export function resolveEntryMuscles(
  entry: Pick<WorkoutEntryLog, "exerciseId" | "pattern" | "primaryMuscles" | "secondaryMuscles">,
  exercise?: CalisthenicsExercise,
): { primary: MuscleGroup[]; secondary: MuscleGroup[] } {
  if (entry.primaryMuscles?.length || entry.secondaryMuscles?.length) {
    return {
      primary: entry.primaryMuscles ?? [],
      secondary: entry.secondaryMuscles ?? [],
    };
  }
  if (exercise) {
    return { primary: exercise.primaryMuscles, secondary: exercise.secondaryMuscles };
  }
  if (entry.pattern) {
    return defaultMusclesForPattern(entry.pattern);
  }
  return { primary: [], secondary: [] };
}

export function inferQuickPattern(rawName: string): QuickSessionPatternId {
  const text = rawName
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  if (/movilidad|estir|yoga|stretch|mobility|cadera|hombro|respir/.test(text)) return "mobility";
  if (/plancha|abdom|core|hollow|plank|l-sit|crunch|leg raise|elevacion de pierna/.test(text)) return "core";
  if (/sentadilla|zancada|pierna|glute|gemelo|lunge|squat|calf|isquio|cuadric|pistol/.test(text)) return "legs";
  if (/dominada|remo|pull|chin|bicep|row|jalon|face pull|colgar|hang/.test(text)) return "pull";
  return "push";
}

export function getLastExerciseMark(
  exerciseId: string,
  sessions: readonly WorkoutSession[],
  mode: ExerciseMode = "reps",
): { setsCount: number; repsOrSec: number } {
  const sorted = sessions
    .filter((s) => !s.deletedAt)
    .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));
  for (const session of sorted) {
    for (const entry of session.entries) {
      if (entry.exerciseId !== exerciseId) continue;
      const completed = entry.sets.filter((s) => s.completed && s.repsOrSec > 0);
      if (completed.length > 0) {
        return {
          setsCount: Math.max(1, Math.min(20, completed.length)),
          repsOrSec: Math.max(1, Math.min(600, completed[0]!.repsOrSec)),
        };
      }
    }
  }
  return { setsCount: 3, repsOrSec: mode === "hold" ? 30 : 12 };
}

export interface QuickSessionDraftItem {
  exerciseId: string;
  name: string;
  mode: ExerciseMode;
  setsCount: number;
  repsOrSec: number;
  detailed: boolean;
  detailedSets: number[];
  isAdHoc: boolean;
  quickPattern?: QuickSessionPatternId;
}

function toLocalCivilDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function buildLocalSessionTimestamp(civilDate: string, now: Date = new Date()): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(civilDate);
  if (!match) return now.toISOString();
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const todayCivil = toLocalCivilDate(now);
  const candidate =
    civilDate === todayCivil
      ? new Date(year, month, day, now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds())
      : new Date(year, month, day, 12, 0, 0, 0);
  if (Number.isNaN(candidate.getTime())) return now.toISOString();
  return candidate.getTime() > now.getTime() ? now.toISOString() : candidate.toISOString();
}

export function updateSessionDate(
  session: WorkoutSession,
  civilDate: string,
  now: Date = new Date(),
): WorkoutSession {
  const durationMs = Math.max(0, Date.parse(session.finishedAt) - Date.parse(session.startedAt));
  const finishedIso = buildLocalSessionTimestamp(civilDate, now);
  const finishedMs = Date.parse(finishedIso);
  const startedIso = new Date(Math.max(0, finishedMs - durationMs)).toISOString();
  return {
    ...session,
    startedAt: startedIso,
    finishedAt: finishedIso,
    updatedAt: now.toISOString(),
  };
}

export function buildQuickSession(params: {
  id?: string;
  title?: string;
  day?: "today" | "yesterday";
  /** Arbitrary past civil date YYYY-MM-DD (takes precedence over day when provided). */
  date?: string;
  items: readonly QuickSessionDraftItem[];
  exercises?: readonly CalisthenicsExercise[];
  bodyFeelAfter?: BodyFeelAfter;
  now?: Date;
}): WorkoutSession {
  const now = params.now ?? new Date();
  let timestamp: string;
  if (params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) {
    timestamp = buildLocalSessionTimestamp(params.date, now);
  } else {
    const sessionDate = new Date(now);
    if (params.day === "yesterday") {
      sessionDate.setDate(sessionDate.getDate() - 1);
    }
    timestamp = sessionDate.toISOString();
  }
  const exById = new Map((params.exercises ?? []).map((ex) => [ex.id, ex]));

  const entries: WorkoutEntryLog[] = params.items.map((item) => {
    const sets =
      item.detailed && item.detailedSets.length > 0
        ? item.detailedSets.slice(0, 30).map((val) => ({
            repsOrSec: Math.max(1, Math.min(3600, Math.round(val))),
            completed: true,
          }))
        : Array.from({ length: Math.max(1, Math.min(20, Math.round(item.setsCount))) }, () => ({
            repsOrSec: Math.max(1, Math.min(3600, Math.round(item.repsOrSec))),
            completed: true,
          }));

    if (!item.isAdHoc) {
      return {
        exerciseId: item.exerciseId,
        exerciseName: item.name,
        sets,
      };
    }

    const opt =
      QUICK_SESSION_PATTERNS.find((p) => p.id === (item.quickPattern ?? "push")) ??
      QUICK_SESSION_PATTERNS[0]!;
    return {
      exerciseId: item.exerciseId,
      exerciseName: item.name,
      pattern: opt.pattern,
      primaryMuscles: [...opt.primaryMuscles],
      secondaryMuscles: [...opt.secondaryMuscles],
      sets,
    };
  });

  const allMobility =
    params.items.length > 0 &&
    params.items.every((item) =>
      item.isAdHoc ? item.quickPattern === "mobility" : exById.get(item.exerciseId)?.pattern === "mobility",
    );

  return {
    id: params.id ?? crypto.randomUUID(),
    templateId: undefined,
    templateName: params.title?.trim() || "Sesión libre",
    kind: allMobility ? "mobility" : "strength",
    startedAt: timestamp,
    finishedAt: timestamp,
    entries,
    bodyFeelAfter: params.bodyFeelAfter,
    updatedAt: now.toISOString(),
    deletedAt: null,
  };
}
