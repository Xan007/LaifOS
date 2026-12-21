import type { PlatformCapabilities, PlatformRuntime } from './types.ts';

interface RuntimeWindowProbe {
  __TAURI_INTERNALS__?: unknown;
  __TAURI__?: unknown;
  Capacitor?: {
    getPlatform?: () => string;
    isNativePlatform?: () => boolean;
  };
  PushManager?: unknown;
  Notification?: unknown;
  navigator?: {
    serviceWorker?: unknown;
  };
}

function asProbe(win?: unknown): RuntimeWindowProbe | null {
  if (win && typeof win === 'object') return win as RuntimeWindowProbe;
  if (typeof window !== 'undefined') return window as unknown as RuntimeWindowProbe;
  return null;
}

export function detectRuntime(win?: unknown): PlatformRuntime {
  const probe = asProbe(win);
  if (!probe) return 'web';
  if (probe.__TAURI_INTERNALS__ || probe.__TAURI__) return 'desktop';
  try {
    const bridge = probe.Capacitor;
    if (bridge?.isNativePlatform?.() === true && (bridge.getPlatform?.() ?? 'android') === 'android') return 'android';
  } catch { return 'web'; }
  return 'web';
}

export function buildCapabilities(runtime: PlatformRuntime, win?: unknown): PlatformCapabilities {
  const probe = asProbe(win);
  const webPushSupported = Boolean(
    probe &&
    'PushManager' in probe &&
    'Notification' in probe &&
    probe.navigator &&
    'serviceWorker' in probe.navigator,
  );

  if (runtime === 'desktop') {
    return {
      localNotifications: true,
      webPush: false,
      globalShortcut: true,
      systemTray: true,
      desktopPetOverlay: true,
      homeWidget: false,
      biometricUnlock: true,
      nativeBackButton: false,
    };
  }

  if (runtime === 'android') {
    return {
      localNotifications: true,
      webPush: false,
      globalShortcut: false,
      systemTray: false,
      desktopPetOverlay: false,
      homeWidget: true,
      biometricUnlock: false,
      nativeBackButton: true,
    };
  }

  return {
    localNotifications: false,
    webPush: webPushSupported,
    globalShortcut: false,
    systemTray: false,
    desktopPetOverlay: false,
    homeWidget: false,
    biometricUnlock: false,
    nativeBackButton: false,
  };
}

export type ClientOs = 'windows' | 'android' | 'ios' | 'linux' | 'macos' | 'unknown';
interface ClientInfo {
  userAgentData?: { platform?: string };
  userAgent?: string;
  maxTouchPoints?: number;
}

export function detectClientOs(
  info: ClientInfo = typeof navigator === 'undefined' ? {} : navigator,
): ClientOs {
  for (const value of [info.userAgentData?.platform, info.userAgent]) {
    if (!value) continue;
    if (/android/i.test(value)) return 'android';
    if (/iphone|ipod|ipad|\bios\b/i.test(value)) return 'ios';
    if (/windows|win32/i.test(value)) return 'windows';
    if (/mac/i.test(value)) return (info.maxTouchPoints ?? 0) > 1 ? 'ios' : 'macos';
    if (/linux/i.test(value)) return 'linux';
  }
  return 'unknown';
}
