import { describe, expect, it } from 'vitest';
import { detectClientOs, buildCapabilities, createWebAdapter, detectRuntime } from '../src/index.ts';

describe('@laifos/platform runtime detection and capabilities', () => {
  it('detects web runtime by default', () => {
    expect(detectRuntime({})).toBe('web');
  });

  it('detects desktop runtime when Tauri globals are present', () => {
    expect(detectRuntime({ __TAURI_INTERNALS__: {} })).toBe('desktop');
    expect(detectRuntime({ __TAURI__: {} })).toBe('desktop');
  });

  it('detects android runtime when Capacitor native platform is active', () => {
    expect(
      detectRuntime({
        Capacitor: { isNativePlatform: () => true },
      }),
    ).toBe('android');
  });

  it('returns the expected capability matrix per runtime', () => {
    const webCaps = buildCapabilities('web', {
      PushManager: {},
      Notification: {},
      navigator: { serviceWorker: {} },
    });
    expect(webCaps.webPush).toBe(true);
    expect(webCaps.localNotifications).toBe(false);
    expect(webCaps.desktopPetOverlay).toBe(false);
    expect(webCaps.homeWidget).toBe(false);

    const desktopCaps = buildCapabilities('desktop');
    expect(desktopCaps.localNotifications).toBe(true);
    expect(desktopCaps.webPush).toBe(false);
    expect(desktopCaps.globalShortcut).toBe(true);
    expect(desktopCaps.systemTray).toBe(true);
    expect(desktopCaps.desktopPetOverlay).toBe(true);
    expect(desktopCaps.homeWidget).toBe(false);

    const androidCaps = buildCapabilities('android');
    expect(androidCaps.localNotifications).toBe(true);
    expect(androidCaps.homeWidget).toBe(true);
    expect(androidCaps.nativeBackButton).toBe(true);
    expect(androidCaps.desktopPetOverlay).toBe(false);
  });

  it('provides safe web fallbacks for native-only APIs', async () => {
    const adapter = createWebAdapter({});
    await expect(
      adapter.notifications.scheduleLocalReminder({
        enabled: true,
        mode: 'daily',
        preferredHour: 20,
        inactivityDays: 3,
        customMessage: 'Hola',
      }),
    ).rejects.toThrow('LOCAL_NOTIFICATIONS_UNSUPPORTED');
    await expect(adapter.notifications.sendLocalTest('Hola')).rejects.toThrow(
      'LOCAL_NOTIFICATIONS_UNSUPPORTED',
    );
    await expect(adapter.oauth.startLoopbackOAuth('https://example.com/auth')).rejects.toThrow(
      'LOOPBACK_OAUTH_UNSUPPORTED',
    );
    await expect(adapter.notifications.cancelLocalReminder()).resolves.toBeUndefined();
    await expect(adapter.windowControl.minimizeToTray()).resolves.toBeUndefined();
    await expect(adapter.windowControl.toggleDesktopPetOverlay(true)).resolves.toBeUndefined();
    const unlisten = adapter.windowControl.onQuickEntryShortcut(() => undefined);
    expect(typeof unlisten).toBe('function');
    unlisten();
  });
});

describe('client OS', () => {
  it('uses client hints before UA and handles mobile overlaps', () => {
    expect(detectClientOs({userAgentData:{platform:'Android'},userAgent:'Linux'})).toBe('android');
    expect(detectClientOs({userAgent:'iPhone like Mac OS X'})).toBe('ios');
    expect(detectClientOs({userAgent:'Macintosh',maxTouchPoints:5})).toBe('ios');
    expect(detectClientOs({userAgent:'Macintosh'})).toBe('macos');
    expect(detectClientOs({userAgent:'Windows NT'})).toBe('windows');
    expect(detectClientOs({userAgent:'Linux'})).toBe('linux');
    expect(detectClientOs({})).toBe('unknown');
  });
});

it('does not assume a mobile browser is a native runtime',()=>{
 expect(detectRuntime({navigator:{userAgent:'Android Chrome'},Capacitor:{isNativePlatform:()=>false}})).toBe('web');
 expect(detectRuntime({Capacitor:{isNativePlatform:()=>true,getPlatform:()=>'ios'}})).toBe('web');
 expect(buildCapabilities('android').biometricUnlock).toBe(false);
});
