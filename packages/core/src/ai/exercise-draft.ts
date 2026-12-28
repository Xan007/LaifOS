import { z } from "zod";
import {
  MOVEMENT_PATTERNS,
  MUSCLE_GROUPS,
  TRAINING_EQUIPMENT,
  exerciseModeSchema,
  movementPatternSchema,
  muscleGroupSchema,
  trainingEquipmentSchema,
} from "../schemas/training.ts";
import type { TrainingRunChat } from "./training-coach.ts";

export const exerciseDraftSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  alias: z.string().trim().max(120).optional(),
  pattern: movementPatternSchema.default("other"),
  mode: exerciseModeSchema.default("reps"),
  equipment: trainingEquipmentSchema.default("none"),
  primaryMuscles: z.array(muscleGroupSchema).max(6).default([]),
  secondaryMuscles: z.array(muscleGroupSchema).max(8).default([]),
  cue: z.string().trim().max(220).optional(),
});
export type ExerciseDraftProposal = z.infer<typeof exerciseDraftSchema>;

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

export function sanitizeExerciseDraft(raw: unknown): ExerciseDraftProposal {
  const parsed = exerciseDraftSchema.parse(raw);
  const primarySet = new Set(parsed.primaryMuscles);
  const secondaryMuscles = [...new Set(parsed.secondaryMuscles)].filter((m) => !primarySet.has(m));
  return {
    ...parsed,
    primaryMuscles: [...primarySet],
    secondaryMuscles,
  };
}

export async function draftExerciseWithAi(params: {
  name: string;
  runChat: TrainingRunChat;
  abortSignal?: AbortSignal;
}): Promise<ExerciseDraftProposal> {
  const cleanName = params.name.trim();
  if (!cleanName) throw new Error("EXERCISE_NAME_REQUIRED");

  const systemPrompt = [
    "Eres un asistente técnico de calistenia y entrenamiento en español natural.",
    "Corrige si hace falta el nombre del ejercicio (ej. 'planch lean' -> 'Planche lean') y devuelve sus datos biomecánicos reales.",
    "Responde SOLO JSON válido sin texto extra, sin emojis y sin frases motivacionales.",
    `pattern permitido: ${MOVEMENT_PATTERNS.join(" | ")}`,
    "mode permitido: reps | hold (usa hold para isométricos/planchas/palancas por tiempo).",
    `equipment permitido: ${TRAINING_EQUIPMENT.join(" | ")}`,
    `primaryMuscles y secondaryMuscles permitidos: ${MUSCLE_GROUPS.join(" | ")}`,
    'Formato exacto: {"name":"...","alias":"...","pattern":"...","mode":"reps|hold","equipment":"...","primaryMuscles":["..."],"secondaryMuscles":["..."],"cue":"1-2 frases cortas de técnica segura en español."}',
  ].join("\n");

  const response = await params.runChat({
    systemPrompt,
    messages: [{ role: "user", content: `Ejercicio: ${cleanName}` }],
    signal: params.abortSignal,
  });

  const json = extractJsonObject(response.content);
  if (!json) throw new Error("INVALID_EXERCISE_DRAFT_JSON");
  return sanitizeExerciseDraft(json);
}
