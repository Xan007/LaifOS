import type {AiToolCall,AiToolSpec} from './tools/types.ts'
import type { AiProviderId } from "../schemas/anchor.ts";

export interface AiProviderMeta {
  readonly id: AiProviderId;
  readonly label: string;
  readonly defaultBaseUrl: string;
  readonly requiresApiKey: boolean;
  readonly supportsCustomBaseUrl: boolean;
  readonly defaultModel: string;
}

export const AI_PROVIDER_CATALOG: readonly AiProviderMeta[] = [
  {
    id: "groq",
    label: "Groq",
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    defaultModel: "openai/gpt-oss-120b",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    defaultModel: "gemini-2.5-flash",
  },
  {
    id: "openai",
    label: "OpenAI",
    defaultBaseUrl: "https://api.openai.com/v1",
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    defaultModel: "gpt-4o-mini",
  },
  {
    id: "anthropic",
    label: "Anthropic (Claude)",
    defaultBaseUrl: "https://api.anthropic.com/v1",
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    defaultModel: "claude-sonnet-4-20250514",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    defaultModel: "openai/gpt-4o-mini",
  },
  {
    id: "ollama",
    label: "Ollama (local)",
    defaultBaseUrl: "http://127.0.0.1:11434/v1",
    requiresApiKey: false,
    supportsCustomBaseUrl: true,
    defaultModel: "llama3.2",
  },
  {
    id: "openai-compatible",
    label: "Compatible OpenAI",
    defaultBaseUrl: "https://api.deepseek.com/v1",
    requiresApiKey: true,
    supportsCustomBaseUrl: true,
    defaultModel: "deepseek-chat",
  },
] as const;

export const AI_PROVIDER_META_MAP: Record<AiProviderId, AiProviderMeta> = Object.fromEntries(
  AI_PROVIDER_CATALOG.map((meta) => [meta.id, meta]),
) as Record<AiProviderId, AiProviderMeta>;

export type AiChatMessage={role:'user'|'assistant';content:string;toolCalls?:AiToolCall[]}|{role:'tool';toolCallId:string;name:string;result:unknown;isError:boolean}

export interface AiChatRequest {
 tools?:AiToolSpec[];toolChoice?:"auto"|"none";jsonProtocol?:boolean;
  readonly messages: readonly AiChatMessage[];
  readonly systemPrompt?: string;
  readonly temperature?: number;
  readonly maxTokens?: number;
  readonly signal?: AbortSignal;
  readonly onToken?: (delta: string) => void;
}

export type AiFailureReason =
  | "rate_limit"
  | "server_error"
  | "timeout"
  | "network"
  | "auth"
  | "invalid_request"
  | "empty_response"
  | "aborted";

export interface AiAttempt {
  readonly provider: AiProviderId;
  readonly model: string;
  readonly ok: boolean;
  readonly status?: number;
  readonly reason?: AiFailureReason;
  readonly message?: string;
}

export interface AiChatResponse {
 toolCalls?:AiToolCall[];
  readonly content: string;
  readonly provider: AiProviderId;
  readonly model: string;
  readonly attempts: readonly AiAttempt[];
  readonly fallbackUsed: boolean;
}

export class AiProviderError extends Error {
  readonly provider: AiProviderId;
  readonly model: string;
  readonly reason: AiFailureReason;
  readonly status?: number;
  readonly recoverable: boolean;

  constructor(options: {
    provider: AiProviderId;
    model: string;
    reason: AiFailureReason;
    message: string;
    status?: number;
    recoverable: boolean;
  }) {
    super(options.message);
    this.name = "AiProviderError";
    this.provider = options.provider;
    this.model = options.model;
    this.reason = options.reason;
    this.status = options.status;
    this.recoverable = options.recoverable;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class AiRouterError extends Error {
  readonly code: "NO_MODELS_CONFIGURED" | "ALL_MODELS_FAILED";
  readonly attempts: readonly AiAttempt[];

  constructor(
    code: "NO_MODELS_CONFIGURED" | "ALL_MODELS_FAILED",
    message: string,
    attempts: readonly AiAttempt[],
  ) {
    super(message);
    this.name = "AiRouterError";
    this.code = code;
    this.attempts = attempts;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function classifyHttpFailure(status: number): {
  reason: AiFailureReason;
  recoverable: boolean;
} {
  if (status === 408) return { reason: "timeout", recoverable: true };
  if (status === 429) return { reason: "rate_limit", recoverable: true };
  if (status >= 500 && status <= 599) return { reason: "server_error", recoverable: true };
  if (status === 401 || status === 403) return { reason: "auth", recoverable: false };
  return { reason: "invalid_request", recoverable: false };
}

export interface AdapterCallParams {
  readonly provider: AiProviderId;
  readonly model: string;
  readonly apiKey?: string;
  readonly baseUrl: string;
  readonly request: AiChatRequest;
  readonly signal: AbortSignal;
  readonly fetchFn: typeof fetch;
}
