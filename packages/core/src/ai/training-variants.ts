import { z } from "zod";
import {
  type CalisthenicsExercise,
  type TrainingSettings,
  type WarmupStep,
  type WorkoutTemplate,
} from "../schemas/training.ts";
import type { MuscleReadinessMap } from "../training/fatigue.ts";
import { routineFamily } from "../training/rotation.ts";
import {
  buildTrainingAiContextPreview,
  type TrainingRunChat,
} from "./training-coach.ts";

const aiExerciseSlotSchema = z.object({
  exerciseId: z.string().min(1),
  targetSets: z.number().int().min(1).max(12),
  targetRepsOrSec: z.number().int().min(1).max(300),
  restSeconds: z.number().int().min(0).max(300).default(75),
  note: z.string().trim().max(240).optional(),
});

const aiWarmupStepSchema = z.object({
  title: z.string().trim().min(1).max(100),
  durationSeconds: z.number().int().min(15).max(300).default(45),
  note: z.string().trim().max(200).optional(),
});

export const routineVariantProposalItemSchema = z.object({
  label: z.string().trim().min(1).max(50),
  notes: z.string().trim().max(300).optional(),
  executionStyle: z.enum(["sets", "circuit"]).optional(),
  exercises: z.array(aiExerciseSlotSchema).min(1).max(12),
});

export const routineWithVariantsProposalSchema = z.object({
  summary: z.string().trim().min(4).max(320),
  baseName: z.string().trim().min(1).max(80),
  kind: z.enum(["strength", "mobility"]).default("strength"),
  warmupSteps: z.array(aiWarmupStepSchema).max(8).optional(),
  variants: z.array(routineVariantProposalItemSchema).min(1).max(4),
});

export type RoutineVariantProposalItem = z.infer<typeof routineVariantProposalItemSchema>;
export type RoutineWithVariantsProposal = z.infer<typeof routineWithVariantsProposalSchema>;

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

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

