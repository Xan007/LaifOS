import { wire, decode } from './protocol.ts';
import { readProviderError } from './errors.ts';
import { readSseStream } from './sse.ts';
import type { AiToolCall } from '../tools/types.ts';
import {
  AiProviderError,
  classifyHttpFailure,
  type AdapterCallParams,
} from "../types.ts";

/** Native Google Gemini GenerateContent API adapter (`v1beta`). */
export async function callGemini(params: AdapterCallParams) {
  const { provider, model, apiKey, baseUrl, request, signal, fetchFn } = params;
  const wantsStream = !!request.onToken && !request.jsonProtocol;
  const method = wantsStream ? 'streamGenerateContent?alt=sse' : 'generateContent';
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/models/${encodeURIComponent(model)}:${method}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey?.trim()) {
    headers["x-goog-api-key"] = apiKey.trim();
  }

  const generationConfig = {
    ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
    ...(request.maxTokens !== undefined ? { maxOutputTokens: request.maxTokens } : {}),
  };
  const body = {
    ...(request.systemPrompt?.trim()
      ? { systemInstruction: { parts: [{ text: request.systemPrompt.trim() }] } }
      : {}),
    ...wire(request, 'gemini'),
    ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {}),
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
      message: "Network error calling gemini.",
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
        ? `gemini returned HTTP ${response.status}: ${detail}`
        : `gemini returned HTTP ${response.status}.`,
    });
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (wantsStream && response.body && contentType.includes("text/event-stream")) {
    let content = "";
    const toolCalls: AiToolCall[] = [];
    await readSseStream(response.body, (payload) => {
      let chunk: {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              text?: string;
              functionCall?: { name?: string; args?: unknown };
            }>;
          };
        }>;
      };
      try {
        chunk = JSON.parse(payload) as typeof chunk;
      } catch {
        return;
      }
      const parts = chunk.candidates?.[0]?.content?.parts;
      if (!Array.isArray(parts)) return;
      for (const part of parts) {
        if (typeof part.text === "string" && part.text.length > 0) {
          content += part.text;
          request.onToken?.(part.text);
        }
        if (part.functionCall?.name) {
          toolCalls.push({
            id: `gemini_${toolCalls.length}`,
            name: part.functionCall.name,
            input: part.functionCall.args ?? {},
          });
        }
      }
    });
    const finalTools = toolCalls.length > 0 ? toolCalls : undefined;
    if (!content && !finalTools) {
      throw new AiProviderError({
        provider,
        model,
        reason: "empty_response",
        recoverable: true,
        message: "gemini returned an empty response.",
      });
    }
    return { content, toolCalls: finalTools };
  }

  const json: unknown = await response.json();
  const result=decode(json,'gemini',!!request.jsonProtocol && !!request.tools?.length && request.toolChoice!=='none');
  if (!result.content&&!result.toolCalls) {
    throw new AiProviderError({
      provider,
      model,
      reason: "empty_response",
      recoverable: true,
      message: "gemini returned an empty response.",
    });
  }
  if (wantsStream && result.content) request.onToken?.(result.content);
  return result;
}
