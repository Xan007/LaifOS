import { z } from "zod";
import type { HabitRoot } from "../schemas/habits.ts";
import type { AiChatRequest, AiChatResponse } from "./types.ts";

export const habitFrictionFocusAngleSchema = z.enum([
  "environment",
  "energy",
  "time",
  "deeper",
  "practical",
]);

export const habitFrictionQuestionSchema = z.object({
  question: z.string().trim().min(4).max(240),
  focusAngle: habitFrictionFocusAngleSchema,
  quickHints: z.array(z.string().trim().min(1).max(60)).max(3).optional(),
});

export const habitRootIdeaSchema = z.object({
  title: z.string().trim().min(1).max(80),
  experimentText: z.string().trim().min(3).max(160),
  whyFitsContext: z.string().trim().min(3).max(180),
});

export const habitRootIdeasResponseSchema = z.object({
  ideas: z.array(habitRootIdeaSchema).length(2),
  suggestedContextNote: z.string().trim().min(3).max(240).optional(),
});

export type HabitFrictionFocusAngle = z.infer<typeof habitFrictionFocusAngleSchema>;
export type HabitFrictionQuestion = z.infer<typeof habitFrictionQuestionSchema>;
export type HabitRootIdea = z.infer<typeof habitRootIdeaSchema>;
export type HabitRootIdeasResponse = z.infer<typeof habitRootIdeasResponseSchema>;

export interface HabitRootContextPayload {
  habitName: string;
  fullLeafLabel?: string;
  minimalLeafLabel?: string;
  contextNote?: string;
  currentFriction: string;
  previousRoots: Array<{
    kind: HabitRoot["kind"];
    status: HabitRoot["status"];
    statusLabel: string;
    text: string;
  }>;
}

export interface HabitRootAssistantConfig {
  name?: string;
  tone?: string;
}

export type HabitRootRunChat = (request: AiChatRequest) => Promise<AiChatResponse>;

