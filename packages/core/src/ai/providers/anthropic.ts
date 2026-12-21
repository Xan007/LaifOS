import { wire, decode } from './protocol.ts';
import { readProviderError } from './errors.ts';
import {
  AiProviderError,
  classifyHttpFailure,
  type AdapterCallParams,
} from "../types.ts";

/** Native Anthropic Messages API adapter (`POST /v1/messages`). */
export async function callAnthropic(params: AdapterCallParams) {
  const { provider, model, apiKey, baseUrl, request, signal, fetchFn } = params;
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/messages`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "anthropic-version": "2023-06-01",
    ...(typeof window !== "undefined"
      ? { "anthropic-dangerous-direct-browser-access": "true" }
      : {}),
  };
  if (apiKey?.trim()) {
    headers["x-api-key"] = apiKey.trim();
  }

  const body = {
    model,
    max_tokens: request.maxTokens ?? (request.tools?.length ? 4096 : 1024),
    ...(request.systemPrompt?.trim() ? { system: request.systemPrompt.trim() } : {}),
    ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
    ...wire(request,'anthropic'),
  };

  let response: Response;
  try {
    response = await fetchFn(endpoint, {
      redirect: "error", credentials: "omit", cache: "no-store",
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new AiProviderError({
      provider,
      model,
      reason: "network",
      recoverable: true,
      message: "Network error calling anthropic.",
    });
  }

  if (!response.ok) {
    const { reason, recoverable } = classifyHttpFailure(response.status);
    const { unsupportedTools, detail } = await readProviderError(response);
    throw new AiProviderError({
      provider,
      model,
      reason,
      status: response.status,
      recoverable:
        recoverable ||
        (response.status === 400 && !!request.tools?.length && unsupportedTools) ||
        response.status === 402 ||
        response.status === 404 ||
        response.status === 413,
      message: detail
        ? `anthropic returned HTTP ${response.status}: ${detail}`
        : `anthropic returned HTTP ${response.status}.`,
    });
  }

  const json: unknown = await response.json();
  const result=decode(json,'anthropic',!!request.jsonProtocol && !!request.tools?.length && request.toolChoice!=='none');
  if (!result.content&&!result.toolCalls) {
    throw new AiProviderError({
      provider,
      model,
      reason: "empty_response",
      recoverable: true,
      message: "anthropic returned an empty response.",
    });
  }
  return result;
}
