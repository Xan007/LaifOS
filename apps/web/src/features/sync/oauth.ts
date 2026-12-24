import type { FolderCredentials, FolderKind } from '@laifos/core';

export const ids = {
  dropbox: import.meta.env.VITE_DROPBOX_CLIENT_ID?.trim(),
  gdrive: import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim(),
};
export const names = { dropbox: 'Dropbox', gdrive: 'Google Drive' };
const helper = import.meta.env.VITE_GOOGLE_OAUTH_SERVER_URL?.trim();
const androidPath = '/api/v1/oauth/android/callback';
export function androidRedirect(provider: FolderKind) {
  const root = import.meta.env.VITE_DROPBOX_ANDROID_REDIRECT_URI?.trim();
  if (provider === 'dropbox' && root) {
    const url = new URL(root);
    if (url.protocol !== 'https:' || root !== url.origin + '/') throw Error('Revisa el retorno de Dropbox.');
    return root;
  }
  const server=provider==='gdrive'?helper:import.meta.env.VITE_ANDROID_OAUTH_SERVER_URL?.trim() || helper;
  if(!server || !server.startsWith('https://'))throw Error('Falta configurar el retorno HTTPS de Android.');
  const origin=new URL(server);
  if(origin.username || origin.password)throw Error('Revisa el retorno HTTPS de Android.');
  return origin.origin+androidPath;
}

const scope = 'https://www.googleapis.com/auth/drive.appdata';
const redirect = location.origin + '/';
const storageKey = 'laifos-oauth-pkce';
const failure = 'No se pudo conectar la cuenta. Vuelve a intentarlo.';
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
  .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

type Grant = { provider: FolderKind; credentials: FolderCredentials };
export type OAuthFlowContext = 'connect' | 'restore_vault';
type Flow = {
  provider: FolderKind;
  state: string;
  verifier: string;
  time: number;
  redirectUri?: string;
  context?: OAuthFlowContext;
};

function savePendingFlow(flow: Flow): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(flow));
  } catch {
    // Ignore storage failures.
  }
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(flow));
  } catch {
    // Ignore storage failures.
  }
}

function readPendingFlow(): Flow | null {
  try {
    const raw = localStorage.getItem(storageKey) ?? sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Flow>;
    if (
      (parsed.provider !== 'dropbox' && parsed.provider !== 'gdrive') ||
      typeof parsed.state !== 'string' ||
      typeof parsed.verifier !== 'string' ||
      typeof parsed.time !== 'number'
    ) {
      return null;
    }
    return parsed as Flow;
  } catch {
    return null;
  }
}

export function clearPendingOAuthFlow(): void {
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // Ignore storage failures.
  }
  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    // Ignore storage failures.
  }
}

function credentials(raw: unknown, previous?: string): FolderCredentials {
  if (!raw || typeof raw !== 'object' || !('access_token' in raw) ||
    typeof raw.access_token !== 'string' || !('expires_in' in raw) || !Number(raw.expires_in))
    throw new Error(failure);
  return { accessToken: raw.access_token, expiresAt: Date.now() + Number(raw.expires_in) * 1000,
    refreshToken: 'refresh_token' in raw && typeof raw.refresh_token === 'string' ? raw.refresh_token : previous };
}

async function tokens(provider: FolderKind, grant: Record<string, string>, redirectUri = redirect) {
  const refreshing = Boolean(grant.refresh_token);
  const options: RequestInit = { method: 'POST', cache: 'no-store', credentials: 'omit',
    redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) };
  let response: Response;
  if (provider === 'dropbox') {
    const body = new URLSearchParams({ client_id: ids.dropbox || '', ...grant,
      grant_type: refreshing ? 'refresh_token' : 'authorization_code' });
    if (!refreshing) body.set('redirect_uri', redirectUri);
    response = await fetch('https://api.dropboxapi.com/oauth2/token', { ...options, body });
  } else {
    if (!helper) throw new Error(failure);
    const url = new URL(helper);
    if (url.protocol !== 'https:' && !['localhost','127.0.0.1'].includes(url.hostname)) throw new Error(failure);
    const path = '/api/v1/oauth/google/' + (refreshing ? 'refresh' : 'exchange');
    response = await fetch(url.origin + path, { ...options, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(!refreshing && redirectUri === 'http://127.0.0.1:48291/oauth/callback'
        ? { ...grant, desktop: true }
        : !refreshing && redirectUri === url.origin + androidPath ? {...grant,android:true} : grant) });
  }
  if (!response.ok) throw new Error(failure);
  return credentials(await response.json(), grant.refresh_token);
}

export async function validCredentials(provider: FolderKind, current?: FolderCredentials) {
  if (!current) throw new Error(failure);
  if (current.expiresAt > Date.now() + 60000) return current;
  if (!current.refreshToken) throw new Error('La sesión caducó. Vuelve a conectar tu cuenta.');
  return tokens(provider, { refresh_token: current.refreshToken });
}

interface Identity {
  accounts: { oauth2: { initTokenClient(config: {
    client_id: string; scope: string; include_granted_scopes: boolean;
    callback: (value: unknown) => void; error_callback: () => void;
  }): { requestAccessToken(): void } } };
}

