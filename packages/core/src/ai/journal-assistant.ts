import { formatRelevantThoughtsForAi, parseJournalAnalysisResponse, type JournalRelevantThought, type JournalSuggestedEmotion } from "./journal-response.ts";
import { cleanStringList, stripThinkBlocks, extractJsonObject, tryParseJsonRecord, looksLikeJsonFragment } from "./journal-json.ts";
export * from "./journal-response.ts";
import { z } from "zod";
import type { EmotionAnalyticsReport } from "../journal/emotion-analytics.ts";
import { serializeEmotionReportForAi } from "../journal/emotion-analytics.ts";
import type { SerializedJournalEntry } from "../journal/tiptap-serialize.ts";
import type { AiFallbackEntry, AiProviderConfig, AiProviderId } from "../schemas/anchor.ts";
import { runWithFallback } from "./fallback-router.ts";
import type { AiChatRequest, AiChatResponse } from "./types.ts";

export type JournalAiMode = "opinion" | "organize" | "both";

export interface JournalAssistantConfig {
  readonly name?: string;
  readonly tone?: string;
}

export interface JournalAnalysisResult {
  readonly mode: JournalAiMode;
  readonly reflection: string;
  readonly questions: readonly string[];
  readonly titles: readonly string[];
  readonly emotions: readonly string[];
  readonly emotionSuggestions: readonly JournalSuggestedEmotion[];
  readonly memorySummary: string;
  readonly fallbackUsed: boolean;
  readonly provider: AiProviderId;
  readonly model: string;
  /** True when the model replied with prose or partial JSON and we recovered gracefully. */
  readonly degraded: boolean;
}

export interface AnalyzeJournalEntryParams {
  readonly entryPayload: SerializedJournalEntry;
  readonly mode: JournalAiMode;
  readonly assistantConfig?: JournalAssistantConfig;
  readonly existingEmotions?: readonly string[];
  readonly relevantThoughts?: readonly JournalRelevantThought[];
  readonly abortSignal?: AbortSignal;
  /** Optional runner (e.g. `useVaultAi().runChat`). Falls back to `runWithFallback`. */
  readonly runChat?: (request: AiChatRequest) => Promise<AiChatResponse>;
  readonly chain?: readonly AiFallbackEntry[];
  readonly providers?: Partial<Record<AiProviderId, AiProviderConfig>>;
  readonly timeoutMs?: number;
  readonly fetchFn?: typeof fetch;
}

/**
 * Checks whether an entry body is brief or signals low energy/blockage so the prompt
 * stays calm and concise instead of producing oversized coaching paragraphs.
 */
export function isShortOrBlockedEntry(body: string): boolean {
  const trimmed = body.trim();
  if (!trimmed) return true;
  const words = trimmed.split(/\s+/).filter(Boolean);
  return words.length <= 28;
}

/**
 * Builds the LaifOS-calibrated system prompt for analyzing a single journal entry.
 * Only asks for the fields relevant to the selected `mode`.
 */
