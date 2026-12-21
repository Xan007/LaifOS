import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { detectRuntime } from './detect.ts';
import type { PlatformAdapter } from './types.ts';
import { createWebAdapter } from './web-adapter.ts';

const defaultAdapter = createWebAdapter();
const PlatformContext = createContext<PlatformAdapter>(defaultAdapter);

export function PlatformProvider({
  adapter: override,
  children,
}: {
  adapter?: PlatformAdapter;
  children: ReactNode;
}) {
  const [adapter, setAdapter] = useState<PlatformAdapter | null>(() => override ?? (detectRuntime() === "web" ? createWebAdapter() : null));

  useEffect(() => {
    if (override) {
      setAdapter(override);
      return;
    }
    const runtime = detectRuntime();
    if (runtime === 'desktop') {
      let active = true;
      void import('./desktop-adapter.ts').then(({ createDesktopAdapter }) => {
        if (active) setAdapter(createDesktopAdapter());
      });
      return () => {
        active = false;
      };
    }
    if (runtime === 'android') {
      let active = true;
      void import('./android-adapter.ts').then(({ createAndroidAdapter }) => {
        if (active) setAdapter(createAndroidAdapter());
      });
      return () => {
        active = false;
      };
    }
    setAdapter(createWebAdapter());
  }, [override]);

  if (!adapter) return null;
  return <PlatformContext.Provider value={adapter}>{children}</PlatformContext.Provider>;
}

export function usePlatform(): PlatformAdapter {
  return useContext(PlatformContext);
}
