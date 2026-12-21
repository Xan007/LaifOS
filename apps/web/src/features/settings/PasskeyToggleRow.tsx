import {usePlatform} from '@laifos/platform';
import { useState } from 'react';
import { Fingerprint } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { useVault } from '../vault/VaultContext';

export function PasskeyToggleRow() {
  const { passkeySupported, passkeyEnabled, enablePasskeyUnlock, disablePasskeyUnlock } = useVault();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (usePlatform().runtime==='android')return null;
  if (!passkeySupported) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-5">
        <div className="space-y-1">
          <span className="block text-sm font-medium text-[var(--ink)]">Huella / Passkey local</span>
          <span className="block text-xs text-[var(--ink-soft)]">
            Este navegador o dispositivo no soporta desbloqueo biométrico WebAuthn PRF.
          </span>
        </div>
      </div>
    );
  }

  const handleToggle = async () => {
    setBusy(true);
    setMessage(null);
    try {
      if (passkeyEnabled) {
        disablePasskeyUnlock();
        setMessage('Desbloqueo biométrico desactivado en este dispositivo.');
      } else {
        await enablePasskeyUnlock();
        setMessage('Huella / Passkey activada en este dispositivo.');
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'No se pudo configurar la huella.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 border-t border-[var(--line)] pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="block text-sm font-medium text-[var(--ink)]">Huella / Passkey local</span>
          <span className="block text-xs text-[var(--ink-soft)]">
            Acceso rápido en este equipo. Tu contraseña maestra sigue siendo necesaria para respaldos .laifos.
          </span>
        </div>
        <Button
          type="button"
          variant="quiet"
          disabled={busy}
          onClick={() => void handleToggle()}
          className="inline-flex h-10 items-center gap-2 bg-[var(--bg-elevated)] text-[var(--ink)]"
        >
          <Fingerprint className="h-3.5 w-3.5" aria-hidden="true" />
          {busy ? 'Configurando…' : passkeyEnabled ? 'Desactivar' : 'Activar'}
        </Button>
      </div>
      {message && (
        <p role="status" className="text-xs text-[var(--ink-soft)]">
          {message}
        </p>
      )}
    </div>
  );
}
