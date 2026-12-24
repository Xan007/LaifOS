import { useCallback, useEffect, useRef, useState } from 'react';
import { usePlatform } from '@laifos/platform';
import { isRateLimitError, type FolderKind, type RestoreOptions, type RestoreProgress } from '@laifos/core';
import { androidRedirect, authorize, clearPendingOAuthFlow, completeNativeCallback, names, takeCallback } from './oauth';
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
  const [authExpired, setAuthExpired] = useState(false);
  const [grant, setGrant] = useState<Grant>();
  const callback = useRef<ReturnType<typeof takeCallback>>(undefined);
  const launchChecked = useRef(false);
  const active = useRef(true);

  const start = useCallback(
    async (open: () => Promise<Grant>) => {
      const id = ++attempt.current;
      setError('');
      setAuthExpired(false);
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
    } else if ((onboarding || unlocked) && platform.runtime === 'android' && !launchChecked.current) {
      launchChecked.current = true;
      void platform.oauth.consumeLaunchOAuthCallback?.().then(async (launchCallback) => {
        if (!launchCallback || !active.current) return;
        await start(async () => {
          const completed = await completeNativeCallback(launchCallback);
          if (!completed) throw new Error('No se pudo retomar la autorización.');
          return completed.grant;
        });
      });
    }
    if (!onboarding) setGrant(undefined);
    return () => {
      active.current = false;
    };
  }, [onboarding, unlocked, platform, start]);

  async function restore(password: string) {
    if (!grant || controller.current) return;
    const task = new AbortController();
    controller.current = task;
    setProgress({ stage: 'listing' });
    setBusy(true);
    setError('');
    setAuthExpired(false);
    const providerName = names[grant.provider];
    try {
      await link(grant, password, { signal: task.signal, onProgress: setProgress });
      setGrant(undefined);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (task.signal.aborted) {
        setError('Descarga cancelada. Puedes volver a intentarlo.');
      } else if (err instanceof Error && 'code' in err && err.code === 'INVALID_PASSWORD') {
        setError('La contraseña maestra no coincide con esta bóveda.');
      } else if (isRateLimitError(err)) {
        setError(`${providerName} pidió esperar un momento. Pulsa Reintentar para continuar.`);
      } else if (
        (err instanceof Error && 'status' in err && err.status === 401) ||
        message.includes('Vuelve a conectar') ||
        message.includes('caducó')
      ) {
        setAuthExpired(true);
        setError(`La sesión de ${providerName} caducó. Vuelve a conectar tu cuenta.`);
      } else if (message.includes('No encontramos una bóveda')) {
        setError(`No encontramos una bóveda en este ${providerName}.`);
      } else if (
        (err instanceof DOMException && err.name === 'TimeoutError') ||
        err instanceof TypeError
      ) {
        setError('La conexión con la nube se interrumpió. Revisa tu red e inténtalo de nuevo.');
      } else {
        setError('No se pudo abrir la bóveda. Comprueba la cuenta, la contraseña y la conexión.');
      }
    } finally {
      controller.current = null;
      setProgress(undefined);
      setBusy(false);
    }
  }

  const cancelPending = useCallback(() => {
    clearPendingOAuthFlow();
    cancel();
  }, [cancel]);

  return {
    progress,
    authExpired,
    stopRestore: () => {
      if (progress?.stage !== 'saving') controller.current?.abort();
    },
    cancelPending,
    busy,
    error,
    restoring: grant?.provider,
    connect: (provider: FolderKind) => {
      const id = attempt.current + 1;
      return start(() =>
        platform.runtime !== 'web'
          ? authorize(provider, {
              redirectUri: desktop ? 'http://127.0.0.1:48291/oauth/callback' : androidRedirect(provider),
              context: onboarding ? 'restore_vault' : 'connect',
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
      clearPendingOAuthFlow();
      cancel();
      setGrant(undefined);
      setError('');
      setAuthExpired(false);
    },
    restore,
  };
}
