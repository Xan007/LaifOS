import { importPrivateKeyJwk, openSealedNote, type SealedBoxEnvelope } from '@laifos/crypto';
import { incomingSchema,type IndexedDbVaultAdapter,type VaultManager } from '@laifos/core';

export function createShoppingInbox(manager:VaultManager,storage:IndexedDbVaultAdapter,protectedFetch:typeof fetch){
  return async function shoppingInbox(path: 'token' | 'shopping' | `shopping/${string}`, method: 'GET' | 'POST' | 'DELETE') {
    const st = await storage.getSyncState();
    if (!st || !manager.isUnlocked()) throw Error();
    const response = await protectedFetch(st.serverUrl.replace(/\/+$/, '') + '/api/inbox/' + path, {
      method,
      redirect: 'error',
      credentials: 'omit',
      headers: { Authorization: 'Bearer ' + st.sessionToken },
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
  }
}
