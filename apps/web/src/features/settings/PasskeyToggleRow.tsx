import {usePlatform} from '@laifos/platform';
import { useState } from 'react';
import { Fingerprint } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { useVault } from '../vault/VaultContext';

export function PasskeyToggleRow() {
  const { automaticBiometrics, setAutomaticBiometrics, passkeySupported, passkeyEnabled, enablePasskeyUnlock, disablePasskeyUnlock } = useVault();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const android = usePlatform().runtime === 'android';
  if (!passkeySupported) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-5">
        <div className="space-y-1">
          <span className="block text-sm font-medium text-[var(--ink)]">Desbloqueo con huella o rostro</span>
          <span className="block text-xs text-[var(--ink-soft)]">
            {android ? 'Configura una huella o un rostro compatible en Android.' : 'Este equipo necesita una passkey compatible con PRF.'}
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
        await disablePasskeyUnlock();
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
          <span className="block text-sm font-medium text-[var(--ink)]">Desbloqueo con huella o rostro</span>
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
      {passkeyEnabled && <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" checked={automaticBiometrics} onChange={e => {
          void setAutomaticBiometrics(e.currentTarget.checked).catch(() => setMessage('No se pudo guardar la preferencia.'));
        }}/>
        {android ? 'Pedir la huella al abrir LaifOS' : 'Pedir la passkey al abrir LaifOS'}
      </label>}
      {message && (
        <p role="status" className="text-xs text-[var(--ink-soft)]">
          {message}
        </p>
      )}
    </div>
  );
}