export function buildRoutineVariantsAiContextPreview(params: {
  muscleMap: MuscleReadinessMap;
  exercises: readonly CalisthenicsExercise[];
  settings?: Partial<TrainingSettings>;
  existingTemplate?: WorkoutTemplate | null;
  linkedHabitSummary?: string | null;
}): string {
  const base = buildTrainingAiContextPreview({
    muscleMap: params.muscleMap,
    exercises: params.exercises,
    settings: params.settings,
    template: params.existingTemplate ?? null,
  });
  const progressions = params.exercises
    .filter((e) => e.easierId || e.harderId)
    .slice(0, 15)
    .map((e) => {
      const parts = [
        e.easierId ? `más fácil: ${e.easierId}` : "",
        e.harderId ? `más difícil: ${e.harderId}` : "",
      ].filter(Boolean);
      return `${e.id} (${e.name}): ${parts.join(", ")}`;
    });

  return [
    params.linkedHabitSummary ? `Árbol conectado: ${params.linkedHabitSummary}` : "",
    base,
    progressions.length ? `Progresiones del catálogo:\n${progressions.join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function resolveCatalogExerciseId(
  rawId: string,
  byId: ReadonlyMap<string, CalisthenicsExercise>,
  byName: ReadonlyMap<string, CalisthenicsExercise>,
): string | null {
  if (byId.has(rawId)) return rawId;
  const norm = normalizeText(rawId);
  const exact = byName.get(norm);
  if (exact) return exact.id;
  for (const [name, ex] of byName) {
    if (name.includes(norm) || norm.includes(name)) return ex.id;
  }
  return null;
}

export async function generateRoutineWithVariantsWithAi(params: {
  prompt: string;
  exercises: readonly CalisthenicsExercise[];
  muscleMap: MuscleReadinessMap;
  settings?: Partial<TrainingSettings>;
  existingTemplate?: WorkoutTemplate | null;
  linkedHabitSummary?: string | null;
  runChat: TrainingRunChat;
  abortSignal?: AbortSignal;
}): Promise<RoutineWithVariantsProposal> {
  const byId = new Map(params.exercises.map((e) => [e.id, e]));
  const byName = new Map(params.exercises.map((e) => [normalizeText(e.name), e]));
  const modeLine = params.existingTemplate
    ? `Crea 1 o 2 variantes nuevas compatibles para la rutina existente "${params.existingTemplate.name}" (ej. versión rápida, baja energía, solo suelo o distinto equipo).`
    : "Diseña una rutina clara con sus variantes solicitadas (por ejemplo Casa, Universidad, Express 15 min) y un calentamiento breve acorde (3-4 pasos).";

  const systemPrompt = [
    "Eres un compañero tranquilo de calistenia en español natural.",
    "Cero presión, cero culpa, cero frases motivacionales cliché, cero emojis.",
    modeLine,
    "Usa EXCLUSIVAMENTE exerciseId del catálogo disponible. Respetar fatiga y molestias.",
    "Responde SOLO JSON válido sin texto extra.",
    'Esquema JSON: {"summary":"...","baseName":"...","kind":"strength","warmupSteps":[{"title":"...","durationSeconds":45,"note":"..."}],"variants":[{"label":"Casa","notes":"...","executionStyle":"sets","exercises":[{"exerciseId":"...","targetSets":3,"targetRepsOrSec":8,"restSeconds":75,"note":"..."}]}]}',
  ].join("\n");

  const context = buildRoutineVariantsAiContextPreview(params);
  const response = await params.runChat({
    systemPrompt,
    messages: [{ role: "user", content: `${context}\n\nPedido del usuario: ${params.prompt.trim()}` }],
    signal: params.abortSignal,
  });

  const parsed = routineWithVariantsProposalSchema.parse(extractJsonObject(response.content));
  const sanitizedVariants = parsed.variants
    .map((variant) => {
      const seen = new Set<string>();
      const exercises = variant.exercises
        .map((item) => {
          const resolvedId = resolveCatalogExerciseId(item.exerciseId, byId, byName);
          if (!resolvedId || seen.has(resolvedId)) return null;
          seen.add(resolvedId);
          return { ...item, exerciseId: resolvedId };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      return { ...variant, exercises };
    })
    .filter((v) => v.exercises.length > 0);

  if (sanitizedVariants.length === 0) throw new Error("NO_VALID_VARIANTS");

  return {
    ...parsed,
    baseName: params.existingTemplate?.name ?? parsed.baseName,
    variants: sanitizedVariants,
  };
}

export function materializeRoutineVariantsProposal(params: {
  proposal: RoutineWithVariantsProposal;
  existingTemplate?: WorkoutTemplate | null;
  orderIndexStart?: number;
  nowIso?: string;
}): WorkoutTemplate[] {
  const now = params.nowIso ?? new Date().toISOString();
  const baseOrder = params.orderIndexStart ?? 0;
  const customWarmup: WarmupStep[] | undefined = params.proposal.warmupSteps?.length
    ? params.proposal.warmupSteps.map((s, idx) => ({
        id: `wu-${idx + 1}-${crypto.randomUUID().slice(0, 8)}`,
        name: s.title,
        durationSeconds: s.durationSeconds,
        cue: s.note,
      }))
    : undefined;

  if (params.existingTemplate) {
    const familyId = routineFamily(params.existingTemplate);
    return params.proposal.variants.map((variant, idx) => ({
      id: crypto.randomUUID(),
      familyId,
      name: `${params.existingTemplate!.name} (${variant.label})`,
      kind: params.proposal.kind,
      orderIndex: baseOrder + idx,
      executionStyle: variant.executionStyle ?? params.existingTemplate!.executionStyle ?? "sets",
      exercises: variant.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        targetSets: e.targetSets,
        targetRepsOrSec: e.targetRepsOrSec,
        restSeconds: e.restSeconds,
        note: e.note,
      })),
      notes: variant.notes,
      mediaLinks: [],
      customWarmup,
      warmupMode: customWarmup ? "custom" : undefined,
      archived: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }));
  }

  const rootId = crypto.randomUUID();
  return params.proposal.variants.map((variant, idx) => {
    const isRoot = idx === 0;
    const isGenericLabel = /^original$|^base$|^principal$/i.test(variant.label.trim());
    const name =
      isRoot && (params.proposal.variants.length === 1 || isGenericLabel)
        ? params.proposal.baseName
        : `${params.proposal.baseName} (${variant.label})`;
    return {
      id: isRoot ? rootId : crypto.randomUUID(),
      familyId: isRoot ? undefined : rootId,
      name,
      kind: params.proposal.kind,
      orderIndex: baseOrder + idx,
      executionStyle: variant.executionStyle ?? "sets",
      exercises: variant.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        targetSets: e.targetSets,
        targetRepsOrSec: e.targetRepsOrSec,
        restSeconds: e.restSeconds,
        note: e.note,
      })),
      notes: variant.notes,
      mediaLinks: [],
      customWarmup,
      warmupMode: customWarmup ? "custom" : undefined,
      archived: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
  });
}
