import { usePlatform } from '@laifos/platform';
import { useCallback, useEffect, useState } from 'react';
import type { VaultManager, UnlockVaultResult } from '@laifos/core';
import {
  enrollPasskey,
  hasStoredPasskey,
  isPasskeySupported,
  removeStoredPasskey,
  unwrapMasterKeyWithPasskey,
  wipeUnwrappedKey,
} from '../passkeyUnlock';

import { fromBase64Url, toBase64Url } from '@laifos/crypto';
import { registerPlugin } from '@capacitor/core';

const automaticKey = (id: string) => 'laifos-passkey-auto:' + id;

const biometrics = registerPlugin<{
  status(options: {id: string}): Promise<{supported: boolean; enabled: boolean; automatic: boolean}>;
  setAutomatic(options: {id: string; enabled: boolean}): Promise<void>;
  authenticate(options: {id: string; key?: string}): Promise<{key: string}>;
  remove(options: {id: string}): Promise<void>;
}>('VaultBiometrics');

export function usePasskeyUnlock(
  manager: VaultManager,
  status: string,
  onUnlocked: (result: UnlockVaultResult) => Promise<void>,
) {
  const android = usePlatform().runtime === 'android';
  const [automatic, setAutomatic] = useState(false);
  const [native, setNative] = useState(false);
  const supported = android ? native : isPasskeySupported();
  const [vaultId, setVaultId] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    void manager.getMeta().then((meta) => {
      if (!active) return;
      const id = meta?.vaultId ?? null;
      setVaultId(id);
      if (android && id) {
        void biometrics.status({id}).then(state => {
          if (active) { setNative(state.supported); setAutomatic(state.automatic); setEnabled(state.enabled); }
        }).catch(() => { if (active) setNative(false); });
      } else {
        setEnabled(id ? hasStoredPasskey(id) : false);
        try { setAutomatic(Boolean(id && localStorage.getItem(automaticKey(id)) === '1')); }
        catch { setAutomatic(false); }
      }
    });
    return () => {
      active = false;
    };
  }, [manager, status, android]);

  const enable = useCallback(async () => {
    if (!supported) throw Error('Passkey no disponible en este dispositivo.');
    const meta = await manager.getMeta();
    if (!meta) throw new Error('No hay una bóveda local.');
    const masterKey = manager.exportMasterKeyForWrapping();
    try {
      if (android) await biometrics.authenticate({id: meta.vaultId, key: toBase64Url(masterKey)});
      else await enrollPasskey(meta.vaultId, masterKey);
      setVaultId(meta.vaultId);
      setEnabled(true);
    } finally {
      wipeUnwrappedKey(masterKey);
    }
  }, [manager, supported, android]);

  const disable = useCallback(async () => {
    if (android && vaultId) await biometrics.remove({id: vaultId});
    else if (vaultId) {
      removeStoredPasskey(vaultId);
      localStorage.removeItem(automaticKey(vaultId));
    }
    setAutomatic(false);
    setEnabled(false);
  }, [vaultId, android]);

  const unlock = useCallback(async () => {
    if (!supported) throw Error('Passkey no disponible en este dispositivo.');
    const meta = await manager.getMeta();
    if (!meta) throw new Error('No hay una bóveda local.');
    const masterKey = android ? fromBase64Url((await biometrics.authenticate({id: meta.vaultId})).key)
      : await unwrapMasterKeyWithPasskey(meta.vaultId);
    try {
      const result = await manager.unlockWithMasterKey(masterKey);
      await onUnlocked(result);
    } finally {
      wipeUnwrappedKey(masterKey);
    }
  }, [manager, onUnlocked, supported, android]);

  return {
    automaticBiometrics: enabled && automatic,
    setAutomaticBiometrics: async (enabled: boolean) => {
      if (!vaultId) return;
      if (android) await biometrics.setAutomatic({id: vaultId, enabled});
      else localStorage.setItem(automaticKey(vaultId), enabled ? '1' : '0');
      setAutomatic(enabled);
    },
    passkeySupported: supported,
    passkeyEnabled: supported && enabled,
    enablePasskeyUnlock: enable,
    disablePasskeyUnlock: disable,
    unlockWithPasskey: unlock,
  };
}
