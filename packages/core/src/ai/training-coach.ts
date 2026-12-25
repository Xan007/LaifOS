import { z } from "zod";
import {
  MUSCLE_LABELS_ES,
  TRAINING_EQUIPMENT_LABELS_ES,
  TRAINING_WIKI_CATEGORIES,
  muscleGroupSchema,
  type CalisthenicsExercise,
  type TrainingSettings,
  type WorkoutTemplate,
} from "../schemas/training.ts";
import type { MuscleReadinessMap } from "../training/fatigue.ts";
import {
  isExerciseCompatibleWithEquipment,
  type TodayEquipmentSelection,
} from "../training/equipment.ts";
import { resolveTodayWellbeing } from "../training/gentle-day.ts";
import type { AiChatRequest, AiChatResponse } from "./types.ts";

export type TrainingRunChat = (request: AiChatRequest) => Promise<AiChatResponse>;

export const adaptedWorkoutSchema = z.object({
  summary: z.string().trim().min(4).max(320),
  suggestionNote: z.string().trim().max(260).optional(),
  exercises: z
    .array(
      z.object({
        exerciseId: z.string().min(1),
        targetSets: z.number().int().min(1).max(12),
        targetRepsOrSec: z.number().int().min(1).max(300),
        restSeconds: z.number().int().min(0).max(300),
        note: z.string().trim().max(240).optional(),
      }),
    )
    .min(1)
    .max(12),
});
export type AdaptedWorkoutProposal = z.infer<typeof adaptedWorkoutSchema>;

export const rotationQuestionSchema = z.object({
  question: z.string().trim().min(4).max(240),
  quickHints: z.array(z.string().trim().min(1).max(60)).max(3).optional(),
});
export type RotationQuestion = z.infer<typeof rotationQuestionSchema>;

export const rotationProposalSchema = z.object({
  summary: z.string().trim().min(4).max(320),
  templates: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        notes: z.string().trim().max(300).optional(),
        exercises: z
          .array(
            z.object({
              exerciseId: z.string().min(1),
              targetSets: z.number().int().min(1).max(12),
              targetRepsOrSec: z.number().int().min(1).max(300),
              restSeconds: z.number().int().min(0).max(300),
            }),
          )
          .min(1)
          .max(10),
      }),
    )
    .min(1)
    .max(4),
});
export type RotationProposal = z.infer<typeof rotationProposalSchema>;

export const wikiDraftSchema = z.object({
  title: z.string().trim().min(2).max(140),
  category: z.enum(TRAINING_WIKI_CATEGORIES).default("personal"),
  content: z.string().trim().min(10).max(6000),
  suggestedPrimaryMuscles: z.array(muscleGroupSchema).max(4).optional(),
});
export type WikiDraftProposal = z.infer<typeof wikiDraftSchema>;

const BASE_COACH_RULES = [
  "Eres un compañero tranquilo de calistenia en español natural.",
  "Cero presión, cero culpa, cero tono de sargento, cero frases motivacionales cliché, cero emojis.",
  "Respeta las molestias físicas y el descanso. Si el usuario lleva varios días sin entrenar, normalízalo.",
  "Responde SOLO JSON válido sin texto extra.",
].join("\n");

function extractJsonObject(raw: string): unknown {
  const withoutThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(withoutThink);
  const body = fenced?.[1]?.trim() ?? withoutThink;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(body.slice(start, end + 1)) as unknown;
  } catch {
    return null;
  }
}