function extractJsonObject(raw: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  const candidate = fenced?.[1]?.trim() ?? raw.trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

function statusLabelForRoot(root: Pick<HabitRoot, "kind" | "status">): string {
  if (root.status === "working") return "Me funcionó";
  if (root.status === "crossed") return "Antes me frenó";
  return root.kind === "experiment" ? "En prueba" : "Me frena";
}

export function buildHabitRootContextPayload(params: {
  habitName: string;
  fullLeafLabel?: string;
  minimalLeafLabel?: string;
  contextNote?: string;
  currentFriction: string;
  previousRoots?: readonly HabitRoot[];
  currentRootId?: string;
}): { payload: HabitRootContextPayload; previewText: string } {
  const previousRoots = (params.previousRoots ?? [])
    .filter((root) => root.id !== params.currentRootId)
    .slice(-5)
    .map((root) => ({
      kind: root.kind,
      status: root.status,
      statusLabel: statusLabelForRoot(root),
      text: root.text.trim().slice(0, 180),
    }));

  const payload: HabitRootContextPayload = {
    habitName: params.habitName.trim(),
    ...(params.fullLeafLabel?.trim() ? { fullLeafLabel: params.fullLeafLabel.trim() } : {}),
    ...(params.minimalLeafLabel?.trim() ? { minimalLeafLabel: params.minimalLeafLabel.trim() } : {}),
    ...(params.contextNote?.trim() ? { contextNote: params.contextNote.trim() } : {}),
    currentFriction: params.currentFriction.trim(),
    previousRoots,
  };

  const lines = [
    `Hábito: ${payload.habitName}`,
    payload.fullLeafLabel ? `Hoja completa: ${payload.fullLeafLabel}` : "",
    payload.minimalLeafLabel ? `Hoja mínima: ${payload.minimalLeafLabel}` : "",
    payload.contextNote ? `Contexto de este árbol: ${payload.contextNote}` : "",
    `Bloqueo actual: ${payload.currentFriction}`,
    payload.previousRoots.length > 0
      ? `Raíces previas:\n${payload.previousRoots.map((r) => `- [${r.statusLabel}] ${r.text}`).join("\n")}`
      : "",
  ].filter(Boolean);

  return { payload, previewText: lines.join("\n") };
}

function buildToneInstruction(config?: HabitRootAssistantConfig): string {
  const tone = config?.tone?.trim();
  return tone ? `Tono preferido: ${tone}.` : "Tono: compañero pragmático, empático y directo en español natural.";
}

export async function askHabitFrictionQuestion(params: {
  payload: HabitRootContextPayload;
  runChat: HabitRootRunChat;
  avoidQuestions?: readonly string[];
  assistantConfig?: HabitRootAssistantConfig;
  abortSignal?: AbortSignal;
}): Promise<HabitFrictionQuestion> {
  const systemPrompt = [
    buildToneInstruction(params.assistantConfig),
    "Tu única tarea es hacer EXACTAMENTE 1 pregunta corta, humana y precisa para entender el contexto real detrás de este bloqueo antes de proponer nada.",
    "PROHIBIDO dar consejos, soluciones, trucos ni experimentos todavía. Tampoco hagas listas disfrazadas de pregunta.",
    "Pregunta por la restricción concreta que falta por conocer: espacio físico/entorno, con quién comparte espacio, momento del día, energía real o qué hay debajo del bloqueo.",
    "No preguntes datos que ya estén en el contexto o en el bloqueo actual.",
    'Responde SOLO JSON válido: {"question":"...","focusAngle":"environment|energy|time|deeper|practical","quickHints":["...","..."]}',
  ].join("\n");

  const avoidLine = params.avoidQuestions?.length
    ? `\nEvita repetir estas preguntas previas:\n${params.avoidQuestions.map((q) => `- ${q}`).join("\n")}`
    : "";

  const userMessage = [
    buildHabitRootContextPayload({
      habitName: params.payload.habitName,
      fullLeafLabel: params.payload.fullLeafLabel,
      minimalLeafLabel: params.payload.minimalLeafLabel,
      contextNote: params.payload.contextNote,
      currentFriction: params.payload.currentFriction,
    }).previewText,
    params.payload.previousRoots.length > 0
      ? `Raíces previas:\n${params.payload.previousRoots.map((r) => `- [${r.statusLabel}] ${r.text}`).join("\n")}`
      : "",
    avoidLine,
  ]
    .filter(Boolean)
    .join("\n\n");

  const response = await params.runChat({
    systemPrompt,
    messages: [{ role: "user", content: userMessage }],
    signal: params.abortSignal,
  });

  const parsed = extractJsonObject(response.content);
  return habitFrictionQuestionSchema.parse(parsed);
}

export async function proposeHabitRootIdeas(params: {
  payload: HabitRootContextPayload;
  questionAsked: string;
  userAnswer: string;
  runChat: HabitRootRunChat;
  avoidIdeas?: readonly string[];
  assistantConfig?: HabitRootAssistantConfig;
  abortSignal?: AbortSignal;
}): Promise<HabitRootIdeasResponse> {
  const systemPrompt = [
    buildToneInstruction(params.assistantConfig),
    "Con base en el bloqueo y la respuesta real del usuario, propón EXACTAMENTE 2 ideas pequeñas de experimento para probar en el próximo intento.",
    "Reglas obligatorias:",
    "- Respeta al 100% la respuesta del usuario y su contextNote. Prohibido sugerir compras, espacios, equipos o rutinas que contradigan lo que acaba de explicar.",
    "- Una idea puede ser un ajuste práctico de entorno/fricción y la otra un enfoque más suave o de raíz profunda.",
    "- experimentText debe estar en primera persona, concreto y listo para guardarse tal cual (máximo 140 caracteres).",
    "- suggestedContextNote es opcional: inclúyelo SOLO si el usuario reveló una restricción estable de su entorno que valga la pena recordar en este árbol.",
    'Responde SOLO JSON válido: {"ideas":[{"title":"...","experimentText":"...","whyFitsContext":"..."},{"title":"...","experimentText":"...","whyFitsContext":"..."}],"suggestedContextNote":"..."}',
  ].join("\n");

  const avoidLine = params.avoidIdeas?.length
    ? `Propón 2 ideas claramente distintas y evita repetir o parafrasear estas ya mostradas:\n${params.avoidIdeas.map((idea) => `- ${idea}`).join("\n")}`
    : "";

  const userMessage = [
    `Hábito: ${params.payload.habitName}`,
    params.payload.contextNote ? `Contexto estable: ${params.payload.contextNote}` : "",
    `Bloqueo actual: ${params.payload.currentFriction}`,
    params.payload.previousRoots.length > 0
      ? `Raíces previas:\n${params.payload.previousRoots.map((r) => `- [${r.statusLabel}] ${r.text}`).join("\n")}`
      : "",
    `Pregunta hecha: ${params.questionAsked}`,
    `Respuesta del usuario: ${params.userAnswer.trim()}`,
    avoidLine,
  ]
    .filter(Boolean)
    .join("\n\n");

  const response = await params.runChat({
    systemPrompt,
    messages: [{ role: "user", content: userMessage }],
    signal: params.abortSignal,
  });

  const parsed = extractJsonObject(response.content);
  return habitRootIdeasResponseSchema.parse(parsed);
}
