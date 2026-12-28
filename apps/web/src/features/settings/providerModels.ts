import {
  getAiProviderMeta,
  isCustomAiProviderId,
  resolveProviderApiKeys,
  resolveProviderBaseUrl,
  type AiProviderId,
  type AiProviderConfig,
  type BuiltinAiProviderId,
} from '@laifos/core';
import { createProxyAwareAiFetch, shouldUseAiProxy } from '../../lib/ai/proxy-fetch';

export const NVIDIA_NIM_MODELS = [
  'nvidia/nemotron-3-ultra-550b-a55b',
  'google/gemma-3-12b-it',
  'google/gemma-3-4b-it',
] as const;

export const SUGGESTED_MODELS: Record<BuiltinAiProviderId, readonly string[]> = {
  groq: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'],
  gemini: [
    'gemini-4-helium',
    'gemini-3.1-flash-lite',
    'gemini-2.5-flash',
    'gemini-2.5-pro',
    'gemini-2.5-flash-lite',
  ],
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1', 'o4-mini'],
  anthropic: [
    'claude-sonnet-4-20250514',
    'claude-3-7-sonnet-20250219',
    'claude-3-5-haiku-20241022',
    'claude-3-5-sonnet-20241022',
  ],
  openrouter: [
    'openai/gpt-4o-mini',
    'anthropic/claude-3.5-sonnet',
    'google/gemini-2.5-flash',
    'meta-llama/llama-3.3-70b-instruct',
    'deepseek/deepseek-chat-v3-0324:free',
  ],
  ollama: ['llama3.2', 'llama3.1', 'qwen2.5', 'mistral', 'gemma3'],
  'openai-compatible': [
    'deepseek-chat',
    'deepseek-reasoner',
    'gpt-4o-mini',
  ],
};

export function getSuggestedModels(provider: AiProviderId, config?: AiProviderConfig): readonly string[] {
  const base = shouldUseAiProxy(config?.baseUrl ?? '')
    ? NVIDIA_NIM_MODELS
    : isCustomAiProviderId(provider) ? SUGGESTED_MODELS['openai-compatible'] : SUGGESTED_MODELS[provider];
  const customDefault = config?.defaultModel?.trim();
  return customDefault ? [customDefault, ...base.filter((m) => m !== customDefault)] : base;
}

export async function fetchProviderModels(
  provider: AiProviderId,
  config?: AiProviderConfig,
  signal?: AbortSignal,
): Promise<string[]> {
  const meta = getAiProviderMeta(provider, config);
  const baseUrl = resolveProviderBaseUrl(provider, config?.baseUrl).replace(/\/+$/, '');
  const apiKey = resolveProviderApiKeys(config?.apiKey, config?.apiKeys)[0];
  const isCustomOrCompat = provider === 'openai-compatible' || isCustomAiProviderId(provider);
  const runFetch = isCustomOrCompat
    ? createProxyAwareAiFetch({ [provider]: config })
    : fetch;

  const options: RequestInit = {
    redirect: 'error',
    credentials: 'omit',
    cache: 'no-store',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
  };
  if (provider === 'gemini') {
    if (!apiKey) throw new Error('Añade tu API key de Google Gemini primero.');
    const res = await fetch(`${baseUrl}/models`, { ...options, headers: { 'x-goog-api-key': apiKey } });
    if (!res.ok) throw new Error(`Error ${res.status} al consultar Gemini.`);
    const data = (await res.json()) as { models?: { name?: string }[] };
    return (data.models ?? [])
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter(Boolean)
      .sort();
  }

  const headers: Record<string, string> = {};
  if (provider === 'anthropic') {
    if (!apiKey) throw new Error('Añade tu API key de Anthropic primero.');
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
    headers['x-api-key'] = apiKey;
    headers['anthropic-version'] = '2023-06-01';
  } else if (isCustomOrCompat && shouldUseAiProxy(baseUrl)) {
    // The NVIDIA model directory is public. Never forward a key just to list it.
  } else if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  } else if (meta.requiresApiKey) {
    throw new Error(`Añade tu API key de ${meta.label} primero.`);
  }

  const res = await runFetch(`${baseUrl}/models`, { ...options, headers });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new Error('Revisa la clave y sus permisos.');
    if (res.status === 429) throw new Error('Hay demasiadas solicitudes. Espera un momento.');
    if (res.status === 400 && config?.useProxy) throw new Error('Revisa la dirección o prueba la conexión directa.');
    throw new Error(`Error ${res.status} al consultar ${meta.label}.`);
  }
  const data = (await res.json()) as { data?: { id?: string }[] };
  return (data.data ?? [])
    .map((m) => m.id ?? '')
    .filter(Boolean)
    .sort();
}
