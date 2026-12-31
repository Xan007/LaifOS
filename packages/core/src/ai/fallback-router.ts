import {
  isCustomAiProviderId,
  resolveProviderApiKeys,
  type AiFallbackEntry,
  type AiProviderConfig,
  type AiProviderId,
} from "../schemas/anchor.ts";
import { aiKeyCooldownMs, markAiKeyFailure, markAiKeySuccess, orderAiKeys } from "./key-rotation.ts";
import { getProviderAdapter, resolveProviderBaseUrl } from "./providers/index.ts";
import {
  getAiProviderMeta,
  AiProviderError,
  AiRouterError,
  type AiActiveAttempt,
  type AiAttempt,
  type AiChatRequest,
  type AiChatResponse,
} from "./types.ts";

export interface RunWithFallbackOptions {
  readonly chain: readonly AiFallbackEntry[];
  readonly providers: Partial<Record<AiProviderId, AiProviderConfig>>;
  /** Per-attempt timeout in milliseconds. Defaults to 45,000 ms. */
  readonly timeoutMs?: number;
  /** Optional injected fetch implementation (useful for unit tests). */
  readonly fetchFn?: typeof fetch;
  readonly acceptsContent?: (content: string) => boolean;
  readonly fetchForProvider?: (id: AiProviderId) => typeof fetch;
  /** Fires whenever a model attempt starts, exposing live skip/extend controls. */
  readonly onAttemptStart?: (attempt: AiActiveAttempt) => void;
}

const DEFAULT_TIMEOUT_MS = 45_000;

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

  const runnable: Array<{
    entry: AiFallbackEntry;
    model: string;
    label: string;
    baseUrl: string;
    keyCandidates: Array<string | undefined>;
  }> = [];

  for (const entry of options.chain) {
    if (!entry.enabled) continue;
    const model = entry.model.trim();
    if (!model) continue;

    const dedupeKey = `${entry.provider}:${model}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const config = options.providers[entry.provider];
    const meta = getAiProviderMeta(entry.provider, config);
    if (config && !config.enabled) continue;

    const keys = resolveProviderApiKeys(config?.apiKey, config?.apiKeys);
    if (meta.requiresApiKey && keys.length === 0) continue;

    let baseUrl: string;
    try {
      baseUrl = resolveProviderBaseUrl(entry.provider, config?.baseUrl);
    } catch {
      attempts.push({ provider: entry.provider, model, ok: false, reason: "invalid_request", message: "Dirección no válida." });
      continue;
    }
    runnable.push({
      entry,
      model,
      label: meta.label,
      baseUrl,
      keyCandidates: meta.requiresApiKey ? orderAiKeys(entry.provider, keys) : [undefined],
    });
  }

  chainLoop: for (let idx = 0; idx < runnable.length; idx += 1) {
    const { entry, model, label, baseUrl, keyCandidates } = runnable[idx];
    const adapter = getProviderAdapter(entry.provider);
    const hasNext = idx + 1 < runnable.length;

    for (let keyIdx = 0; keyIdx < keyCandidates.length; keyIdx += 1) {
      const apiKey = keyCandidates[keyIdx];
      const hasMoreKeys = keyIdx + 1 < keyCandidates.length;
      const controller = new AbortController();
      let timedOut = false;
      let skipped = false;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const scheduleTimeout = (ms: number) => {
        if (timer !== undefined) clearTimeout(timer);
        timer = setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, ms);
      };

      const onCallerAbort = () => controller.abort();
      request.signal?.addEventListener("abort", onCallerAbort, { once: true });
      scheduleTimeout(timeoutMs);

      options.onAttemptStart?.({
        provider: entry.provider,
        providerLabel: label,
        model,
        index: idx,
        total: runnable.length,
        hasNext,
        startedAt: Date.now(),
        skip: () => {
          if (controller.signal.aborted) return;
          skipped = true;
          controller.abort();
        },
        extend: (extraMs = 60_000) => {
          if (controller.signal.aborted) return;
          scheduleTimeout(extraMs);
        },
      });

      executedCount += 1;

      try {
        const result = await adapter({
          provider: entry.provider,
          model,
          apiKey,
          baseUrl,
          request: {
            ...request,
            jsonProtocol:
              request.jsonProtocol &&
              (entry.provider === "ollama" || entry.provider === "openai-compatible" || isCustomAiProviderId(entry.provider)),
          },
          signal: controller.signal,
          fetchFn: options.fetchForProvider?.(entry.provider) ?? fetchFn,
        });

        controller.signal.throwIfAborted();
        if (options.acceptsContent && !options.acceptsContent(result.content)) {
          attempts.push({ provider: entry.provider, model, ok: false, reason: 'invalid_request', message: 'Formato de respuesta no válido.' });
          break;
        }
        markAiKeySuccess(entry.provider, apiKey);
        attempts.push({ provider: entry.provider, model, ok: true });
        return {
          ...result,
          provider: entry.provider,
          model,
          attempts,
          fallbackUsed: executedCount > 1,
        };
      } catch (error) {
        if (request.signal?.aborted || (isAbortError(error) && !timedOut && !skipped)) {
          throw createAbortError();
        }

        if (skipped) {
          attempts.push({
            provider: entry.provider,
            model,
            ok: false,
            reason: "skipped",
            message: `${entry.provider} skipped by user.`,
          });
          break;
        }

        if (timedOut) {
          markAiKeyFailure(entry.provider, apiKey, aiKeyCooldownMs(undefined));
          attempts.push({
            provider: entry.provider,
            model,
            ok: false,
            reason: "timeout",
            message: `${entry.provider} timed out after ${timeoutMs}ms.`,
          });
          break;
        }

        if (error instanceof AiProviderError) {
          const isKeyMessage = /api[_\s-]?key|quota|rate[\s_-]?limit|resource[_\s-]?exhausted|exceeded|billing|credit|balance|insufficient/i.test(error.message);
          markAiKeyFailure(entry.provider, apiKey, isKeyMessage ? aiKeyCooldownMs(429) : aiKeyCooldownMs(error.status));
          attempts.push({
            provider: entry.provider,
            model,
            ok: false,
            status: error.status,
            reason: error.reason,
            message: error.message,
          });
          const canRotateKey =
            hasMoreKeys &&
            (error.recoverable || error.status === 401 || error.status === 402 || error.status === 403 || isKeyMessage);
          if (canRotateKey) continue;
          if (!error.recoverable) break chainLoop;
          break;
        }

        attempts.push({
          provider: entry.provider,
          model,
          ok: false,
          reason: "network",
          message: `${entry.provider} failed unexpectedly.`,
        });
      } finally {
        if (timer !== undefined) clearTimeout(timer);
        request.signal?.removeEventListener("abort", onCallerAbort);
      }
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
