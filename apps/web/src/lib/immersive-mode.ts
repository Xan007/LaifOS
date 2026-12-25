import { useEffect, useSyncExternalStore } from 'react';

const tokens = new Set<string>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): boolean {
  return tokens.size > 0;
}

export function useImmersiveMode(active: boolean, id: string): void {
  useEffect(() => {
    if (!active) return;
    tokens.add(id);
    notify();
    return () => {
      tokens.delete(id);
      notify();
    };
  }, [active, id]);
}

export function useIsImmersive(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
