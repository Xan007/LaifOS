import { buildCapabilities } from './detect.ts';
import type { HomeWidgetPayload, PlatformAdapter, PlatformAppAction, SharedTextPayload } from './types.ts';
import { androidOAuth } from './android-oauth.ts';
export { ANDROID_OAUTH_REDIRECT_URI, parseOAuthCallbackUrl } from './android-oauth.ts';
import { androidReminders } from './android-reminders.ts';
export { computeInactivityTriggerDate } from './android-reminders.ts';
import { subscribeAndroidSharedText, type AndroidShareBridge } from './android-share.ts';
export type { AndroidShareBridge } from './android-share.ts';
import { sanitizeHomeWidgetPayload } from './android-widget.ts';
export { sanitizeHomeWidgetPayload } from './android-widget.ts';
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
export interface ListenerHandle {
  remove(): Promise<void>;
}
export interface AndroidAppBridge {
  addListener(
    eventName: 'backButton',
    listenerFunc: (event: { canGoBack: boolean }) => void,
  ): Promise<ListenerHandle>;
  addListener(
    eventName: 'appUrlOpen',
    listenerFunc: (event: { url: string }) => void,
  ): Promise<ListenerHandle>;
  minimizeApp(): Promise<void>;
  getLaunchUrl(): Promise<{ url?: string } | undefined>;
}
export interface AndroidBrowserBridge {
  open(options: { url: string }): Promise<void>;
  close(): Promise<void>;
  addListener(eventName: 'browserFinished', listenerFunc: () => void): Promise<ListenerHandle>;
}
export interface AndroidNotificationItem {
  id: number;
  title: string;
  body: string;
  channelId?: string;
  extra?: Record<string, string>;
  schedule: {
    at?: Date;
    repeats?: boolean;
    on?: { hour: number; minute: number };
    allowWhileIdle?: boolean;
  };
}
export interface AndroidLocalNotificationsBridge {
  checkPermissions(): Promise<{ display: string }>;
  requestPermissions(): Promise<{ display: string }>;
  createChannel(channel: { id: string; name: string; description: string; importance: 3 | 4; visibility?: 0; vibration?: boolean }): Promise<void>;
  schedule(options: { notifications: AndroidNotificationItem[] }): Promise<unknown>;
  cancel(options: { notifications: { id: number }[] }): Promise<unknown>;
  addListener(
    eventName: 'localNotificationActionPerformed',
    listenerFunc: (event: { actionId?: string; notification: { extra?: Record<string, unknown> } }) => void,
  ): Promise<ListenerHandle>;
}
export interface AndroidStatusBarBridge {
  setOverlaysWebView(options: { overlay: boolean }): Promise<void>;
  setBackgroundColor(options: { color: string }): Promise<void>;
  setStyle(options: { style: 'DARK' | 'LIGHT' }): Promise<void>;
}
export interface AndroidKeyboardBridge {
  setStyle(options: { style: 'DARK' | 'LIGHT' }): Promise<void>;
}
export interface LaifosWidgetBridge {
  updateSession?(data: {step:number;steps:number;circuit:boolean}): Promise<void>;
  updateSnapshot(payload: HomeWidgetPayload): Promise<void>;
  clearSnapshot(): Promise<void>;
}
export interface AndroidKeepAwakeBridge { keepAwake(): Promise<void>; allowSleep(): Promise<void>; }
export interface AndroidBridgeDeps {
  loadApp: () => Promise<AndroidAppBridge>;
  loadBrowser: () => Promise<AndroidBrowserBridge>;
  loadNotifications: () => Promise<AndroidLocalNotificationsBridge>;
  loadBars?: () => Promise<{ applyTheme(options: { theme: 'dark' | 'light' }): Promise<void> }>;
  loadStatusBar: () => Promise<AndroidStatusBarBridge>;
  loadKeyboard: () => Promise<AndroidKeyboardBridge>;
  loadWidgetPlugin: () => Promise<LaifosWidgetBridge>;
  loadSharePlugin?: () => Promise<AndroidShareBridge>;
  loadKeepAwake?: () => Promise<AndroidKeepAwakeBridge>;
  now: () => Date;
}
// Capacitor proxies turn unknown properties into native calls. Promise resolution probes "then".
function pluginValue<T extends object>(plugin: T): T {
  return new Proxy(plugin, {
    get: (target, key) => (key === 'then' ? undefined : Reflect.get(target, key)),
  });
}
let widgetPlugin: LaifosWidgetBridge | undefined;
const defaultDeps: AndroidBridgeDeps = {
  loadBars: async () => {
    const { registerPlugin } = await import('@capacitor/core');
    return pluginValue(
      registerPlugin<{ applyTheme(options: { theme: 'dark' | 'light' }): Promise<void> }>('LaifosSystemBars'),
    );
  },
  loadApp: async () => pluginValue((await import('@capacitor/app')).App),
  loadBrowser: async () => pluginValue((await import('@capacitor/browser')).Browser),
  loadNotifications: async () =>
    pluginValue((await import('@capacitor/local-notifications')).LocalNotifications),
  loadStatusBar: async () =>
    pluginValue((await import('@capacitor/status-bar')).StatusBar) as unknown as AndroidStatusBarBridge,
  loadKeyboard: async () =>
    pluginValue((await import('@capacitor/keyboard')).Keyboard) as unknown as AndroidKeyboardBridge,
  loadWidgetPlugin: async () => {
    const { registerPlugin } = await import('@capacitor/core');
    return widgetPlugin ??= pluginValue(registerPlugin<LaifosWidgetBridge>('LaifosWidgetBridge'));
  },
  loadSharePlugin: async () => {
    const { registerPlugin } = await import('@capacitor/core');
    return pluginValue(registerPlugin<AndroidShareBridge>('ShareReceiver'));
  },
  loadKeepAwake: async () => {
    const { registerPlugin } = await import('@capacitor/core');
    return pluginValue(registerPlugin<AndroidKeepAwakeBridge>('LaifosKeepAwake'));
  },
  now: () => new Date(),
};
export function parseAppActionUrl(rawUrl: string): PlatformAppAction | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== 'laifos:' ||
    parsed.host !== 'open' ||
    parsed.username ||
    parsed.password ||
    parsed.pathname ||
    parsed.hash ||
    Array.from(parsed.searchParams.keys()).length !== 1
  ) {
    return null;
  }
  const tab = parsed.searchParams.get('tab');
  if (tab === 'morning' || tab === 'hoy' || tab === 'arboles' || tab === 'entreno' || tab === 'active-workout') return tab;
  const action = parsed.searchParams.get('action');
  if (action === 'ugly-entry' || action === 'gentle-return') {
    return action;
  }
  return null;
}
export function createAndroidAdapter(overrides?: Partial<AndroidBridgeDeps>): PlatformAdapter {
  const deps: AndroidBridgeDeps = { ...defaultDeps, ...overrides };
  let widgetQueue = Promise.resolve();
  function widgetUpdate(fn: (widget: LaifosWidgetBridge) => Promise<void>) {
    const next = widgetQueue.then(() => deps.loadWidgetPlugin()).then(fn);
    widgetQueue = next.catch(() => undefined);
    return next;
  }
  return {
    runtime: 'android',
    updates: {
      async check() {
        const { registerPlugin } = await import('@capacitor/core');
        const plugin = registerPlugin<{ check(): Promise<{ version?: string }> }>('LaifosUpdates');
        return (await plugin.check()).version ?? null;
      },
      async install(version) {
        const { registerPlugin } = await import('@capacitor/core');
        const plugin = registerPlugin<{ install(options: {version: string}): Promise<{ permission?: boolean; applied?: boolean } | undefined> }>('LaifosUpdates');
        const res = await plugin.install({ version });
        if (res?.applied) return undefined;
        return res?.permission ? 'permission' : 'installer';
      },
    },
    capabilities: buildCapabilities('android'),
    notifications: androidReminders(deps),
    oauth: androidOAuth(deps),
    windowControl: {
      async minimizeToTray() { /* Safe no-op on Android. */ },
      async setMinimizeOnClose() { /* Safe no-op on Android. */ },
      async toggleDesktopPetOverlay() { /* Safe no-op on Android. */ },
      onQuickEntryShortcut() { return () => undefined; },
      async syncDesktopPetVisual() { /* Safe no-op on Android. */ },
      async sendDesktopPetReaction() { /* Safe no-op on Android. */ },
      async clearDesktopPetSession() { /* Safe no-op on Android. */ },
      onDesktopPetVisual() { return () => undefined; },
      onDesktopPetReaction() { return () => undefined; },
      onNativeBack(handler: () => boolean) {
        let disposed = false;
        let handle: ListenerHandle | null = null;
        void deps
          .loadApp()
          .then((app) =>
            app
              .addListener('backButton', () => {
                if (disposed) return;
                if (!handler()) void app.minimizeApp().catch(() => undefined);
              })
              .then((h) => {
                if (disposed) void h.remove().catch(() => undefined);
                else handle = h;
              }),
          )
          .catch(() => undefined);
        return () => {
          disposed = true;
          void handle?.remove().catch(() => undefined);
        };
      },
      onAppAction(listener: (action: PlatformAppAction) => void) {
        let disposed = false;
        let urlHandle: ListenerHandle | null = null;
        let notifHandle: ListenerHandle | null = null;
        void deps
          .loadApp()
          .then(async (app) => {
            // BridgeActivity forwards the launch intent through retained appUrlOpen as well.
            if (disposed) return;
            const h = await app.addListener('appUrlOpen', ({ url }) => {
              if (disposed) return;
              const action = parseAppActionUrl(url);
              if (action) listener(action);
            });
            if (disposed) void h.remove().catch(() => undefined);
            else urlHandle = h;
          })
          .catch(() => undefined);
        void deps
          .loadNotifications()
          .then(async (notifications) => {
            if (disposed) return;
            const h = await notifications.addListener('localNotificationActionPerformed', (event) => {
              if (disposed) return;
              const target = event.notification?.extra?.action;
              if (event.actionId === 'rest-day' && target === 'hoy') listener('rest-day');
              else if ((event.actionId === 'tap' || event.actionId === 'today') &&
                (target === 'morning' || target === 'hoy' || target === 'pending' || target === 'active-workout')) listener(target);
              else if (event.actionId === 'tap' && event.notification?.extra?.action === 'gentle-return')
                listener('gentle-return');
            });
            if (disposed) void h.remove().catch(() => undefined);
            else notifHandle = h;
          })
          .catch(() => undefined);
        return () => {
          disposed = true;
          void urlHandle?.remove().catch(() => undefined);
          void notifHandle?.remove().catch(() => undefined);
        };
      },
      onSharedText(listener: (payload: SharedTextPayload) => void) {
        return subscribeAndroidSharedText(deps.loadSharePlugin, listener);
      },
      async syncSystemBars(theme: 'dark' | 'light', backgroundHex: string) {
        if (deps.loadBars) {
          try {
            await (await deps.loadBars()).applyTheme({ theme });
            return;
          } catch {
            /* Older native build. */
          }
        }
        const style = theme === 'dark' ? 'DARK' : 'LIGHT';
        try {
          const statusBar = await deps.loadStatusBar();
          await statusBar.setOverlaysWebView({ overlay: false });
          if (HEX_COLOR_RE.test(backgroundHex)) {
            await statusBar.setBackgroundColor({ color: backgroundHex });
          }
          await statusBar.setStyle({ style });
        } catch {
          // Ignore on unsupported WebView versions.
        }
        try {
          const keyboard = await deps.loadKeyboard();
          await keyboard.setStyle({ style });
        } catch {
          // Ignore on unsupported WebView versions.
        }
      },
    },
    homeWidget: {
      async syncSession(data) { await widgetUpdate(async widget => widget.updateSession?.(data)); },
      async syncHomeWidget(payload: HomeWidgetPayload) {
        const clean = sanitizeHomeWidgetPayload(payload);
        await widgetUpdate((widget) => widget.updateSnapshot(clean));
      },
      async clearHomeWidget() { await widgetUpdate((widget) => widget.clearSnapshot()); },
    },
    screenWake: {
      async keepAwake() { await (await deps.loadKeepAwake?.())?.keepAwake().catch(() => undefined); },
      async allowSleep() { await (await deps.loadKeepAwake?.())?.allowSleep().catch(() => undefined); },
    },
  };
}
