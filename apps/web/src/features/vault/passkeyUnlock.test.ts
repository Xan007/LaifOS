import { afterEach, expect, it, vi } from 'vitest';
import { enrollPasskey, unwrapMasterKeyWithPasskey } from './passkeyUnlock';

afterEach(() => vi.unstubAllGlobals());

it('supports a platform credential that returns PRF output only on verification', async () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: store.get.bind(store), setItem: store.set.bind(store) });
  vi.stubGlobal('window', { PublicKeyCredential: class {} });
  const rawId = new Uint8Array([7, 8, 9]).buffer;
  const first = crypto.getRandomValues(new Uint8Array(32)).buffer;
  const create = vi.fn(async () => ({ rawId, getClientExtensionResults: () => ({ prf: { enabled: true } }) }));
  const get = vi.fn(async () => ({ rawId, getClientExtensionResults: () => ({ prf: { results: { first } } }) }));
  vi.stubGlobal('navigator', { credentials: { create, get } });
  const key = crypto.getRandomValues(new Uint8Array(32));
  await enrollPasskey('test', key);
  expect(get).toHaveBeenCalledWith(expect.objectContaining({
    publicKey: expect.objectContaining({ userVerification: 'required', allowCredentials: [{ type: 'public-key', id: rawId }] }),
  }));
  expect(await unwrapMasterKeyWithPasskey('test')).toEqual(key);
  expect(get).toHaveBeenCalledTimes(2);
});
