import type { AiProviderId } from "../../schemas/anchor.ts";
import { AI_PROVIDER_META_MAP, type AdapterCallParams } from "../types.ts";
import { callAnthropic } from "./anthropic.ts";
import { callGemini } from "./gemini.ts";
import { callOpenAiCompatible } from "./openai-compatible.ts";

export type ProviderAdapter = (params: AdapterCallParams) => ReturnType<typeof callAnthropic>;

export function getProviderAdapter(provider: AiProviderId): ProviderAdapter {
  switch (provider) {
    case "anthropic":
      return callAnthropic;
    case "gemini":
      return callGemini;
    case "groq":
    case "openai":
    case "openrouter":
    case "ollama":
    case "openai-compatible":
      return callOpenAiCompatible;
  }
}

export function resolveProviderBaseUrl(provider: AiProviderId, customBaseUrl?: string): string {
  const trimmed = customBaseUrl?.trim();
  if (trimmed && AI_PROVIDER_META_MAP[provider].supportsCustomBaseUrl) {
    const url = new URL(trimmed);
    if (url.username || url.password || url.search || url.hash ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost","127.0.0.1","[::1]"].includes(url.hostname)))) {
      throw new Error("Dirección del proveedor no válida.");
    }
    return trimmed;
  }
  return AI_PROVIDER_META_MAP[provider].defaultBaseUrl;
}
