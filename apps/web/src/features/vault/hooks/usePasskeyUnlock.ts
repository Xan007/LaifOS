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

export function usePasskeyUnlock(
  manager: VaultManager,
  status: string,
  onUnlocked: (result: UnlockVaultResult) => Promise<void>,
) {
  const supported = usePlatform().runtime !== 'android' && isPasskeySupported();
  const [vaultId, setVaultId] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    void manager.getMeta().then((meta) => {
      if (!active) return;
      const id = meta?.vaultId ?? null;
      setVaultId(id);
      setEnabled(id ? hasStoredPasskey(id) : false);
    });
    return () => {
      active = false;
    };
  }, [manager, status]);

  const enable = useCallback(async () => {
    if (!supported) throw Error('Passkey no disponible en este dispositivo.');
    const meta = await manager.getMeta();
    if (!meta) throw new Error('No hay una bóveda local.');
    const masterKey = manager.exportMasterKeyForWrapping();
    try {
      await enrollPasskey(meta.vaultId, masterKey);
      setVaultId(meta.vaultId);
      setEnabled(true);
    } finally {
      wipeUnwrappedKey(masterKey);
    }
  }, [manager,supported]);

  const disable = useCallback(() => {
    if (vaultId) removeStoredPasskey(vaultId);
    setEnabled(false);
  }, [vaultId]);

  const unlock = useCallback(async () => {
    if (!supported) throw Error('Passkey no disponible en este dispositivo.');
    const meta = await manager.getMeta();
    if (!meta) throw new Error('No hay una bóveda local.');
    const masterKey = await unwrapMasterKeyWithPasskey(meta.vaultId);
    try {
      const result = await manager.unlockWithMasterKey(masterKey);
      await onUnlocked(result);
    } finally {
      wipeUnwrappedKey(masterKey);
    }
  }, [manager, onUnlocked,supported]);

  return {
    passkeySupported: supported,
    passkeyEnabled: supported && enabled,
    enablePasskeyUnlock: enable,
    disablePasskeyUnlock: disable,
    unlockWithPasskey: unlock,
  };
}
