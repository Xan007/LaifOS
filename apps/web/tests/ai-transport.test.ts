import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchProviderModels } from '../src/features/settings/providerModels';
import { NVIDIA_BASE, createProxyAwareAiFetch, shouldUseAiProxy } from '../src/lib/ai/proxy-fetch';

const baseUrl = 'https://provider.invalid/v1';
const config = { baseUrl, enabled: true, useProxy: true, apiKey: 'test' };

describe('AI provider transport', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('preserves the default GET and omits a model-list request body', async () => {
    const send = vi.fn().mockResolvedValue(Response.json({ data: [{ id: 'example' }] }));
    vi.stubGlobal('fetch', send);
    expect(await fetchProviderModels('openai-compatible', config)).toEqual(['example']);
    const [target, init] = send.mock.calls[0];
    expect(target).toMatch(/api\/v1\/ai\/proxy$/);
    expect(JSON.parse(init.body)).toEqual({ url: baseUrl + '/models', method: 'GET', apiKey: 'test' });
    expect(init.credentials).toBe('omit');
  });

  it('does not submit credentials for the public catalog', async () => {
    const send = vi.fn().mockResolvedValue(Response.json({ data: [] }));
    vi.stubGlobal('fetch', send);
    await fetchProviderModels('openai-compatible', { ...config, baseUrl: NVIDIA_BASE });
    expect(JSON.parse(send.mock.calls[0][1].body)).not.toHaveProperty('apiKey');
  });

  it('routes only the configured base and preserves cancellation and authorization', async () => {
    const send = vi.fn().mockResolvedValue(Response.json({}));
    vi.stubGlobal('fetch', send);
    const run = createProxyAwareAiFetch({ 'openai-compatible': config });
    await run(baseUrl + '0/models');
    expect(send.mock.calls[0][0]).toBe(baseUrl + '0/models');
    const abort = new AbortController();
    await run(new Request(baseUrl + '/chat/completions', {
      method: 'POST', headers: { Authorization: 'Bearer test' },
      body: JSON.stringify({ stream: true }), signal: abort.signal,
    }));
    const init = send.mock.calls[1][1];
    expect(JSON.parse(init.body)).toMatchObject({ method: 'POST', apiKey: 'test', body: { stream: true } });
    abort.abort();
    expect(init.signal.aborted).toBe(true);
    expect(shouldUseAiProxy(baseUrl)).toBe(false);
    expect(shouldUseAiProxy(baseUrl, false)).toBe(false);
  });
});
