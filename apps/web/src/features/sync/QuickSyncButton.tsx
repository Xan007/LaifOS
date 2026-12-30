import { useContext, useEffect, useRef, useState } from 'react';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { Check, RefreshCw } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { VaultSyncContext, type VaultSyncValue } from '../vault/VaultSyncContext';
import { EASE_EDITORIAL } from '../../lib/motion';

const minute = 60_000;
type Sync = Pick<VaultSyncValue, 'provider' | 'syncStatus' | 'syncError' | 'pendingCount' |
  'syncNow' | 'checkRemoteSyncStatus' | 'folder' | 'syncState' | 'rateLimitUntil'>;

export function QuickSyncButton({ desktop = false }: { desktop?: boolean }) {
  const { isDesktop } = useWorkspaceShell();
  const sync = useContext(VaultSyncContext);
  if (desktop !== isDesktop || !sync || sync.provider === 'local') return null;
  return <SyncControl key={sync.provider} sync={sync}/>;
}

export function SyncControl({ sync }: { sync: Sync }) {
  const { syncStatus, pendingCount, checkRemoteSyncStatus, rateLimitUntil } = sync;
  const last = sync.folder?.lastSyncedAt ?? sync.syncState?.lastSyncedAt;
  const [now, tick] = useState(Date.now);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [probe, setProbe] = useState<'idle' | 'remote_newer' | 'error'>('idle');
  const [manual, setManual] = useState(false);
  const [success, setSuccess] = useState(false);
  const lastCheck = useRef(0);
  const busy = useRef(false);
  const reduced = useReducedMotion();
  const syncing = manual || syncStatus === 'syncing';

  useEffect(() => {
    setProbe('idle');
    tick(Date.now());
  }, [last]);

  useEffect(() => {
    let active = true;
    let checking = false;
    const check = (focus: boolean) => {
      const time = Date.now();
      tick(time);
      setOnline(navigator.onLine);
      if (!navigator.onLine || document.hidden || syncing || checking || rateLimitUntil ||
        time - lastCheck.current < (focus ? minute : 15 * minute)) return;
      lastCheck.current = time;
      checking = true;
      void checkRemoteSyncStatus().then(newer => {
        if (active) setProbe(newer ? 'remote_newer' : 'idle');
      }).catch(() => {
        if (active) setProbe('error');
      }).finally(() => { checking = false; });
    };
    const focus = () => check(true);
    const timer = window.setInterval(() => check(false), minute);
    window.addEventListener('focus', focus);
    window.addEventListener('online', focus);
    window.addEventListener('offline', focus);
    document.addEventListener('visibilitychange', focus);
    check(false);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', focus);
      window.removeEventListener('online', focus);
      window.removeEventListener('offline', focus);
      document.removeEventListener('visibilitychange', focus);
    };
  }, [checkRemoteSyncStatus, syncing, last, rateLimitUntil]);

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => setSuccess(false), 1500);
    return () => clearTimeout(timer);
  }, [success]);

  async function run() {
    if (busy.current || syncing || !online) return;
    busy.current = true;
    setManual(true);
    setSuccess(false);
    setProbe('idle');
    try {
      if (await sync.syncNow()) setSuccess(true);
      else setProbe('error');
    } catch {
      setProbe('error');
    } finally {
      busy.current = false;
      setManual(false);
    }
  }

  const minutes = last ? Math.max(0, Math.floor((now - Date.parse(last)) / minute)) : Infinity;
  const age = minutes < 1 ? 'ahora' : minutes < 60 ? `hace ${minutes} min` : `hace ${Math.floor(minutes / 60)} h`;
  const state = !online ? 'offline' : syncing ? 'syncing'
    : syncStatus === 'error' || sync.syncError || rateLimitUntil || probe === 'error' ? 'error'
    : probe === 'remote_newer' ? probe : pendingCount ? 'local_pending' : minutes >= 15 ? 'stale' : 'synced';
  const labels = {
    offline: 'Sin conexión',
    syncing: 'Sincronizando…',
    error: 'Reintentar sincronización',
    remote_newer: 'Actualizar desde la nube',
    stale: last ? `Última sincronización ${age}` : 'Sincronizar por primera vez',
    local_pending: 'Cambios locales pendientes',
    synced: `Sincronizado ${age}`,
  };
  const warning = state === 'error' || state === 'offline';
  const Icon = success && state === 'synced' ? Check : RefreshCw;
  return (
    <button type="button" title={labels[state]} aria-label={labels[state]} data-sync={state}
      disabled={syncing || !online} onClick={run}
      className="relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] disabled:cursor-default md:size-8"
      style={warning ? { color: 'oklch(66% .14 68)' } : undefined}>
      <Icon size={16} className={state === 'syncing' ? 'motion-safe:animate-spin' : ''}/>
      {['remote_newer', 'stale', 'local_pending'].includes(state) &&
        <motion.span key={state} className="absolute top-1 right-1 size-1.5 rounded-full"
          style={{ background: state === 'local_pending' ? 'var(--ink-soft)' : 'var(--accent)' }}
          initial={{ scale: 1 }} animate={reduced ? {} : { scale: [1, 1.6, 1] }}
          transition={{ duration: .45, ease: EASE_EDITORIAL }}/>}
    </button>
  );
}
