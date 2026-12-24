import { z } from "zod";
import { normalizeHabitAnchors, type HabitRoot } from "../schemas/habits.ts";
import type { AiChatRequest, AiChatResponse } from "./types.ts";

export const habitStartActionSchema = z.object({
  mode: z.literal("action"),
  microStep: z.string().trim().min(3).max(120),
  durationMinutes: z.union([z.literal(2), z.literal(3), z.literal(5)]),
  anchorLine: z.string().trim().min(3).max(110),
});

export const habitStartClarifySchema = z.object({
  mode: z.literal("clarify"),
  question: z.string().trim().min(4).max(180),
  quickHints: z.array(z.string().trim().min(1).max(50)).max(3).optional(),
});

export const habitStartNudgeResponseSchema = z.discriminatedUnion("mode", [
  habitStartActionSchema,
  habitStartClarifySchema,
]);

export type HabitStartAction = z.infer<typeof habitStartActionSchema>;
export type HabitStartClarify = z.infer<typeof habitStartClarifySchema>;
export type HabitStartNudgeResponse = z.infer<typeof habitStartNudgeResponseSchema>;

export interface HabitStartPayload {
  habitName: string;
  fullLeafLabel?: string;
  minimalLeafLabel?: string;
  contextNote?: string;
  whyWant: string[];
  whyAvoid: string[];
  activeExperiments: string[];
  workedBefore: string[];
  blockingRightNow: string;
}

export interface HabitStartAssistantConfig {
  name?: string;
  tone?: string;
}

export type HabitStartRunChat = (request: AiChatRequest) => Promise<AiChatResponse>;

