import { SyncClient } from '@laifos/core';

export const defaultServer = import.meta.env.VITE_SYNC_SERVER_URL?.trim() || '';

export function serverOrigin(value: string) {
  try {
    const serverUrl = value.trim().replace(/\/+$/, '');
    new SyncClient({ serverUrl });
    return serverUrl;
  } catch {
    throw new Error('Usa una dirección https:// sin rutas, parámetros ni credenciales.');
  }
}

export async function checkServer(value: string) {
  const origin = serverOrigin(value);
  const options: RequestInit = {
    credentials: 'omit', redirect: 'error', cache: 'no-store',
    referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000),
  };
  try {
    let response = await fetch(origin + '/health', options);
    if (response.status === 404) response = await fetch(origin + '/api/v1/health', options);
    const data: unknown = await response.json();
    if (response.ok && data && typeof data === 'object' && 'ok' in data && data.ok === true &&
      'service' in data && data.service === 'laifos-api') return origin;
  } catch {
    throw new Error('No se pudo alcanzar el servidor (revisa URL o CORS).');
  }
  throw new Error('El servidor respondió, pero LaifOS no está disponible. Revisa el despliegue del Worker.');
}

export function connectionLink(serverUrl: string, accountKey: string) {
  const link = new URL('/', window.location.origin);
  link.search = new URLSearchParams({ connect: '1', server: serverOrigin(serverUrl), account: accountKey }).toString();
  return link.href;
}
