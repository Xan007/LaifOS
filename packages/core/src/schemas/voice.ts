import { z } from "zod";

export const TTS_PROVIDERS = ["fish", "gemini", "device"] as const;
export const ttsProviderSchema = z.enum(TTS_PROVIDERS);
export type TtsProvider = z.infer<typeof ttsProviderSchema>;

export const FISH_MODELS = ["s3-pro-free", "s3-pro"] as const;
export const fishModelSchema = z.enum(FISH_MODELS);
export type FishModel = z.infer<typeof fishModelSchema>;

export const GEMINI_TTS_VOICES = [
  "Kore",
  "Puck",
  "Charon",
  "Fenrir",
  "Aoede",
  "Leda",
  "Orus",
  "Zephyr",
  "Achird",
  "Sulafat",
] as const;
export const geminiTtsVoiceSchema = z.enum(GEMINI_TTS_VOICES);
export type GeminiTtsVoice = z.infer<typeof geminiTtsVoiceSchema>;

export const savedFishVoiceSchema = z.object({
  id: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(120),
});
export type SavedFishVoice = z.infer<typeof savedFishVoiceSchema>;

/**
 * Encrypted voice synthesis preferences (BYOK).
 * Note: Gemini TTS reuses `aiProviders.gemini.apiKey` instead of duplicating it.
 */
export const voiceSettingsSchema = z.object({
  provider: ttsProviderSchema.default("device"),
  providerOrder: z.array(ttsProviderSchema).max(3).optional(),
  fishApiKey: z.string().max(512).optional(),
  fishApiKeys: z.array(z.string().max(512)).max(10).optional(),
  fishModel: fishModelSchema.default("s3-pro-free"),
  fishVoiceId: z.string().max(120).optional(),
  fishVoiceName: z.string().max(120).optional(),
  savedFishVoices: z.array(savedFishVoiceSchema).max(20).optional(),
  cueOverrides: z.record(z.string().max(40), z.string().max(120)).optional(),
  deviceVoiceUri: z.string().max(512).optional(),
  geminiVoice: z.string().max(60).default("Kore"),
  geminiFallback: z.boolean().default(true),
  speed: z.number().min(0.85).max(1.25).default(1),
  providerVolumes: z.object({
    fish: z.number().min(0.2).max(1.5).optional(),
    gemini: z.number().min(0.2).max(1.5).optional(),
    device: z.number().min(0.2).max(2).optional(),
  }).optional(),
  coachPrompt: z.preprocess(
    (v) => (typeof v === "string" ? v : undefined),
    z.string().max(600).optional(),
  ),
  deliveryStyle: z.string().max(180).optional(),
  cheerLines: z.array(z.string().trim().min(1).max(90)).max(12).optional(),
  // Retain retired encrypted fields on round trips without exposing them to playback.
  secondCoach: z.unknown().optional(),
  supportVoice: z.unknown().optional(),
  cueKey: z.unknown().optional(),
  cues: z.unknown().optional(),
  workerUrl: z.string().max(512).optional(),
});

export type VoiceSettings = z.infer<typeof voiceSettingsSchema>;

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  provider: "device",
  fishModel: "s3-pro-free",
  geminiVoice: "Kore",
  geminiFallback: true,
  speed: 1,
};

export const DEFAULT_COACH_PROMPT =
  "Háblame como una persona real entrenando conmigo en español natural. Cercano, firme y honesto. Cero clichés motivacionales, cero autoayuda barata ni gritos falsos.";

export const DELIVERY_STYLE_PRESETS = [
  { id: "natural", label: "Natural", value: "Natural, cercano y claro en español, como alguien entrenando a tu lado." },
  { id: "calm", label: "Calmado", value: "Calmado, pausado y cálido, voz baja y serena sin apuro." },
  { id: "firm", label: "Firme", value: "Firme, directo y enfocado, con convicción pero sin gritar." },
  { id: "energetic", label: "Enérgico", value: "Enérgico, vivo y con impulso real, tono animado y presente." },
] as const;

export const DEFAULT_CHEER_LINES: readonly string[] = [
  "Buen ritmo, sigue ahí.",
  "Respira y sostén firme.",
  "Controla bien el movimiento.",
  "Ya pasaste lo más pesado.",
  "Sin apuro, mantén la forma.",
  "Vas bien, no sueltes todavía.",
  "Suelta el aire despacio.",
  "Mantén el ritmo que llevas.",
  "Revisa la postura.",
  "Sigue a tu paso.",
  "Queda el último tramo.",
  "Respira con calma.",
];

export function resolveDeliveryStyle(voice?: Pick<VoiceSettings, "deliveryStyle">): string {
  return voice?.deliveryStyle?.trim() || "";
}

export function resolveCheerLines(voice?: Pick<VoiceSettings, "cheerLines">): readonly string[] {
  const custom = voice?.cheerLines?.map((l) => l.trim()).filter(Boolean) ?? [];
  return custom.length > 0 ? custom : DEFAULT_CHEER_LINES;
}

export function resolveSpokenCueText(
  canonicalCue: string,
  overrides?: Readonly<Record<string, string>>,
): string {
  const custom = overrides?.[canonicalCue]?.trim();
  return custom || canonicalCue;
}

export function upsertSavedFishVoice(
  list: readonly SavedFishVoice[] | undefined,
  voice: SavedFishVoice,
): SavedFishVoice[] {
  const id = voice.id.trim();
  const name = voice.name.trim() || id;
  if (!id) return [...(list ?? [])];
  const filtered = (list ?? []).filter((item) => item.id !== id);
  return [{ id, name }, ...filtered].slice(0, 20);
}

export function resolveFishApiKeys(
  voice?: Pick<VoiceSettings, "fishApiKey" | "fishApiKeys">,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [voice?.fishApiKey, ...(voice?.fishApiKeys ?? [])]) {
    const clean = raw?.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 10) break;
  }
  return out;
}

/**
 * Resolves the exact ordered TTS fallback chain, keeping backwards compatibility
 * with vaults saved before `providerOrder` existed.
 */
export function resolveVoiceProviderOrder(
  voice?: Pick<VoiceSettings, "provider" | "providerOrder" | "geminiFallback">,
): TtsProvider[] {
  const seen = new Set<TtsProvider>();
  const out: TtsProvider[] = [];
  const push = (p: TtsProvider) => {
    if (!seen.has(p)) {
      seen.add(p);
      out.push(p);
    }
  };
  if (voice?.providerOrder?.length) {
    for (const p of voice.providerOrder) push(p);
  } else {
    const primary = voice?.provider ?? "device";
    push(primary);
    if (primary === "fish" && voice?.geminiFallback !== false) {
      push("gemini");
      push("device");
    } else if (primary === "fish") {
      push("device");
      push("gemini");
    } else if (primary === "gemini") {
      push("device");
      push("fish");
    } else {
      push("fish");
      push("gemini");
    }
  }
  for (const p of TTS_PROVIDERS) push(p);
  return out;
}
