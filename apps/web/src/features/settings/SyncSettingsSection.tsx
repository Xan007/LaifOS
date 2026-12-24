import { useEffect, useState, type FormEvent } from 'react';
import { FolderOptions, FolderStatus } from '../sync/FolderOptions';
import { ConnectCloudScreen } from '../sync/ConnectCloudScreen';
import { DeviceLink } from '../sync/DeviceLink';
import { Button } from '../../components/ui/Controls';
import { useVault } from '../vault/VaultContext';

export function SyncSettingsSection() {
  const vault = useVault();
  const { sync } = vault;
  const [now, setNow] = useState(Date.now);
  const [sessionError, setSessionError] = useState('');
  const [manual, setManual] = useState(false);

  // TOTP setup state
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpQrImage, setTotpQrImage] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [totpMsg, setTotpMsg] = useState<string | null>(null);

  useEffect(() => {
    if (sync.folder) {
      const timer = window.setInterval(() => setNow(Date.now()), 30000);
      return () => window.clearInterval(timer);
    }
    if (!sync.syncState) {
      setTotpSecret(null);
      setTotpQrImage(null);
      setRecoveryCodes(null);
      setTotpCode('');
      setTotpMsg(null);
      setManual(false);
      return;
    }
    setSessionError('');
    void sync.loadSessions().catch(() => setSessionError('No se pudieron cargar las sesiones.'));
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [sync.loadSessions, sync.syncState?.sessionId, sync.folder?.provider]);

  const handleStartTotp = async () => {
    setTotpMsg(null);
    try {
      const res = await sync.setupTotp();
      setTotpSecret(res.secret);
      const { default: QRCode } = await import('qrcode');
      const image = await QRCode.toDataURL(res.otpauthUri, {
        type: 'image/png',
        margin: 1,
        width: 176,
        color: { dark: '#e6e8f0', light: '#1c1d24' },
      });
      setTotpQrImage(image);
    } catch (err) {
      setTotpMsg(err instanceof Error ? err.message : 'No se pudo iniciar 2FA.');
    }
  };

  const handleVerifyTotp = async (e: FormEvent) => {
    e.preventDefault();
    if (!totpSecret || !totpCode.trim()) return;
    setTotpMsg(null);
    try {
      const res = await sync.verifyTotp(totpSecret, totpCode.trim());
      setRecoveryCodes(res.recoveryCodes);
      setTotpSecret(null);
      setTotpQrImage(null);
      setTotpCode('');
      setTotpMsg('2FA activado. Guarda estos códigos de recuperación en un lugar seguro.');
    } catch (err) {
      setTotpMsg(err instanceof Error ? err.message : 'Código incorrecto.');
    }
  };

  const state = sync.syncState;
  if (sync.folder) return <FolderStatus now={now} />;
  if (!state) return (
    <div className="mx-auto max-w-2xl">
      <header className="space-y-1 border-b border-[var(--line)] pb-5">
        <h2 className="text-lg font-semibold">Guardado solo en este dispositivo</h2>
        <p className="text-sm text-[var(--ink-soft)]">
          Sin cuentas ni internet. Puedes exportar un respaldo .laifos en Seguridad y respaldos.
        </p>
      </header>
      <h3 className="pt-6 text-sm font-semibold">Añadir una copia cifrada</h3>
      <FolderOptions />
      <details className="border-t border-[var(--line)] py-3" open={sync.syncError ? true : undefined}>
        <summary className="cursor-pointer rounded-lg py-2 text-sm text-[var(--ink-soft)]">
          Avanzado: usar mi propio servidor
        </summary>
      {sync.syncError && <p role="alert" className="text-sm text-[var(--danger)]">{sync.syncError}</p>}
      <ConnectCloudScreen
        onRegister={sync.registerCloudVault}
        onConnect={async params => {
          await sync.connectExistingCloudVault(params);
          await sync.syncNow();
        }}
      />
      </details>
    </div>
  );

  const minutes = state.lastSyncedAt ? Math.max(0, Math.floor((now - Date.parse(state.lastSyncedAt)) / 60000)) : null;
  const busy = sync.syncStatus === 'syncing';
  const waitSeconds = sync.rateLimitUntil ? Math.max(0, Math.ceil((sync.rateLimitUntil - now) / 1000)) : 0;
  return (
    <div className="space-y-8">
      <section className="space-y-4 border-b border-[var(--line)] pb-6">
        <div className="space-y-1">
          <h2 className="break-all text-base font-semibold">Cloudflare — Conectado como {state.accountKey}</h2>
          <p className="break-all text-xs text-[var(--ink-soft)]">{state.serverUrl}</p>
          <p className="text-sm text-[var(--ink-soft)]" role="status">
            {waitSeconds > 0
              ? `Guardado en este equipo, esperando nube (${waitSeconds}s)`
              : `Última sincronización: ${minutes === null ? 'sin completar' : minutes ? `hace ${minutes} min` : 'hace un momento'}`}
            {sync.pendingCount > 0 && (sync.pendingCount === 1 ? ' — 1 cambio pendiente' : ` — ${sync.pendingCount} cambios pendientes`)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {state.lastSyncedAt && !sync.pendingCount && !busy && !sync.syncError &&
            <DeviceLink serverUrl={state.serverUrl} accountKey={state.accountKey} />}
          <Button variant="quiet" disabled={busy} className="min-h-11 bg-[var(--bg-inset)]"
            onClick={() => { setManual(true); void sync.syncNow(); }}>
            {busy ? 'Sincronizando…' : 'Sincronizar ahora'}
          </Button>
        </div>
        {sync.syncError ? <p role="alert" className="text-sm text-[var(--danger)]">{sync.syncError}</p>
          : manual && !busy && !sync.pendingCount && <p role="status" className="text-xs">Sincronización completada.</p>}
        <Button disabled={busy} onClick={() => void sync.disconnectCloud()}
          className="cursor-pointer rounded-lg py-2 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]">
          Desconectar
        </Button>
        <p className="text-xs text-[var(--ink-soft)]">Tus datos se quedan en este dispositivo.</p>
      </section>
      <section className="space-y-4 border-b border-[var(--line)] pb-6">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-[var(--ink)]">Verificación en dos pasos (TOTP)</h2>
          <p className="text-xs text-[var(--ink-soft)]">
            {state.totpEnabled
              ? '2FA está activo en tu bóveda sincronizada.'
              : 'Añade un segundo factor compatible con Ente Auth, Aegis o Google Authenticator.'}
          </p>
        </div>

        {!state.totpEnabled && !totpSecret ? (
          <Button
            type="button"
            onClick={() => void handleStartTotp()}
            className="cursor-pointer rounded-xl bg-[var(--bg-inset)] px-3.5 py-2 text-xs font-medium text-[var(--ink)]"
          >
            Configurar 2FA
          </Button>
        ) : null}

        {totpSecret && totpQrImage ? (
          <form onSubmit={handleVerifyTotp} className="space-y-4 max-w-sm">
            <img alt="Código QR para activar 2FA"
              className="inline-block rounded-2xl border border-[var(--line)] bg-[var(--bg-inset)] p-3"
              src={totpQrImage}
            />
            <div className="space-y-1">
              <p className="text-xs text-[var(--ink-soft)]">Secreto manual:</p>
              <code className="block break-all rounded-xl bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--ink)]">
                {totpSecret}
              </code>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="Código de 6 dígitos"
                className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--ink)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              />
              <Button
                type="submit"
                className="cursor-pointer rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)]"
              >
                Activar
              </Button>
            </div>
          </form>
        ) : null}

        {recoveryCodes ? (
          <div className="space-y-2 rounded-2xl border border-[var(--line)] bg-[var(--bg-inset)] p-4">
            <p className="text-xs font-medium text-[var(--ink)]">Códigos de recuperación (un solo uso)</p>
            <div className="grid grid-cols-2 gap-2 font-mono text-xs text-[var(--ink-soft)]">
              {recoveryCodes.map((code) => (
                <span key={code}>{code}</span>
              ))}
            </div>
          </div>
        ) : null}

        {totpMsg ? <p className="text-xs text-[var(--ink-soft)]">{totpMsg}</p> : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--ink)]">Dispositivos activos</h2>
        {sessionError ? <p role="alert">{sessionError}</p> : sync.sessions.length === 0 ? (
          <p className="text-xs text-[var(--ink-soft)]">No hay otras sesiones activas.</p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {sync.sessions.map((s) => (
              <li key={s.sessionId} className="flex items-center justify-between py-2.5 text-xs">
                <div className="space-y-0.5">
                  <p className="font-medium text-[var(--ink)]">
                    {s.deviceLabel}
                    {s.isCurrent ? ' (este dispositivo)' : ''}
                  </p>
                  <p className="text-[var(--ink-soft)]">
                    Último uso: {new Date(s.lastSeenAt).toLocaleString('es')}
                  </p>
                </div>
                {!s.isCurrent ? (
                  <Button
                    type="button"
                    onClick={() => void sync.revokeSession(s.sessionId)}
                    className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs text-[var(--ink-soft)] hover:text-[var(--danger)]"
                  >
                    Cerrar sesión
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

    </div>
  );
}
