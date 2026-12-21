import {
  AI_PROVIDER_META_MAP,
  resolveProviderBaseUrl,
  type AiProviderId,
  type AiProviderConfig,
} from '@laifos/core';
export const SUGGESTED_MODELS: Record<AiProviderId, readonly string[]> = {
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
  'openai-compatible': ['deepseek-chat', 'deepseek-reasoner', 'gpt-4o-mini'],
};

export async function fetchProviderModels(
  provider: AiProviderId,
  config?: AiProviderConfig,
  signal?: AbortSignal,
): Promise<string[]> {
  const meta = AI_PROVIDER_META_MAP[provider];
  const baseUrl = resolveProviderBaseUrl(provider, config?.baseUrl).replace(/\/+$/, '');
  const apiKey = config?.apiKey?.trim();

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
  } else if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  } else if (meta.requiresApiKey) {
    throw new Error(`Añade tu API key de ${meta.label} primero.`);
  }

  const res = await fetch(`${baseUrl}/models`, { ...options, headers });
  if (!res.ok) throw new Error(`Error ${res.status} al consultar ${meta.label}.`);
  const data = (await res.json()) as { data?: { id?: string }[] };
  return (data.data ?? [])
    .map((m) => m.id ?? '')
    .filter(Boolean)
    .sort();
}
