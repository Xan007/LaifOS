/** Routes browser-blocked OpenAI-compatible AI requests (e.g. NVIDIA NIM) via LaifOS stateless Worker proxy. */

import { isCustomAiProviderId, resolveProviderBaseUrl, type AiProviderConfig, type AiProviderId } from '@laifos/core';
import { DEFAULT_VOICE_WORKER_URL } from '../voice-engine/providers';

export const NVIDIA_BASE = 'https://integrate.api.nvidia.com/v1';

export function shouldUseAiProxy(url: string, explicit?: boolean): boolean {
  if (explicit === false) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) return false;
    return explicit === true || (parsed.origin === new URL(NVIDIA_BASE).origin &&
      /^\/v1(?:\/(?:models|chat\/completions))?\/?$/.test(parsed.pathname));
  } catch {
    return false;
  }
}

export function createProxyAwareAiFetch(
  providers: Partial<Record<AiProviderId, AiProviderConfig>>,
  workerBase = DEFAULT_VOICE_WORKER_URL,
): typeof fetch {
  const proxyUrl = `${workerBase.replace(/\/+$/, '')}/api/v1/ai/proxy`;
  const customConfigs = Object.entries(providers)
    .filter(([id, cfg]) => Boolean(cfg) && (id === 'openai-compatible' || isCustomAiProviderId(id)))
    .map(([id, cfg]) => {
      try { return { ...cfg, baseUrl: resolveProviderBaseUrl(id as AiProviderId, cfg?.baseUrl) }; }
      catch { return undefined; }
    });

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const targetUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const matched = customConfigs.find(cfg => {
      const base = cfg?.baseUrl?.trim().replace(/\/+$/, '');
      return base && (targetUrl === base + '/models' || targetUrl === base + '/chat/completions');
    });
    const useProxy = matched
      ? shouldUseAiProxy(targetUrl, matched.useProxy)
      : shouldUseAiProxy(targetUrl);
    if (!useProxy) {
      return fetch(input, init);
    }

    const request = new Request(input, init);
    const method = request.method;
    if (method !== 'GET' && method !== 'POST') throw new Error('Método de IA no compatible.');
    const auth = request.headers.get('Authorization') ?? '';
    const apiKey = auth.startsWith('Bearer ') ? auth.slice(7).trim() : undefined;
    const parsedBody: unknown = method === 'POST' ? await request.json() : undefined;
    return fetch(proxyUrl, {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: targetUrl,
        method,
        ...(apiKey ? { apiKey } : {}),
        ...(parsedBody !== undefined ? { body: parsedBody } : {}),
      }),
      signal: request.signal,
    });
  };
}