export function buildJournalAssistantSystemPrompt(params: {
  readonly mode: JournalAiMode;
  readonly assistantConfig?: JournalAssistantConfig;
  readonly existingEmotions?: readonly string[];
  readonly isBrief?: boolean;
}): string {
  const name = params.assistantConfig?.name?.trim() || "LaifOS";
  const tone = params.assistantConfig?.tone?.trim() || "calmo, cercano y directo";
  const wantsOpinion = params.mode === "opinion" || params.mode === "both";
  const wantsOrganize = params.mode === "organize" || params.mode === "both";
  const vaultEmotions = (params.existingEmotions ?? [])
    .map((label) => label.trim())
    .filter(Boolean)
    .slice(0, 40);

  const schemaFields: string[] = [];
  const rules: string[] = [];

  if (wantsOpinion) {
    schemaFields.push('"reflection": string', '"questions": [string]');
    rules.push(
      params.isBrief
        ? "- reflection: 1 a 2 frases muy breves, humanas y tranquilas que acompañen sin presionar ni llenar el silencio."
        : "- reflection: lectura humana, cercana y empática (2 a 4 frases, clara y natural, sin sermones).",
      "- questions: 0 a 2 preguntas suaves y concretas SOLO si aportan valor real. Si la entrada es muy corta o de bloqueo/cansancio, devuelve [] o a lo sumo 1 pregunta mínima sin presión. Prohibido hacer preguntas cliché de coaching (ej. \"¿Qué pequeño detalle te llamó la atención hoy?\").",
    );
  }

  if (wantsOrganize) {
    schemaFields.push(
      '"titles": [string]',
      '"emotions": [{"label": string, "clue": string, "checkQuestion": string}]',
    );
    rules.push(
      "- titles: 2 o 3 títulos sobrios y breves (3 a 6 palabras, sin numeración ni comillas).",
      vaultEmotions.length > 0
        ? `- emotions: 1 a 4 hipótesis suaves (nunca diagnósticos). Prioriza PRIMERO las existentes: ${vaultEmotions.join(", ")}. Cada objeto lleva: label (1 palabra capitalizada) y checkQuestion (pregunta de contraste ULTRA breve, MÁXIMO 8 palabras, ej. "¿Pides descanso o nada te llama?").`
        : '- emotions: 1 a 4 hipótesis suaves (nunca diagnósticos). Cada objeto lleva: label (1 palabra capitalizada) y checkQuestion (pregunta de contraste ULTRA breve, MÁXIMO 8 palabras).',
    );
  }

  schemaFields.push('"memorySummary": string');
  rules.push(
    '- memorySummary: 1 o 2 líneas cortas (máx 220 caracteres) en primera o segunda persona natural para recordar esta entrada luego en el chat (ej. "Hoy te costó ponerle palabras a cómo estás y preferiste dejarlo en pausa."). JAMÁS uses tercera persona robótica ("El usuario expresa...", "La persona indica...").',
  );

  return [
    `Eres ${name}, un lector atento y sereno dentro del diario personal LaifOS.`,
    `Habla en español natural con un tono ${tone}.`,
    "Reglas de trato:",
    "- Proporcionalidad real: si la entrada es muy corta, cansada o de bloqueo (por ejemplo 'No sé' / 'Tampoco lo sé'), responde con brevedad, calma y aceptación. Cero sermones, cero autoayuda barata, cero clichés motivacionales.",
    "- Nunca diagnostiques, nunca regañes, nunca inventes hechos que no aparecen en la entrada.",
    "- Nunca reveles claves, tokens ni metadatos técnicos.",
    `Responde ÚNICAMENTE con un objeto JSON válido (sin markdown, sin bloques \`\`\`, sin texto fuera del JSON) con las claves: {${schemaFields.join(", ")}}.`,
    ...rules,
  ].join("\n");
}

/**
 * Analyzes a single serialized journal entry via the configured fallback router
 * (or an injected `runChat` runner). Respects `abortSignal` immediately and never
 * includes credentials or unrelated entries in the outbound payload.
 */
export async function analyzeJournalEntry(
  params: AnalyzeJournalEntryParams,
): Promise<JournalAnalysisResult> {
  if (params.abortSignal?.aborted) {
    throw typeof DOMException !== "undefined"
      ? new DOMException("The operation was aborted.", "AbortError")
      : Object.assign(new Error("The operation was aborted."), { name: "AbortError" });
  }

  const systemPrompt = buildJournalAssistantSystemPrompt({
    mode: params.mode,
    assistantConfig: params.assistantConfig,
    existingEmotions: params.entryPayload.emotions,
    isBrief: isShortOrBlockedEntry(params.entryPayload.body),
  });

  const thoughtsBlock = formatRelevantThoughtsForAi(params.relevantThoughts);
  const userContent = thoughtsBlock
    ? `${params.entryPayload.formattedText}\n\n${thoughtsBlock}`
    : params.entryPayload.formattedText;

  const request: AiChatRequest = {
    systemPrompt,
    messages: [{ role: "user", content: userContent }],
    temperature: params.mode === "organize" ? 0.35 : 0.65,
    signal: params.abortSignal,
  };

  let response: AiChatResponse;
  if (params.runChat) {
    response = await params.runChat(request);
  } else {
    if (!params.chain || !params.providers) {
      throw new Error("Missing fallback router configuration.");
    }
    response = await runWithFallback(request, {
      chain: params.chain,
      providers: params.providers,
      timeoutMs: params.timeoutMs,
      fetchFn: params.fetchFn,
    });
  }

  params.abortSignal?.throwIfAborted();
  const parsed = parseJournalAnalysisResponse(
    response.content,
    params.mode,
    params.existingEmotions ?? [],
  );

  return {
    mode: params.mode,
    ...parsed,
    fallbackUsed: response.fallbackUsed,
    provider: response.provider,
    model: response.model,
  };
}

