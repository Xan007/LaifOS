import { useCallback, useContext, useEffect, useRef, useState, createContext, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowDownToLine } from 'lucide-react';
import { usePlatform } from '@laifos/platform';
import { Button } from '../../components/ui/Controls';
import { releases } from '../../config/releases';
import { SPRING_TACTILE } from '../../lib/motion';
import { useVault } from '../vault/VaultContext';
import { isWebOtaVersion, newerVersion, snoozed } from './versions';
import { watchWebUpdates, webUpdates } from './webUpdates';

const installed = releases.version ?? '';
const NATIVE_INTERVAL = 30 * 60 * 1000;
const WEB_INTERVAL = 15 * 60 * 1000;
const WEB_SNOOZE_MS = 3 * 60 * 60 * 1000;
const NATIVE_SNOOZE_MS = 24 * 60 * 60 * 1000;
const Updates = createContext<ReturnType<typeof useUpdates> | null>(null);

function useUpdates() {
  const platform = usePlatform();
  const web = platform.runtime === 'web';
  const interval = web ? WEB_INTERVAL : NATIVE_INTERVAL;
  const service = web
    ? (import.meta.env.PROD && 'serviceWorker' in navigator ? webUpdates : null)
    : platform.updates;
  const [version, setVersion] = useState('');
  const [hidden, setHidden] = useState(false);
  const [message, setMessage] = useState('');
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const last = useRef(0);
  const busy = useRef(false);

  const announce = useCallback((next: string, forceShow = false) => {
    setVersion(next);
    setHidden(forceShow ? false : snoozed(next));
    setMessage('');
  }, []);

  const check = useCallback(async (manual = false, failedVersion?: string) => {
    if (!service || busy.current) return;
    if (!manual && (document.hidden || !navigator.onLine || Date.now() - last.current < interval)) return;
    busy.current = true;
    last.current = Date.now();
    setChecking(true);
    if (manual) setMessage('');
    try {
      const next = await service.check();
      if (next && !web && !newerVersion(next, installed)) throw Error('invalid_update');
      if (next) {
        if (next !== failedVersion) announce(next, manual);
      }
      else {
        setVersion('');
        if (manual) setMessage('Ya tienes la última versión.');
      }
    } catch {
      if (manual) setMessage('No se pudo comprobar. Revisa tu conexión.');
      last.current = Date.now() - interval + 60000;
    } finally {
      busy.current = false;
      setChecking(false);
    }
  }, [service, web, interval, announce]);

  useEffect(() => {
    if (!service) return;
    const stop = web ? watchWebUpdates(() => announce('web')) : undefined;
    const refresh = () => { if (!document.hidden) void check(); };
    const first = window.setTimeout(refresh, web ? 1500 : 2500);
    const timer = window.setInterval(refresh, interval);
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      stop?.();
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [service, web, interval, announce, check]);

  function later() {
    setHidden(true);
    const duration = version === 'web' ? WEB_SNOOZE_MS : NATIVE_SNOOZE_MS;
    try { localStorage.setItem('laifos-update-later-' + version, String(Date.now() + duration)); }
    catch { /* The current session still remembers the choice. */ }
  }

  async function install() {
    if (!version || !service || busy.current) return;
    busy.current = true;
    let refresh = false;
    setInstalling(true);
    setMessage('');
    try {
      const result = await service.install(version);
      if (result === 'permission') setMessage('Permite instalar desde LaifOS y vuelve a pulsar Actualizar.');
      if (result === 'installer') setMessage('Confirma la actualización en Android.');
    } catch {
      setMessage('No se pudo actualizar. Vuelve a intentarlo.');
      // A rolling release may have changed between the check and the download.
      refresh = true;
      last.current = 0;
    } finally {
      setInstalling(false);
      busy.current = false;
      if (refresh) void check(false, version);
    }
  }
  return { supported: !!service, version, hidden, checking, installing, message, install, check, later };
}

export function UpdateProvider({ children }: { children: ReactNode }) {
  const state = useUpdates();
  return (
    <Updates.Provider value={state}>
      <div className="contents" inert={state.installing}>{children}</div>
      {state.installing && (
        <div role="status" className="fixed inset-0 z-[200] grid place-content-center bg-[var(--bg-canvas)] text-sm text-[var(--ink)]">
          Preparando la actualización…
        </div>
      )}
    </Updates.Provider>
  );
}

export function UpdateNotice({ settings = false }: { settings?: boolean }) {
  const update = useContext(Updates);
  const vault = useVault();
  const { runtime } = usePlatform();
  const reduced = useReducedMotion();
  const blocked = vault.opening || vault.sync.access.busy || vault.sync.syncStatus === 'syncing';
  const visible = Boolean(
    update?.supported && (settings || (update.version && !update.hidden && !blocked)),
  );
  const available = Boolean(update?.version);
  const webOta = Boolean(update?.version && isWebOtaVersion(update.version));
  const title = available
    ? update?.version === 'web'
      ? 'Hay una nueva versión de LaifOS'
      : webOta
        ? 'Actualización rápida disponible'
        : 'LaifOS ' + update?.version + ' disponible'
    : 'LaifOS' + (installed ? ' ' + installed : '');
  const detail = blocked
    ? 'Espera a que termine la sincronización.'
    : update?.message || (available
      ? runtime === 'web'
        ? 'Pulsa Actualizar para refrescar esta pestaña.'
        : webOta
          ? 'Se aplica al instante sin reinstalar la app.'
          : runtime === 'desktop'
            ? 'La app se reiniciará al terminar.'
            : 'Android te pedirá confirmación.'
      : 'Buscamos actualizaciones al abrir la app.');

  return (
    <AnimatePresence initial={false}>
      {visible && update && (
        <motion.aside
          key={settings ? 'update-settings' : 'update-banner'}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={reduced ? { duration: 0.12 } : SPRING_TACTILE}
          aria-label="Actualizaciones"
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[var(--line)] py-3 text-[var(--ink)]"
        >
          <div role="status" className="flex items-center gap-3 text-left">
            <ArrowDownToLine aria-hidden="true" className="size-5 shrink-0 text-[var(--accent)]" />
            <div>
              <p className="text-sm font-semibold">{title}</p>
              <p className="mt-0.5 text-xs leading-5 text-[var(--ink-soft)]">{detail}</p>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            {!settings && (
              <Button variant="quiet" className="min-h-10" onClick={update.later}>
                Más tarde
              </Button>
            )}
            <Button
              className="min-h-10"
              variant={available ? 'primary' : 'quiet'}
              disabled={blocked || update.checking || update.installing}
              onClick={() => void (available ? update.install() : update.check(true))}
            >
              {available ? 'Actualizar' : update.checking ? 'Buscando…' : 'Buscar actualizaciones'}
            </Button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
