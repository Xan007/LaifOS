import { useCallback, useEffect, useRef, useState } from 'react';
import { usePlatform } from '@laifos/platform';
import type { FolderKind, RestoreOptions, RestoreProgress } from '@laifos/core';
import { androidRedirect, authorize, takeCallback } from './oauth';
import type { Grant } from './SyncOrchestrator';

type Link = (grant: Grant, password?: string, options?: RestoreOptions) => Promise<void>;

export function useFolderAccess(link: Link, unlocked: boolean, onboarding: boolean) {
  const platform = usePlatform();
  const desktop = platform.runtime === 'desktop';
  const [busy, setBusy] = useState(false);
  const attempt = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<RestoreProgress>();
  const cancel = useCallback(() => {
    setBusy(false);
    attempt.current++;
    void platform.oauth.cancelLoopbackOAuth?.().catch(() => undefined);
  }, [platform]);
  useEffect(() => {
    if (platform.runtime === 'web') return;
    window.addEventListener('pagehide', cancel);
    return () => {
      window.removeEventListener('pagehide', cancel);
      cancel();
    };
  }, [platform.runtime, cancel, onboarding, unlocked]);
  const [error, setError] = useState('');
  const [grant, setGrant] = useState<Grant>();
  const callback = useRef<ReturnType<typeof takeCallback>>(undefined);
  const active = useRef(true);

  const start = useCallback(
    async (open: () => Promise<Grant>) => {
      const id = ++attempt.current;
      setError('');
      setBusy(true);
      try {
        const result = await open();
        if (!active.current || id !== attempt.current) return;
        if (onboarding) setGrant(result);
        else if (unlocked) await link(result);
      } catch (err) {
        if (id !== attempt.current) return;
        setError(
          err instanceof Error && !(err instanceof TypeError)
            ? err.message
            : 'No se pudo conectar. Revisa tu conexión y vuelve a intentarlo.',
        );
      } finally {
        if (id === attempt.current) setBusy(false);
      }
    },
    [link, onboarding, unlocked],
  );

  useEffect(() => {
    active.current = true;
    callback.current ??= takeCallback();
    if ((onboarding || unlocked) && callback.current) {
      const finish = callback.current;
      callback.current = undefined;
      void start(finish);
    }
    if (!onboarding) setGrant(undefined);
    return () => {
      active.current = false;
    };
  }, [onboarding, unlocked, start]);

  async function restore(password: string) {
    if (!grant || controller.current) return;
    const task = new AbortController();
    controller.current = task;
    setProgress({ stage: 'listing' });
    setBusy(true);
    setError('');
    try {
      await link(grant, password, { signal: task.signal, onProgress: setProgress });
      setGrant(undefined);
    } catch (error) {
      if (task.signal.aborted) setError('Descarga cancelada. Puedes volver a intentarlo.');
      else if (error instanceof DOMException && error.name === 'TimeoutError')
        setError('La nube tardó demasiado en responder. Revisa tu conexión e inténtalo de nuevo.');
      else if (error instanceof Error && 'code' in error && error.code === 'INVALID_PASSWORD')
        setError('La contraseña maestra no coincide con esta bóveda.');
      else setError('No se pudo abrir la bóveda. Comprueba la cuenta, la contraseña y la conexión.');
    } finally {
      controller.current = null;
      setProgress(undefined);
      setBusy(false);
    }
  }

  return {
    progress,
    stopRestore: () => {
      if (progress?.stage !== 'saving') controller.current?.abort();
    },
    cancelPending: cancel,
    busy,
    error,
    restoring: grant?.provider,
    connect: (provider: FolderKind) => {
      const id = attempt.current + 1;
      return start(() =>
        platform.runtime !== 'web'
          ? authorize(provider, {
              redirectUri: desktop ? 'http://127.0.0.1:48291/oauth/callback' : androidRedirect(provider),
              start: async (url) => {
                if (attempt.current !== id) throw Error();
                const response = await platform.oauth.startLoopbackOAuth(url);
                if (attempt.current !== id) throw Error();
                return response;
              },
            })
          : authorize(provider),
      );
    },
    cancel: () => {
      cancel();
      setGrant(undefined);
      setError('');
    },
    restore,
  };
}
