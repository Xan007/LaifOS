import type { AndroidBridgeDeps, ListenerHandle, AndroidBrowserBridge } from './android-adapter.ts';
import type { OAuthCallbackResult, PlatformOAuthService } from './types.ts';

export const ANDROID_OAUTH_REDIRECT_URI = 'laifos://oauth/callback';
const invalid = 'El retorno de autorización no es válido.';
const cancelled = 'Conexión cancelada.';

function single(params: URLSearchParams, key: string) {
  const values = params.getAll(key);
  return values.length === 1 ? values[0] : undefined;
}

export function parseOAuthCallbackUrl(raw: string): OAuthCallbackResult | null {
  if (!raw.startsWith(ANDROID_OAUTH_REDIRECT_URI + '?') || raw.length > 16384 || raw.includes('#'))
    return null;
  const params = new URL(raw).searchParams;
  if (params.has('error')) throw Error('La autorización no se completó.');
  const code = single(params, 'code');
  const state = single(params, 'state');
  if (!code || !state || code.length > 8192) throw Error(invalid);
  return { code, state, redirectUri: ANDROID_OAUTH_REDIRECT_URI };
}

function validate(raw: string) {
  const url = new URL(raw);
  const params = url.searchParams;
  const state = single(params, 'state');
  const redirectUri = single(params, 'redirect_uri');
  const provider = url.origin + url.pathname;
  const dropbox = provider === 'https://www.dropbox.com/oauth2/authorize';
  const google = provider === 'https://accounts.google.com/o/oauth2/v2/auth';
  if (
    (!google && !dropbox) ||
    url.username ||
    url.password ||
    url.hash ||
    !state ||
    !redirectUri ||
    !single(params, 'code_challenge') ||
    single(params, 'code_challenge_method') !== 'S256' ||
    single(params, 'response_type') !== 'code'
  )
    throw Error(invalid);
  const redirect = new URL(redirectUri);
  const appRoot = dropbox && /^android-[0-9a-f-]{36}$/.test(state) && redirectUri === redirect.origin + '/';
  if (redirect.protocol !== 'https:' || (!appRoot && redirectUri !== redirect.origin + '/api/v1/oauth/android/callback'))
    throw Error(invalid);
  return { state, redirectUri };
}

const consumedCodes = new Set<string>();
const CONSUMED_KEY = 'laifos-oauth-consumed-codes';

function hasConsumedCode(code: string): boolean {
  if (consumedCodes.has(code)) return true;
  try {
    const raw = sessionStorage.getItem(CONSUMED_KEY);
    if (!raw) return false;
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) && list.includes(code);
  } catch {
    return false;
  }
}

function markConsumedCode(code: string): void {
  consumedCodes.add(code);
  if (consumedCodes.size > 24) {
    const first = consumedCodes.values().next().value;
    if (first) consumedCodes.delete(first);
  }
  try {
    sessionStorage.setItem(CONSUMED_KEY, JSON.stringify([...consumedCodes].slice(-24)));
  } catch {
    // Ignore storage failures in restricted WebView contexts.
  }
}

export function androidOAuth(deps: AndroidBridgeDeps): PlatformOAuthService {
  let cancel: (() => void) | undefined;
  return {
    async cancelLoopbackOAuth() {
      cancel?.();
    },
    async consumeLaunchOAuthCallback() {
      try {
        const app = await deps.loadApp();
        const launch = await app.getLaunchUrl();
        const url = launch?.url;
        if (!url || !url.startsWith(ANDROID_OAUTH_REDIRECT_URI + '?')) return null;
        const callback = parseOAuthCallbackUrl(url);
        if (!callback || hasConsumedCode(callback.code)) return null;
        markConsumedCode(callback.code);
        return callback;
      } catch {
        return null;
      }
    },
    async startLoopbackOAuth(authUrl) {
      if (cancel) throw Error('Ya hay una conexión en curso.');
      const { state, redirectUri } = validate(authUrl);
      return new Promise<OAuthCallbackResult>((resolve, reject) => {
        let browser: AndroidBrowserBridge | undefined;
        let finished = false;
        let grace: ReturnType<typeof setTimeout> | undefined;
        const handles: ListenerHandle[] = [];
        const timeout = setTimeout(() => finish('Se agotó el tiempo de conexión.'), 300000);
        function keep(handle: ListenerHandle) {
          if (finished) void handle.remove().catch(() => undefined);
          else handles.push(handle);
          return !finished;
        }
        function finish(result: string | OAuthCallbackResult) {
          if (finished) return;
          finished = true;
          cancel = undefined;
          clearTimeout(timeout);
          clearTimeout(grace);
          for (const handle of handles) void handle.remove().catch(() => undefined);
          void browser?.close().catch(() => undefined);
          if (typeof result === 'string') reject(Error(result));
          else resolve(result);
        }
        cancel = () => finish(cancelled);
        async function open() {
          const [app, tab] = await Promise.all([deps.loadApp(), deps.loadBrowser()]);
          if (finished) return;
          browser = tab;
          if (
            !keep(
              await app.addListener('appUrlOpen', ({ url }) => {
                if (finished || !url.startsWith(ANDROID_OAUTH_REDIRECT_URI + '?') || url.length > 16384)
                  return;
                try {
                  if (single(new URL(url).searchParams, 'state') !== state) return;
                  const callback = parseOAuthCallbackUrl(url);
                  if (!callback || hasConsumedCode(callback.code)) return;
                  markConsumedCode(callback.code);
                  finish({ ...callback, redirectUri });
                } catch {
                  finish('La autorización no se completó.');
                }
              }),
            )
          )
            return;
          if (
            !keep(
              await tab.addListener('browserFinished', () => {
                if (!finished && !grace) grace = setTimeout(() => finish(cancelled), 1500);
              }),
            )
          )
            return;
          await tab.open({ url: authUrl });
        }
        void open().catch(() => finish('No se pudo abrir el navegador.'));
      });
    },
  };
}
