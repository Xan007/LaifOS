import { useState } from 'react';
import { Button } from '../../../components/ui/Controls';
import { downloadBackup } from '../downloadBackup';

export function FirstBackup({ backup, enter }: { backup: () => Promise<Uint8Array>; enter: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function save() {
    setBusy(true);
    try {
      downloadBackup(await backup());
      enter();
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-5 text-center">
      <h1 className="text-2xl font-semibold">Tu bóveda está lista</h1>
      <p className="text-sm text-[var(--ink-soft)]">Para abrir la copia necesitarás tu contraseña maestra.</p>
      {failed && <p role="alert">No pudimos preparar la copia. Puedes volver a intentarlo en Ajustes.</p>}
      <Button variant="primary" disabled={busy} onClick={save}>
        {busy ? 'Preparando copia…' : 'Guardar primera copia (.laifos)'}
      </Button>
      <Button variant="quiet" disabled={busy} onClick={enter}>Entrar ahora</Button>
    </main>
  );
}
