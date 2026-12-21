import type { AiFallbackEntry, AiProviderConfig, AiProviderId } from "../schemas/anchor.ts";
import { getProviderAdapter, resolveProviderBaseUrl } from "./providers/index.ts";
import {
  AI_PROVIDER_META_MAP,
  AiProviderError,
  AiRouterError,
  type AiAttempt,
  type AiChatRequest,
  type AiChatResponse,
} from "./types.ts";

export interface RunWithFallbackOptions {
  readonly chain: readonly AiFallbackEntry[];
  readonly providers: Partial<Record<AiProviderId, AiProviderConfig>>;
  /** Per-attempt timeout in milliseconds. Defaults to 30,000 ms. */
  readonly timeoutMs?: number;
  /** Optional injected fetch implementation (useful for unit tests). */
  readonly fetchFn?: typeof fetch;
}

const DEFAULT_TIMEOUT_MS = 30_000;

function createAbortError(): Error {
  if (typeof DOMException !== "undefined") {
    return new DOMException("The operation was aborted.", "AbortError");
  }
  const error = new Error("The operation was aborted.");
  error.name = "AbortError";
  return error;
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof Error && error.name === "AbortError") ||
    (typeof DOMException !== "undefined" && error instanceof DOMException && error.name === "AbortError")
  );
}

/**
 * Executes an AI chat request across an ordered fallback chain.
 *
 * - Skips disabled entries, duplicates (`provider:model`), and providers lacking a required key.
 * - Falls back automatically on recoverable failures (`408`, `429`, `5xx`, timeout, network, empty).
 * - Never falls back if the caller cancels via `request.signal`.
 * - Never includes API keys in thrown errors or attempt summaries.
 */
export async function runWithFallback(
  request: AiChatRequest,
  options: RunWithFallbackOptions,
): Promise<AiChatResponse> {
  if (request.signal?.aborted) {
    throw createAbortError();
  }

  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const seen = new Set<string>();
  const attempts: AiAttempt[] = [];
  let executedCount = 0;

  for (const entry of options.chain) {
    if (!entry.enabled) continue;
    const model = entry.model.trim();
    if (!model) continue;

    const dedupeKey = `${entry.provider}:${model}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const meta = AI_PROVIDER_META_MAP[entry.provider];
    const config = options.providers[entry.provider];
    if (config && !config.enabled) continue;

    const apiKey = config?.apiKey?.trim();
    if (meta.requiresApiKey && !apiKey) continue;

    let baseUrl:string;
    try{baseUrl=resolveProviderBaseUrl(entry.provider,config?.baseUrl)}
    catch{attempts.push({provider:entry.provider,model,ok:false,reason:'invalid_request',message:'Dirección no válida.'});continue}
    const adapter = getProviderAdapter(entry.provider);

    const controller = new AbortController();
    let timedOut = false;

    const onCallerAbort = () => controller.abort();
    request.signal?.addEventListener("abort", onCallerAbort, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    executedCount += 1;

    try {
      const result = await adapter({
        provider: entry.provider,
        model,
        apiKey,
        baseUrl,
        request: {...request,jsonProtocol:request.jsonProtocol && ["ollama","openai-compatible"].includes(entry.provider)},
        signal: controller.signal,
        fetchFn,
      });

      controller.signal.throwIfAborted();
      attempts.push({ provider: entry.provider, model, ok: true });
      return {
        ...result,
        provider: entry.provider,
        model,
        attempts,
        fallbackUsed: executedCount > 1,
      };
    } catch (error) {
      if (request.signal?.aborted || (isAbortError(error) && !timedOut)) {
        throw createAbortError();
      }

      if (timedOut) {
        attempts.push({
          provider: entry.provider,
          model,
          ok: false,
          reason: "timeout",
          message: `${entry.provider} timed out after ${timeoutMs}ms.`,
        });
        continue;
      }

      if (error instanceof AiProviderError) {
        attempts.push({
          provider: entry.provider,
          model,
          ok: false,
          status: error.status,
          reason: error.reason,
          message: error.message,
        });
        if (!error.recoverable) break;
        continue;
      }

      attempts.push({
        provider: entry.provider,
        model,
        ok: false,
        reason: "network",
        message: `${entry.provider} failed unexpectedly.`,
      });
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener("abort", onCallerAbort);
    }
  }

  if (executedCount === 0) {
    throw new AiRouterError(
      "NO_MODELS_CONFIGURED",
      "No enabled AI models with valid credentials are configured.",
      attempts,
    );
  }

  const summary = attempts
    .map((a) => `${a.provider}/${a.model}: ${a.reason ?? "error"}${a.status ? ` (${a.status})` : ""}`)
    .join("; ");
  throw new AiRouterError(
    "ALL_MODELS_FAILED",
    `All configured AI models failed (${summary}).`,
    attempts,
  );
}
