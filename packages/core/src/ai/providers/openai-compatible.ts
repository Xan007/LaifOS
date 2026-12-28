import { wire, decode } from './protocol.ts';
import { readProviderError } from './errors.ts';
import { finalizeToolCalls, readSseStream, type StreamToolCallBuilder } from './sse.ts';
import {
  AiProviderError,
  classifyHttpFailure,
  type AdapterCallParams,
} from "../types.ts";

/**
 * Unified OpenAI Chat Completions adapter covering OpenAI, Groq, OpenRouter,
 * local Ollama (`/v1`), and custom OpenAI-compatible endpoints (e.g. DeepSeek).
 */
export async function callOpenAiCompatible(params: AdapterCallParams) {
  const { provider, model, apiKey, baseUrl, request, signal, fetchFn } = params;
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey?.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  const wantsStream = !!request.onToken && !request.jsonProtocol;
  const body = {
    model,
    ...wire(request,'openai'),
    stream: wantsStream,
    ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
    ...(request.maxTokens !== undefined ? { max_tokens: request.maxTokens } : {}),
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
      message: `Network error calling ${provider}.`,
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
        ? `${provider} returned HTTP ${response.status}: ${detail}`
        : `${provider} returned HTTP ${response.status}.`,
    });
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (wantsStream && response.body && contentType.includes("text/event-stream")) {
    let content = "";
    const toolBuilders = new Map<number, StreamToolCallBuilder>();
    await readSseStream(response.body, (payload) => {
      let chunk: {
        choices?: Array<{
          delta?: {
            content?: string;
            reasoning_content?: string;
            reasoning?: string;
            tool_calls?: Array<{
              index?: number;
              id?: string;
              function?: { name?: string; arguments?: string };
            }>;
          };
        }>;
      };
      try {
        chunk = JSON.parse(payload) as typeof chunk;
      } catch {
        return;
      }
      const delta = chunk.choices?.[0]?.delta;
      if (!delta) return;
      if (
        (typeof delta.reasoning_content === "string" && delta.reasoning_content.length > 0) ||
        (typeof delta.reasoning === "string" && delta.reasoning.length > 0)
      ) {
        request.onReasoning?.();
      }
      if (typeof delta.content === "string" && delta.content.length > 0) {
        content += delta.content;
        request.onToken?.(delta.content);
      }
      if (Array.isArray(delta.tool_calls)) {
        for (const tc of delta.tool_calls) {
          const idx = typeof tc.index === "number" ? tc.index : 0;
          const builder = toolBuilders.get(idx) ?? { id: "", name: "", args: "" };
          if (tc.id) builder.id = tc.id;
          if (tc.function?.name) builder.name += tc.function.name;
          if (tc.function?.arguments) builder.args += tc.function.arguments;
          toolBuilders.set(idx, builder);
        }
      }
    });
    const toolCalls = finalizeToolCalls(toolBuilders);
    if (!content && !toolCalls) {
      throw new AiProviderError({
        provider,
        model,
        reason: "empty_response",
        recoverable: true,
        message: `${provider} returned an empty response.`,
      });
    }
    return { content, toolCalls };
  }

  const json: unknown = await response.json();
  const result=decode(json,'openai',!!request.jsonProtocol && !!request.tools?.length && request.toolChoice!=='none');
  if (!result.content&&!result.toolCalls) {
    throw new AiProviderError({
      provider,
      model,
      reason: "empty_response",
      recoverable: true,
      message: `${provider} returned an empty response.`,
    });
  }
  if (wantsStream && result.content) request.onToken?.(result.content);
  return result;
}