function extractJsonObject(raw: string): unknown {
  const withoutThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(withoutThink);
  const candidate = fenced?.[1]?.trim() ?? withoutThink;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function buildHabitStartPayload(params: {
  habitName: string;
  fullLeafLabel?: string;
  minimalLeafLabel?: string;
  contextNote?: string;
  whyWant?: string | readonly string[];
  whyAvoid?: string | readonly string[];
  roots?: readonly HabitRoot[];
  blockingRightNow: string;
}): { payload: HabitStartPayload; previewText: string } {
  const roots = params.roots ?? [];
  const activeExperiments = roots
    .filter((root) => root.kind === "experiment" && root.status === "active")
    .slice(-3)
    .reverse()
    .map((root) => root.text.trim().slice(0, 160))
    .filter(Boolean);

  const workedBefore = roots
    .filter((root) => root.status === "working")
    .slice(-3)
    .reverse()
    .map((root) => root.text.trim().slice(0, 160))
    .filter(Boolean);

  const payload: HabitStartPayload = {
    habitName: params.habitName.trim(),
    ...(params.fullLeafLabel?.trim() ? { fullLeafLabel: params.fullLeafLabel.trim() } : {}),
    ...(params.minimalLeafLabel?.trim() ? { minimalLeafLabel: params.minimalLeafLabel.trim() } : {}),
    ...(params.contextNote?.trim() ? { contextNote: params.contextNote.trim() } : {}),
    whyWant: normalizeHabitAnchors(params.whyWant) ?? [],
    whyAvoid: normalizeHabitAnchors(params.whyAvoid) ?? [],
    activeExperiments,
    workedBefore,
    blockingRightNow: params.blockingRightNow.trim().slice(0, 300),
  };

  const lines = [
    `Hábito: ${payload.habitName}`,
    payload.fullLeafLabel ? `Hoja completa: ${payload.fullLeafLabel}` : "",
    payload.minimalLeafLabel ? `Hoja mínima: ${payload.minimalLeafLabel}` : "",
    payload.contextNote ? `Contexto de este árbol: ${payload.contextNote}` : "",
    payload.whyWant.length > 0 ? `Lo que sí quiero:\n${payload.whyWant.map((w) => `- ${w}`).join("\n")}` : "",
    payload.whyAvoid.length > 0 ? `Lo que no quiero repetir:\n${payload.whyAvoid.map((w) => `- ${w}`).join("\n")}` : "",
    payload.activeExperiments.length > 0
      ? `Estoy probando:\n${payload.activeExperiments.map((e) => `- ${e}`).join("\n")}`
      : "",
    payload.workedBefore.length > 0
      ? `Me funcionó antes:\n${payload.workedBefore.map((w) => `- ${w}`).join("\n")}`
      : "",
    `Qué me frena ahora mismo: ${payload.blockingRightNow}`,
  ].filter(Boolean);

  return { payload, previewText: lines.join("\n") };
}

function buildToneInstruction(config?: HabitStartAssistantConfig): string {
  const tone = config?.tone?.trim();
  return tone
    ? `Tono preferido: ${tone}.`
    : "Tono: cercano, calmado, pragmático, cero sermones, cero cursilería, en español natural.";
}

function formatPayloadForPrompt(payload: HabitStartPayload): string {
  return [
    `Hábito: ${payload.habitName}`,
    payload.fullLeafLabel ? `Hoja completa: ${payload.fullLeafLabel}` : "",
    payload.minimalLeafLabel ? `Hoja mínima: ${payload.minimalLeafLabel}` : "",
    payload.contextNote ? `Contexto real: ${payload.contextNote}` : "",
    payload.whyWant.length > 0 ? `Lo que sí quiere: ${payload.whyWant.join(" | ")}` : "",
    payload.whyAvoid.length > 0 ? `Lo que no quiere repetir: ${payload.whyAvoid.join(" | ")}` : "",
    payload.activeExperiments.length > 0
      ? `Experimentos activos: ${payload.activeExperiments.join(" | ")}`
      : "",
    payload.workedBefore.length > 0 ? `Le funcionó antes: ${payload.workedBefore.join(" | ")}` : "",
    `Qué lo frena en este instante: ${payload.blockingRightNow}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function nudgeHabitStart(params: {
  payload: HabitStartPayload;
  runChat: HabitStartRunChat;
  questionAsked?: string;
  clarifyAnswer?: string;
  assistantConfig?: HabitStartAssistantConfig;
  abortSignal?: AbortSignal;
}): Promise<HabitStartNudgeResponse> {
  params.abortSignal?.throwIfAborted();

  const hasClarifyAnswer = Boolean(params.clarifyAnswer?.trim());
  const systemPrompt = [
    buildToneInstruction(params.assistantConfig),
    "Tu tarea es destrabar al usuario AHORA MISMO para que dé el primer paso de este hábito.",
    "Reglas obligatorias:",
    "- Cero sesiones largas, cero compras, cero consejos que contradigan su contextNote o lo que lo frena ahora.",
    hasClarifyAnswer
      ? '- Ya respondió la aclaración. Responde OBLIGATORIAMENTE con mode="action".'
      : '- Si el bloqueo es muy vago y falta un dato clave del entorno físico (que no esté en contextNote), puedes hacer 1 sola pregunta ultracorta con mode="clarify". Si ya dio un motivo puntual, responde directo con mode="action" sin hacerlo perder tiempo.',
    '- En mode="action":',
    "  * microStep (<= 120 caracteres): 1 sola acción física ridículamente fácil para los próximos 2 a 5 minutos.",
    "  * durationMinutes: 2, 3 o 5.",
    "  * anchorLine (<= 110 caracteres): 1 frase corta y honesta que conecte el paso con su whyWant/whyAvoid (o un recordatorio sereno sin culpa si no tiene anclas).",
    'Responde SOLO JSON válido con una de estas formas:',
    '{"mode":"action","microStep":"...","durationMinutes":3,"anchorLine":"..."}',
    'o {"mode":"clarify","question":"...","quickHints":["...","..."]}',
  ].join("\n");

  const userMessage = [
    formatPayloadForPrompt(params.payload),
    params.questionAsked && hasClarifyAnswer
      ? `Pregunta previa: ${params.questionAsked}\nRespuesta del usuario: ${params.clarifyAnswer!.trim()}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const response = await params.runChat({
    systemPrompt,
    messages: [{ role: "user", content: userMessage }],
    signal: params.abortSignal,
  });

  params.abortSignal?.throwIfAborted();
  const parsed = extractJsonObject(response.content);
  return habitStartNudgeResponseSchema.parse(parsed);
}
