import { useEffect, useRef } from 'react';
import { usePlatform } from '@laifos/platform';
import { Button } from '../../components/ui/Controls';
import { useBackHandler } from '../../lib/navigation-history';
import { useVault } from '../vault/VaultContext';

export function CancelAuthorization() {
  const native = usePlatform().runtime !== 'web';
  const { busy, cancelPending } = useVault().sync.access;
  const pending = native && busy;
  const active = useRef(pending);
  active.current = pending;
  const cancelRef = useRef(cancelPending);
  cancelRef.current = cancelPending;
  useBackHandler(pending, cancelPending, 'native-oauth');
  useEffect(
    () => () => {
      if (active.current) cancelRef.current();
    },
    [],
  );
  return pending ? (
    <Button className="ml-2 min-h-10" onClick={cancelPending}>
      Cancelar
    </Button>
  ) : null;
}
