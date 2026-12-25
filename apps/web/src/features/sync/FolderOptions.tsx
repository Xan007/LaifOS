import type { RemoteFolderStats, RestoreProgress } from '@laifos/core';
import { CancelAuthorization } from './CancelAuthorization';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Controls';
import { RestoreProgressBar } from '../../components/ui/RestoreProgressBar';
import { useVaultSyncState } from '../vault/VaultSyncContext';
import { PasswordField } from '../vault/screens/PasswordField';
import { ids, names } from './oauth';

export function FolderOptions({ restore = false }: { restore?: boolean }) {
  const { access } = useVaultSyncState();

  return (
    <div className={restore ? 'space-y-3' : 'divide-y divide-[var(--line)]'}>
      {(['dropbox', 'gdrive'] as const).map(provider => (
        <div key={provider} className={restore ? 'space-y-1' : 'flex flex-wrap items-center justify-between gap-3 py-5'}>
          {!restore && <div className="space-y-1">
            <h3 className="text-sm font-semibold">{names[provider]}</h3>
            <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
              {provider === 'dropbox' ? 'Tu carpeta privada. Recomendado para empezar rápido.'
                : 'Una carpeta oculta en tu cuenta de Google.'}
            </p>
          </div>}
          {ids[provider] ? (
            <Button disabled={access.busy} variant={restore ? 'quiet' : 'primary'}
              className={restore ? 'min-h-11 w-full bg-[var(--bg-inset)]' : 'min-h-11'}
              onClick={() => void access.connect(provider)}>
              {restore ? 'Traer desde ' : 'Conectar con '}{names[provider]}
            </Button>
          ) : (
            <div className="space-y-1">
              {restore && <p className="text-sm font-medium">Traer desde {names[provider]}</p>}
              <p className="text-xs text-[var(--ink-soft)]">Disponible al configurar el acceso de la app</p>
            </div>
          )}
        </div>
      ))}
      {access.busy && <p role="status" className="py-2 text-xs">Conectando…</p>}
      <CancelAuthorization/>
      {access.error && <p role="alert" className="py-2 text-sm text-[var(--danger)]">{access.error}</p>}
    </div>
  );
}

function restoreLabel(progress: RestoreProgress, providerName: string) {
  switch (progress.stage) {
    case 'listing': return `Conectando con ${providerName}…`;
    case 'password': return 'Comprobando tu contraseña…';
    case 'changes': return `Descargando bóveda (${progress.done}/${progress.total} archivos)…`;
    case 'assets': return `Descargando adjuntos (${progress.done}/${progress.total})…`;
    case 'checking': return 'Verificando tu bóveda…';
    case 'saving': return 'Abriendo tu diario…';
  }
}

export function FolderRestore() {
  const { access } = useVaultSyncState();
  const [password, setPassword] = useState('');
  if (!access.restoring) return null;
  const provider = access.restoring;
  const providerName = names[provider];
  return (
    <form className="w-full space-y-5" onSubmit={event => {
      event.preventDefault();
      if (password && !access.busy) void access.restore(password);
    }}>
      <div className="space-y-1">
        <h1 className="text-[24px] font-semibold tracking-[-0.03em] text-[var(--ink)]">
          Traer desde {providerName}
        </h1>
        <p className="text-sm text-[var(--ink-soft)]">
          Tu contraseña abre la copia cifrada aquí, en este dispositivo
        </p>
      </div>
      <PasswordField id="folder-password" label="Contraseña maestra" autoComplete="current-password"
        placeholder="Tu contraseña" value={password} onChange={setPassword} disabled={access.busy} />
      {access.error && <p role="alert" className="text-xs font-medium text-[var(--danger)]">{access.error}</p>}
      <div className="flex flex-col gap-2">
        {access.authExpired ? (
          <Button variant="primary" type="button" disabled={access.busy}
            onClick={() => void access.connect(provider)}
            className="h-12 w-full rounded-[14px] text-[15px]">
            Reconectar {providerName}
          </Button>
        ) : (
          <Button variant="primary" type="submit" disabled={access.busy || !password} aria-busy={access.busy}
            className="h-12 w-full rounded-[14px] text-[15px]">
            {access.busy ? 'Abriendo…' : access.error ? 'Reintentar' : 'Abrir mi bóveda'}
          </Button>
        )}
        {access.progress && (
          <RestoreProgressBar
            done={'done' in access.progress ? access.progress.done : undefined}
            total={'total' in access.progress ? access.progress.total : undefined}
            label={restoreLabel(access.progress, providerName)}
          />
        )}
        <Button variant="quiet" type="button" disabled={access.busy && (!access.progress || access.progress.stage === 'saving')}
          onClick={access.busy ? access.stopRestore : access.cancel} className="min-h-11">
          {access.busy ? 'Cancelar' : 'Volver'}
        </Button>
      </div>
    </form>
  );
}

