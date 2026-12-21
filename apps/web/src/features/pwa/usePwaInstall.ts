import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let savedPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function capture(event: Event) {
    if (!('prompt' in event) || typeof event.prompt !== 'function') return;
    event.preventDefault();
    savedPrompt = event as BeforeInstallPromptEvent;
    notify();
}
function clear() {
    savedPrompt = null;
    notify();
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', capture);
  window.addEventListener('appinstalled', clear);
  import.meta.hot?.dispose(() => {
    window.removeEventListener('beforeinstallprompt', capture);
    window.removeEventListener('appinstalled', clear);
  });
}

function isStandalone() {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

function isIosSafari() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
}

export function usePwaInstall() {
  const [installed, setInstalled] = useState(isStandalone);
  const [canPrompt, setCanPrompt] = useState(() => Boolean(savedPrompt));

  useEffect(() => {
    const sync = () => {
      setInstalled(isStandalone());
      setCanPrompt(Boolean(savedPrompt));
    };
    listeners.add(sync);
    const mql = window.matchMedia('(display-mode: standalone)');
    mql.addEventListener('change', sync);
    sync();
    return () => {
      listeners.delete(sync);
      mql.removeEventListener('change', sync);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'ios' | 'manual'> => {
    if (savedPrompt) {
      const promptEvent = savedPrompt;
      savedPrompt = null;
      notify();
      try { await promptEvent.prompt(); return (await promptEvent.userChoice).outcome; } catch { return 'manual'; }
    }
    return isIosSafari() ? 'ios' : 'manual';
  }, []);

  return { installed, canPrompt, install };
}
