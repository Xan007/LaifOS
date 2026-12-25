import { shoppingPreferencesSchema } from "./shopping.ts";
import { PetBehaviorConfig } from '@laifos/entities';
import { z } from "zod";
import { idSchema, isoTimestampSchema } from "./common.ts";

export const phraseSchema = z.object({
  id: idSchema,
  text: z.string().min(1).max(320),
  active: z.boolean(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});

export const boundaryCategorySchema = z.enum(["self", "others"]);

export const boundarySchema = z.object({
  id: idSchema,
  category: boundaryCategorySchema,
  text: z.string().min(1).max(320),
  active: z.boolean(),
  order: z.number().int().min(0),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});

export const themeModeSchema = z.enum(["dark", "light"]);

export const oklchColorCoordSchema = z.object({
  hue: z.number().min(0).max(360),
  chroma: z.number().min(0).max(1),
});

export const appearanceSettingsSchema = z.object({
  mode: z.enum(["light", "dark", "system"]).default("dark"),
  primary: oklchColorCoordSchema.optional(),
  accentColor: oklchColorCoordSchema.optional(),
  typography: z.enum(["clean", "editorial", "soft", "precise"]).default("clean"),
  readingScale: z.enum(["compact", "normal", "large"]).default("normal"),
  // Legacy optional fields accepted silently for seamless migration
  style: z.string().max(40).optional(),
  accent: z.string().max(40).optional(),
  background: z.string().max(40).optional(),
  backgroundMotion: z.boolean().optional(),
});

export const paletteSettingsSchema = z.object({
  preset: z.string().min(1).max(60),
  primaryHue: z.number().min(0).max(360),
  auraHue: z.number().min(0).max(360),
  intensity: z.number().min(0).max(100),
});

/**
 * Lightweight companion configuration ready to grow into the Entities Studio
 * in a later phase without requiring storage migrations.
 */
export const companionSettingsSchema = z.object({
  mode: z.enum(["simple", "entity"]),
  name: z.string().min(1).max(60),
  activeEntityId: idSchema.optional(),
  customMessages: z.array(z.string().max(240)),
});

/** Supported AI providers (matches V1 + custom OpenAI-compatible endpoints). */
export const AI_PROVIDER_IDS = [
  "groq",
  "gemini",
  "openai",
  "anthropic",
  "openrouter",
  "ollama",
  "openai-compatible",
] as const;

export const aiProviderIdSchema = z.enum(AI_PROVIDER_IDS);

export const aiProviderConfigSchema = z.object({
  enabled: z.boolean(),
  apiKey: z.string().max(512).optional(),
  baseUrl: z.string().max(512).optional(),
});

export const aiProvidersSettingsSchema = z.object({
  groq: aiProviderConfigSchema.optional(),
  gemini: aiProviderConfigSchema.optional(),
  openai: aiProviderConfigSchema.optional(),
  anthropic: aiProviderConfigSchema.optional(),
  openrouter: aiProviderConfigSchema.optional(),
  ollama: aiProviderConfigSchema.optional(),
  "openai-compatible": aiProviderConfigSchema.optional(),
});

export const aiFallbackEntrySchema = z.object({
  id: idSchema,
  provider: aiProviderIdSchema,
  model: z.string().min(1).max(160),
  enabled: z.boolean(),
});

/** Media keys + legacy `claude` kept optional for backward compatibility. */
export const apiKeysSettingsSchema = z.object({
  claude: z.string().max(512).optional(),
  klipy: z.string().max(512).optional(),
  unsplash: z.string().max(512).optional(),
});

export const userSettingsSchema = z.object({
  shopping: shoppingPreferencesSchema.optional(),
  id: z.literal("settings"),
  theme: themeModeSchema,
  palette: paletteSettingsSchema,
  appearance: appearanceSettingsSchema.optional(),
  autoLockMinutes: z.number().int().min(1).max(24 * 60),
  assistant:z.object({agentPolicy:z.enum(['auto_safe','full_auto','confirm_writes']).default('auto_safe'),jsonProtocol:z.boolean().optional()}).optional(),
  assistantName: z.string().min(1).max(60),
  assistantTone: z.string().min(1).max(80),
  petBehavior: PetBehaviorConfig.optional(),
  companion: companionSettingsSchema,
  aiProviders: aiProvidersSettingsSchema.default({}),
  aiFallbackChain: z.array(aiFallbackEntrySchema).default([]),
  apiKeys: apiKeysSettingsSchema,
  customTriggerTags: z.array(z.string().min(1).max(60)).max(40).optional(),
  updatedAt: isoTimestampSchema,
});

export const DEFAULT_USER_SETTINGS: UserSettings = {
  id: "settings",
  theme: "dark",
  palette: {
    preset: "calma",
    primaryHue: 255,
    auraHue: 295,
    intensity: 35,
  },
  autoLockMinutes: 15,
  assistantName: "LaifOS",
  assistantTone: "calmo y directo",
  companion: {
    mode: "simple",
    name: "Personita",
    customMessages: [],
  },
  aiProviders: {},
  aiFallbackChain: [],
  apiKeys: {},
  updatedAt: new Date(0).toISOString(),
};

/**
 * Merges legacy `apiKeys.claude` into `aiProviders.anthropic` so existing
 * vaults continue working without requiring manual re-entry.
 */
export function resolveAiProviders(
  settings: Pick<UserSettings, "aiProviders" | "apiKeys">,
): Partial<Record<AiProviderId, AiProviderConfig>> {
  const merged: Partial<Record<AiProviderId, AiProviderConfig>> = {
    ...settings.aiProviders,
  };
  const legacyClaude = settings.apiKeys.claude?.trim();
  if (legacyClaude && !merged.anthropic?.apiKey?.trim()) {
    merged.anthropic = {
      enabled: merged.anthropic?.enabled ?? true,
      apiKey: legacyClaude,
      ...(merged.anthropic?.baseUrl ? { baseUrl: merged.anthropic.baseUrl } : {}),
    };
  }
  return merged;
}

export type Phrase = z.infer<typeof phraseSchema>;
export type BoundaryCategory = z.infer<typeof boundaryCategorySchema>;
export type Boundary = z.infer<typeof boundarySchema>;
export type ThemeMode = z.infer<typeof themeModeSchema>;
export type PaletteSettings = z.infer<typeof paletteSettingsSchema>;
export type AppearanceSettings = z.infer<typeof appearanceSettingsSchema>;
export type CompanionSettings = z.infer<typeof companionSettingsSchema>;
export type AiProviderId = z.infer<typeof aiProviderIdSchema>;
export type AiProviderConfig = z.infer<typeof aiProviderConfigSchema>;
export type AiProvidersSettings = z.infer<typeof aiProvidersSettingsSchema>;
export type AiFallbackEntry = z.infer<typeof aiFallbackEntrySchema>;
export type ApiKeysSettings = z.infer<typeof apiKeysSettingsSchema>;
export type UserSettings = z.infer<typeof userSettingsSchema>;