export const emotionPatternsAiSchema = z.object({
  observations: z.array(z.string().trim().min(1).max(260)).max(3).default([]),
  experiment: z.string().trim().max(260).default(""),
});

export interface EmotionPatternsAiResult {
  readonly observations: readonly string[];
  readonly experiment: string;
  readonly fallbackUsed: boolean;
  readonly degraded: boolean;
}

export interface AnalyzeEmotionPatternsParams {
  readonly report: EmotionAnalyticsReport;
  readonly rangeLabel: string;
  readonly assistantConfig?: JournalAssistantConfig;
  readonly abortSignal?: AbortSignal;
  readonly runChat?: (request: AiChatRequest) => Promise<AiChatResponse>;
  readonly chain?: readonly AiFallbackEntry[];
  readonly providers?: Partial<Record<AiProviderId, AiProviderConfig>>;
  readonly timeoutMs?: number;
  readonly fetchFn?: typeof fetch;
}

/**
 * Analyzes an aggregated `EmotionAnalyticsReport` under explicit user consent.
 * Sends ONLY structured triggers, emotions, signals, and short summaries — never
 * full journal entry bodies or credentials.
 */
export async function analyzeEmotionPatternsWithAi(
  params: AnalyzeEmotionPatternsParams,
): Promise<EmotionPatternsAiResult> {
  if (params.abortSignal?.aborted) {
    throw typeof DOMException !== "undefined"
      ? new DOMException("The operation was aborted.", "AbortError")
      : Object.assign(new Error("The operation was aborted."), { name: "AbortError" });
  }

  const name = params.assistantConfig?.name?.trim() || "LaifOS";
  const tone = params.assistantConfig?.tone?.trim() || "calmo, cercano y directo";
  const payload = serializeEmotionReportForAi(params.report, params.rangeLabel);

  const request: AiChatRequest = {
    systemPrompt: [
      `Eres ${name}, acompañante sereno en el diario personal LaifOS.`,
      `Habla en español natural con tono ${tone}. Cero diagnósticos, cero porcentajes clínicos, cero sermones ni clichés.`,
      'Responde SOLO con JSON válido (sin markdown ni texto extra): {"observations": [string, string, string], "experiment": string}.',
      "Cuenta días distintos. Una coincidencia no demuestra una causa. No atribuyas daños ni eficacia, ni recomiendes decisiones importantes. Con pocos datos di qué falta, sin inventar patrones.",
      "- observations: máximo 3 observaciones breves y concretas (1–2 líneas cada una) sobre qué detonantes parecen repetirse, qué señales avisan o qué ayudó.",
      "- experiment: 1 experimento suave y realista para probar esta semana.",
    ].join("\n"),
    messages: [{ role: "user", content: payload }],
    temperature: 0.45,
    signal: params.abortSignal,
  };

  let response: AiChatResponse;
  if (params.runChat) {
    response = await params.runChat(request);
  } else {
    if (!params.chain || !params.providers) {
      throw new Error("Missing fallback router configuration.");
    }
    response = await runWithFallback(request, {
      chain: params.chain,
      providers: params.providers,
      timeoutMs: params.timeoutMs,
      fetchFn: params.fetchFn,
    });
  }

  params.abortSignal?.throwIfAborted();
  const cleaned = stripThinkBlocks(response.content);
  const candidate = extractJsonObject(cleaned);
  if (candidate) {
    const record = tryParseJsonRecord(candidate);
    if (record) {
      const parsed = emotionPatternsAiSchema.safeParse({
        observations: cleanStringList(record.observations, 3, 260),
        experiment: typeof record.experiment === "string" ? record.experiment.trim().slice(0, 260) : "",
      });
      if (parsed.success) {
        return { ...parsed.data, fallbackUsed: response.fallbackUsed, degraded: false };
      }
    }
  }

  if (cleaned && !looksLikeJsonFragment(cleaned)) {
    return {
      observations: [cleaned.slice(0, 260)],
      experiment: "",
      fallbackUsed: response.fallbackUsed,
      degraded: true,
    };
  }

  return {
    observations: [],
    experiment: "",
    fallbackUsed: response.fallbackUsed,
    degraded: true,
  };
}