async function googleBrowser(clientId: string): Promise<Grant> {
  const host = window as Window & { google?: Identity };
  if (!host.google) await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(failure));
    document.head.appendChild(script);
  });
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error(failure));
    if (!host.google) return fail();
    host.google.accounts.oauth2.initTokenClient({
      client_id: clientId, scope, include_granted_scopes: false, error_callback: fail,
      callback: raw => {
        try { resolve({ provider: 'gdrive', credentials: credentials(raw) }); } catch { fail(); }
      },
    }).requestAccessToken();
  });
}

function finish(flow: Flow, query: URLSearchParams): Promise<Grant> {
  clearPendingOAuthFlow();
  const code = query.get('code');
  if (!code || query.get('state') !== flow.state || Date.now() - flow.time > 600000)
    return Promise.reject(new Error(failure));
  return tokens(flow.provider, { code, code_verifier: flow.verifier }, flow.redirectUri ?? redirect)
    .then(credentials => ({ provider: flow.provider, credentials }));
}

export async function completeNativeCallback(callback: {
  code: string;
  state: string;
  redirectUri: string;
}): Promise<{ grant: Grant; context: OAuthFlowContext } | null> {
  const flow = readPendingFlow();
  if (!flow || flow.state !== callback.state) return null;
  clearPendingOAuthFlow();
  if (!callback.code || Date.now() - flow.time > 600000) {
    throw new Error(failure);
  }
  const activeRedirect = flow.redirectUri ?? callback.redirectUri;
  const creds = await tokens(
    flow.provider,
    { code: callback.code, code_verifier: flow.verifier },
    activeRedirect,
  );
  return {
    grant: { provider: flow.provider, credentials: creds },
    context: flow.context ?? 'connect',
  };
}

// Consume only responses bound to an authorization started in this tab/app.
export function takeCallback() {
  const query = new URLSearchParams(location.search);
  if (!query.has('state') || !(query.has('code') || query.has('error'))) return;
  const flow = readPendingFlow();
  history.replaceState(history.state, '', '/');
  if (!flow || flow.state !== query.get('state')) return;
  if (window.opener) {
    window.opener.postMessage({ oauth: query.toString() }, location.origin);
    window.close();
    return;
  }
  return () => finish(flow, query);
}

export interface NativeOAuthTransport {
  readonly redirectUri: string;
  readonly context?: OAuthFlowContext;
  start(authUrl: string): Promise<{ code: string; state: string; redirectUri: string }>;
}

export async function authorize(
  provider: FolderKind,
  nativeTransport?: NativeOAuthTransport,
): Promise<Grant> {
  const client = ids[provider];
  if (!client) throw new Error(failure);
  if (provider === 'gdrive' && !helper && !nativeTransport) return googleBrowser(client);
  if (provider === 'gdrive' && !helper && nativeTransport)
    throw new Error('Falta configurar el servidor de conexión de Google Drive.');
  const verifier = base64(crypto.getRandomValues(new Uint8Array(48)));
  const androidRoot = provider === 'dropbox' && nativeTransport?.redirectUri.startsWith('https://')
    && new URL(nativeTransport.redirectUri).pathname === '/';
  const state = (androidRoot ? 'android-' : '') + crypto.randomUUID();
  const activeRedirect = nativeTransport?.redirectUri ?? redirect;
  const flow: Flow = {
    provider,
    verifier,
    state,
    time: Date.now(),
    redirectUri: activeRedirect,
    context: nativeTransport?.context ?? 'connect',
  };
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const url = new URL(provider === 'dropbox' ? 'https://www.dropbox.com/oauth2/authorize'
    : 'https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({ client_id: client, redirect_uri: activeRedirect, response_type: 'code',
    state, code_challenge: base64(new Uint8Array(digest)), code_challenge_method: 'S256',
    ...(provider === 'dropbox' ? { token_access_type: 'offline' } : { scope, access_type: 'offline', prompt: 'consent' }),
  }).toString();
  if (nativeTransport) {
    savePendingFlow(flow);
    try {
      const result = await nativeTransport.start(url.href);
      clearPendingOAuthFlow();
      if (result.redirectUri !== activeRedirect || !result.code || result.state !== state) throw new Error(failure);
      const creds = await tokens(provider, { code: result.code, code_verifier: verifier }, nativeTransport.redirectUri);
      return { provider, credentials: creds };
    } catch (err) {
      clearPendingOAuthFlow();
      throw err;
    }
  }
  savePendingFlow(flow);
  const popup = window.open('about:blank', '_blank', 'popup,width=520,height=720');
  if (!popup) {
    location.assign(url.href);
    return new Promise<Grant>(() => {});
  }
  return new Promise<Grant>((resolve, reject) => {
    const cleanup = () => {
      window.removeEventListener('message', receive);
      window.clearInterval(timer);
      clearPendingOAuthFlow();
    };
    function receive(event: MessageEvent<unknown>) {
      const data = event.data;
      if (event.origin !== location.origin || event.source !== popup || !data || typeof data !== 'object' ||
        !('oauth' in data) || typeof data.oauth !== 'string') return;
      cleanup();
      void finish(flow, new URLSearchParams(data.oauth)).then(resolve, reject);
    }
    const timer = window.setInterval(() => {
      if (popup.closed || Date.now() - flow.time > 600000) { cleanup(); reject(new Error(failure)); }
    }, 1000);
    window.addEventListener('message', receive);
    popup.location.replace(url.href);
  });
}