export function FolderStatus({ now }: { now: number }) {
  const sync = useVaultSyncState();
  const { folder, access } = sync;
  const [stats, setStats] = useState<RemoteFolderStats | null>(null);
  const [compacting, setCompacting] = useState(false);
  const [compactMessage, setCompactMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!folder) return;
    let active = true;
    void sync
      .countRemoteFiles()
      .then((res) => {
        if (active) setStats(res);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [folder?.provider, folder?.lastSyncedAt, sync.countRemoteFiles]);

  if (!folder) return null;
  const name = names[folder.provider];
  const elapsed = folder.lastSyncedAt ? Math.max(0, Math.floor((now - Date.parse(folder.lastSyncedAt)) / 60000)) : 0;
  const busy = sync.syncStatus === 'syncing' || access.busy || compacting;
  const error = access.error || sync.syncError;
  const waitSeconds = sync.rateLimitUntil ? Math.max(0, Math.ceil((sync.rateLimitUntil - now) / 1000)) : 0;

  const handleCompact = async () => {
    setCompacting(true);
    setCompactMessage(null);
    try {
      const result = await sync.compactCloudFolder();
      const next = await sync.countRemoteFiles().catch(() => null);
      if (next) setStats(next);
      const remaining = next?.syncFiles ?? result.remainingSyncFiles ?? 1;
      setCompactMessage(
        result.compacted
          ? `Listo: quedaron ${remaining} ${remaining === 1 ? 'archivo' : 'archivos'} de sincronización.`
          : `Tu carpeta ya está compactada (${remaining} ${remaining === 1 ? 'archivo' : 'archivos'}).`,
      );
    } catch {
      setCompactMessage('No se pudo compactar ahora. Tus archivos siguen intactos.');
    } finally {
      setCompacting(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{folder.lastSyncedAt ? 'Sincronizado' : 'Conectado'} con {name}</h2>
        <p role="status" className="text-sm text-[var(--ink-soft)]">
          {waitSeconds > 0
            ? `Guardado en este equipo, esperando nube (${waitSeconds}s)`
            : folder.lastSyncedAt ? (elapsed ? `Hace ${elapsed} min` : 'Hace un momento') : 'Primera copia pendiente'}
          {sync.pendingCount > 0 && (sync.pendingCount === 1 ? ' — 1 cambio pendiente' : ` — ${sync.pendingCount} cambios pendientes`)}
        </p>
        {stats && (
          <p className="text-xs text-[var(--ink-soft)]">
            {stats.syncFiles} {stats.syncFiles === 1 ? 'archivo' : 'archivos'} de sincronización en {name}
            {stats.blobs > 0 ? ` (${stats.blobs} adjuntos cifrados)` : ''}
          </p>
        )}
      </div>
      {error && <p role="status" className="text-sm text-[var(--ink-soft)]">{error}</p>}
      {compactMessage && <p role="status" className="text-xs text-[var(--ink-soft)]">{compactMessage}</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} variant="primary" className="min-h-11" onClick={() => void sync.syncNow()}>
          {busy && !compacting ? 'Sincronizando…' : 'Sincronizar ahora'}
        </Button>
        <Button disabled={busy} variant="quiet" className="min-h-11 bg-[var(--bg-inset)]" onClick={() => void handleCompact()}>
          {compacting ? 'Compactando…' : 'Compactar nube ahora'}
        </Button>
        <CancelAuthorization/>
        {error && ids[folder.provider] && <Button disabled={busy} variant="quiet"
          onClick={() => void access.connect(folder.provider)}>Reconectar {name}</Button>}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-4">
        <Button disabled={busy} variant="quiet" onClick={() => { access.cancel(); void sync.disconnectCloud(); }}>
          Desconectar
        </Button>
        <p className="text-xs text-[var(--ink-soft)]">Tus datos se quedan en este dispositivo.</p>
      </div>
    </section>
  );
}