export function buildTrainingAiContextPreview(params: {
  muscleMap: MuscleReadinessMap;
  exercises: readonly CalisthenicsExercise[];
  settings?: Partial<TrainingSettings>;
  template?: WorkoutTemplate | null;
  todayEquipment?: TodayEquipmentSelection;
}): string {
  const tired = Object.values(params.muscleMap)
    .filter((m) => m.state !== "fresh")
    .map((m) => `${MUSCLE_LABELS_ES[m.muscle]}: ${m.state} (${m.detailEs})`);
  const eq = (params.settings?.equipment ?? ["none"]).map((e) => TRAINING_EQUIPMENT_LABELS_ES[e]).join(", ");
  const hasTodayFilter = params.todayEquipment !== undefined && params.todayEquipment !== null;
  const todayEqLabel = hasTodayFilter
    ? (params.todayEquipment!.length ? params.todayEquipment! : ["none" as const])
        .map((e) => TRAINING_EQUIPMENT_LABELS_ES[e])
        .join(", ")
    : "";
  const candidateExercises = hasTodayFilter
    ? params.exercises.filter((e) => isExerciseCompatibleWithEquipment(e, params.todayEquipment!))
    : params.exercises;
  const exList = candidateExercises
    .slice(0, 40)
    .map((e) => `${e.id}: ${e.name} (${e.mode}, primarios: ${e.primaryMuscles.join("/") || "ninguno"})`);

  const todayWellbeing = resolveTodayWellbeing(params.settings);
  const wellbeingLine =
    todayWellbeing === "rest"
      ? "Cómo se siente hoy: día de descanso elegido (no presionar para entrenar)."
      : todayWellbeing === "light"
        ? "Cómo se siente hoy: poca energía / modo suave (sugerir sesión corta sin culpa)."
        : "";

  return [
    `Equipo: ${eq}`,
    hasTodayFilter ? `Equipo disponible HOY: ${todayEqLabel}` : "",
    wellbeingLine,
    params.settings?.contextNote ? `Contexto: ${params.settings.contextNote}` : "",
    params.template ? `Rutina actual: ${params.template.name}` : "",
    tired.length ? `Estado muscular:\n${tired.join("\n")}` : "Estado muscular: todo fresco",
    exList.length ? `Ejercicios disponibles:\n${exList.join("\n")}` : "Ejercicios disponibles: ninguno todavía",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function adaptWorkoutWithAi(params: {
  template: WorkoutTemplate;
  exercises: readonly CalisthenicsExercise[];
  muscleMap: MuscleReadinessMap;
  settings?: Partial<TrainingSettings>;
  todayEquipment?: TodayEquipmentSelection;
  userNote: string;
  runChat: TrainingRunChat;
  abortSignal?: AbortSignal;
}): Promise<AdaptedWorkoutProposal> {
  const hasTodayFilter = params.todayEquipment !== undefined && params.todayEquipment !== null;
  const allowedExercises = hasTodayFilter
    ? params.exercises.filter((e) => isExerciseCompatibleWithEquipment(e, params.todayEquipment!))
    : params.exercises;
  const allowedIds = new Set(allowedExercises.map((e) => e.id));
  const systemPrompt = [
    BASE_COACH_RULES,
    "Adapta la sesión de HOY según cómo se siente el usuario, su mapa de fatiga y el tiempo disponible.",
    hasTodayFilter
      ? "Usa EXCLUSIVAMENTE ejercicios compatibles con el equipo disponible HOY."
      : "",
    "Usa EXCLUSIVAMENTE exerciseId que existan en la lista de ejercicios disponibles.",
    'Devuelve JSON: {"summary":"...","suggestionNote":"...","exercises":[{"exerciseId":"...","targetSets":2,"targetRepsOrSec":8,"restSeconds":75,"note":"..."}]}',
  ]
    .filter(Boolean)
    .join("\n");

  const context = buildTrainingAiContextPreview(params);
  const response = await params.runChat({
    systemPrompt,
    messages: [{ role: "user", content: `${context}\n\nLo que cuenta hoy: ${params.userNote.trim()}` }],
    signal: params.abortSignal,
  });

  const parsed = adaptedWorkoutSchema.parse(extractJsonObject(response.content));
  const validExercises = parsed.exercises.filter((item) => allowedIds.has(item.exerciseId));
  if (!validExercises.length) throw new Error("NO_VALID_EXERCISES");
  return { ...parsed, exercises: validExercises };
}

export async function askRotationQuestionWithAi(params: {
  exercises: readonly CalisthenicsExercise[];
  settings?: Partial<TrainingSettings>;
  runChat: TrainingRunChat;
  abortSignal?: AbortSignal;
}): Promise<RotationQuestion> {
  const systemPrompt = [
    BASE_COACH_RULES,
    "Haz EXACTAMENTE 1 pregunta corta y práctica para entender el espacio, equipo o tiempo disponible antes de proponer una rotación simple.",
    'Devuelve JSON: {"question":"...","quickHints":["...","...","..."]}',
  ].join("\n");

  const eq = (params.settings?.equipment ?? ["none"]).map((e) => TRAINING_EQUIPMENT_LABELS_ES[e]).join(", ");
  const response = await params.runChat({
    systemPrompt,
    messages: [{ role: "user", content: `Equipo marcado: ${eq}. Ejercicios guardados: ${params.exercises.length}.` }],
    signal: params.abortSignal,
  });
  return rotationQuestionSchema.parse(extractJsonObject(response.content));
}

export async function proposeRotationWithAi(params: {
  exercises: readonly CalisthenicsExercise[];
  muscleMap: MuscleReadinessMap;
  settings?: Partial<TrainingSettings>;
  questionAsked: string;
  userAnswer: string;
  runChat: TrainingRunChat;
  abortSignal?: AbortSignal;
}): Promise<RotationProposal> {
  const allowedIds = new Set(params.exercises.map((e) => e.id));
  const systemPrompt = [
    BASE_COACH_RULES,
    "Propón 2 o 3 rutinas sencillas en cola flexible usando EXCLUSIVAMENTE los exerciseId disponibles.",
    'Devuelve JSON: {"summary":"...","templates":[{"name":"...","notes":"...","exercises":[{"exerciseId":"...","targetSets":3,"targetRepsOrSec":8,"restSeconds":90}]}]}',
  ].join("\n");
  const context = buildTrainingAiContextPreview(params);
  const response = await params.runChat({
    systemPrompt,
    messages: [
      {
        role: "user",
        content: `${context}\n\nPregunta: ${params.questionAsked}\nRespuesta: ${params.userAnswer.trim()}`,
      },
    ],
    signal: params.abortSignal,
  });
  const parsed = rotationProposalSchema.parse(extractJsonObject(response.content));
  const templates = parsed.templates
    .map((tpl) => ({ ...tpl, exercises: tpl.exercises.filter((e) => allowedIds.has(e.exerciseId)) }))
    .filter((tpl) => tpl.exercises.length > 0);
  if (!templates.length) throw new Error("NO_VALID_TEMPLATES");
  return { ...parsed, templates };
}

export async function draftWikiNoteWithAi(params: {
  topic: string;
  runChat: TrainingRunChat;
  abortSignal?: AbortSignal;
}): Promise<WikiDraftProposal> {
  const systemPrompt = [
    BASE_COACH_RULES,
    "Redacta una nota educativa breve, clara y práctica para la wiki personal de calistenia del usuario.",
    "Usa párrafos cortos y lenguaje humano, sin relleno ni tecnicismos innecesarios.",
    'Devuelve JSON: {"title":"...","category":"routines|muscles|progression|recovery|personal","content":"..."}',
  ].join("\n");
  const response = await params.runChat({
    systemPrompt,
    messages: [{ role: "user", content: `Quiero aprender y guardar una nota sobre: ${params.topic.trim()}` }],
    signal: params.abortSignal,
  });
  return wikiDraftSchema.parse(extractJsonObject(response.content));
}
