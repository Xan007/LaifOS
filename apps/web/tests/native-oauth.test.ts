import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

it.each(['dropbox', 'gdrive'] as const)(
  'binds %s desktop PKCE to the original redirect and state',
  async (provider) => {
    vi.stubGlobal('location', { origin: 'https://example.invalid' });
    vi.stubEnv('VITE_DROPBOX_CLIENT_ID', 'test');
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test');
    vi.stubEnv('VITE_GOOGLE_OAUTH_SERVER_URL', 'https://example.invalid');
    const exchange = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ access_token: 'test', expires_in: 60 }),
    );
    vi.stubGlobal('fetch', exchange);
    const { authorize } = await import('../src/features/sync/oauth');
    const redirectUri = 'http://127.0.0.1:48291/oauth/callback';
    await expect(
      authorize(provider, {
        redirectUri,
        start: async () => ({ code: 'demo', state: 'wrong', redirectUri }),
      }),
    ).rejects.toThrow();
    expect(exchange).not.toHaveBeenCalled();
    await authorize(provider, {
      redirectUri,
      start: async (raw) => {
        const params = new URL(raw).searchParams;
        expect(params.get('redirect_uri')).toBe(redirectUri);
        expect(params.get('code_challenge_method')).toBe('S256');
        expect(params.has('code_verifier')).toBe(false);
        return { code: 'demo', state: params.get('state') ?? '', redirectUri };
      },
    });
    const body = exchange.mock.calls[0][1].body;
    if (provider === 'dropbox') {
      expect((body as URLSearchParams).get('redirect_uri')).toBe(redirectUri);
    } else {
      expect(JSON.parse(String(body))).toMatchObject({ desktop: true });
    }
  },
);

it.each(['dropbox', 'gdrive'] as const)(
  'uses the same HTTPS Android callback on both legs for %s',
  async (provider) => {
    vi.stubGlobal('location', { origin: 'https://localhost' });
    vi.stubEnv('VITE_ANDROID_OAUTH_SERVER_URL', 'https://example.invalid');
    vi.stubEnv('VITE_GOOGLE_OAUTH_SERVER_URL', 'https://example.invalid');
    vi.stubEnv('VITE_DROPBOX_CLIENT_ID', 'demo');
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'demo');
    const exchange = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ access_token: 'demo', expires_in: 60 }),
    );
    vi.stubGlobal('fetch', exchange);
    const { authorize, androidRedirect } = await import('../src/features/sync/oauth');
    const redirectUri = androidRedirect(provider);
    expect(redirectUri).toBe('https://example.invalid/api/v1/oauth/android/callback');
    await authorize(provider, {
      redirectUri,
      start: async (raw) => {
        const params = new URL(raw).searchParams;
        expect(params.get('redirect_uri')).toBe(redirectUri);
        expect(params.get('code_challenge_method')).toBe('S256');
        return { code: 'example', state: params.get('state') ?? '', redirectUri };
      },
    });
    const body = exchange.mock.calls[0][1].body;
    if (provider === 'dropbox') expect((body as URLSearchParams).get('redirect_uri')).toBe(redirectUri);
    else expect(JSON.parse(String(body))).toMatchObject({ android: true });
  },
);
