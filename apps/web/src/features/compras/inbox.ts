import { importPrivateKeyJwk, openSealedNote, type SealedBoxEnvelope } from '@laifos/crypto';
import { incomingSchema, type IndexedDbVaultAdapter, type VaultManager } from '@laifos/core';

export type InboxOptions = {
  workerUrl?: string;
  readToken?: string;
};

export function createShoppingInbox(
  manager: VaultManager,
  storage: IndexedDbVaultAdapter,
  protectedFetch: typeof fetch,
) {
  return async function shoppingInbox(
    path: 'token' | 'shopping' | `shopping/${string}`,
    method: 'GET' | 'POST' | 'DELETE',
    options?: InboxOptions,
  ) {
    if (!manager.isUnlocked()) throw Error();
    const standalone = options?.readToken && options?.workerUrl;
    const st = standalone ? null : await storage.getSyncState();
    const baseUrl = standalone ? options.workerUrl!.replace(/\/+$/, '') : st?.serverUrl.replace(/\/+$/, '');
    const bearer = standalone ? options.readToken! : st?.sessionToken;
    if (!baseUrl || !bearer) throw Error();

    const response = await protectedFetch(baseUrl + '/api/inbox/' + path, {
      method,
      redirect: 'error',
      credentials: 'omit',
      headers: { Authorization: 'Bearer ' + bearer },
    });
    if (!response.ok) throw Error();
    const body: { token?: string; items?: { id: string; envelope: SealedBoxEnvelope }[] } = await response.json();
    if (!body.items) return { token: body.token, items: [] };
    if (!body.items.length) return { items: [] };
    const key = await importPrivateKeyJwk(manager.getBackupContext().secrets.sealedBoxPrivateKey as JsonWebKey);
    const items = await Promise.all(
      body.items.map(async ({ id, envelope }) => {
        const data = JSON.parse(await openSealedNote(key, envelope));
        if (data.id !== id) throw Error();
        return { id, payload: incomingSchema.parse(data.payload) };
      }),
    );
    manager.signal.throwIfAborted();
    return { items };
  };
}

export async function registerStandaloneInbox(
  workerUrl: string,
  rsaPublicKey: string,
): Promise<{ readToken: string; ingestToken: string }> {
  const response = await fetch(workerUrl.replace(/\/+$/, '') + '/api/inbox/standalone/register', {
    method: 'POST',
    redirect: 'error',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rsaPublicKey }),
  });
  if (!response.ok) throw Error('REGISTER_FAILED');
  return response.json() as Promise<{ readToken: string; ingestToken: string }>;
}
