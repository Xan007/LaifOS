import { describe, expect, it, vi } from 'vitest';
import {
  ANDROID_OAUTH_REDIRECT_URI,
  computeInactivityTriggerDate,
  createAndroidAdapter,
  parseAppActionUrl,
  parseOAuthCallbackUrl,
  sanitizeHomeWidgetPayload,
  type AndroidAppBridge,
  type AndroidBridgeDeps,
  type AndroidBrowserBridge,
  type AndroidLocalNotificationsBridge,
  type AndroidNotificationItem,
  type LaifosWidgetBridge,
} from '../src/android-adapter.ts';
import type { HomeWidgetPayload } from '../src/types.ts';

const relay = 'https://example.invalid/api/v1/oauth/android/callback';
const authUrl =
  'https://www.dropbox.com/oauth2/authorize?' +
  new URLSearchParams({
    redirect_uri: relay,
    state: 'test-state',
    code_challenge: 'challenge',
    code_challenge_method: 'S256',
    response_type: 'code',
  });
function createMockDeps() {
  const scheduled: AndroidNotificationItem[] = [];
  const cancelled: number[] = [];
  const listeners = new Map<string, (payload: unknown) => void>();

  const app: AndroidAppBridge = {
    addListener: (async (eventName: string, fn: (event: unknown) => void) => {
      listeners.set(`app:${eventName}`, fn);
      return { remove: async () => void listeners.delete(`app:${eventName}`) };
    }) as AndroidAppBridge['addListener'],
    minimizeApp: vi.fn(async () => undefined),
    getLaunchUrl: vi.fn(async () => undefined),
  };

  const browser: AndroidBrowserBridge = {
    open: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
    async addListener(eventName: string, fn: () => void) {
      listeners.set(`browser:${eventName}`, fn);
      return { remove: async () => void listeners.delete(`browser:${eventName}`) };
    },
  };

  const notifications: AndroidLocalNotificationsBridge = {
    checkPermissions: vi.fn(async () => ({ display: 'granted' })),
    requestPermissions: vi.fn(async () => ({ display: 'granted' })),
    createChannel: vi.fn(async () => undefined),
    schedule: vi.fn(async ({ notifications: items }) => {
      scheduled.push(...items);
    }),
    cancel: vi.fn(async ({ notifications: items }: { notifications: { id: number }[] }) => {
      cancelled.push(...items.map((i) => i.id));
    }),
    addListener: (async (eventName: string, fn: (event: unknown) => void) => {
      listeners.set(`notif:${eventName}`, fn);
      return { remove: async () => void listeners.delete(`notif:${eventName}`) };
    }) as AndroidLocalNotificationsBridge['addListener'],
  };

  const widget: LaifosWidgetBridge = {
    updateSnapshot: vi.fn(async () => undefined),
    clearSnapshot: vi.fn(async () => undefined),
  };

  const deps: AndroidBridgeDeps = {
    loadApp: async () => app,
    loadBrowser: async () => browser,
    loadNotifications: async () => notifications,
    loadStatusBar: async () => ({
      setOverlaysWebView: vi.fn(async () => undefined),
      setBackgroundColor: vi.fn(async () => undefined),
      setStyle: vi.fn(async () => undefined),
    }),
    loadKeyboard: async () => ({
      setStyle: vi.fn(async () => undefined),
    }),
    loadWidgetPlugin: async () => widget,
    now: () => new Date(2026, 11, 21, 13, 0, 0, 0),
  };

  return { deps, app, browser, notifications, widget, scheduled, cancelled, listeners };
}

describe('@laifos/platform android adapter', () => {
  it('computes inactivity trigger date and schedules/reschedules offline reminders', async () => {
    const mock = createMockDeps();
    const adapter = createAndroidAdapter(mock.deps);

    const trigger = computeInactivityTriggerDate(mock.deps.now(), 3, 20);
    expect(trigger.getDate()).toBe(24);
    expect(trigger.getHours()).toBe(20);
    expect(trigger.getMinutes()).toBe(0);

    await adapter.notifications.scheduleLocalReminder({
      enabled: true,
      mode: 'inactivity',
      preferredHour: 20,
      inactivityDays: 3,
      customMessage: 'Sin afán.',
    });
    expect(mock.cancelled).toEqual([4101, 4102]);
    expect(mock.scheduled).toHaveLength(1);
    expect(mock.scheduled[0]?.id).toBe(4102);
    expect(mock.scheduled[0]?.extra?.action).toBe('gentle-return');

    await adapter.notifications.scheduleLocalReminder({
      enabled: true,
      mode: 'both',
      preferredHour: 19,
      inactivityDays: 5,
      customMessage: 'Hola.',
    });
    expect(mock.scheduled.slice(-2).map((n) => n.id)).toEqual([4101, 4102]);
  });

  it('handles native backButton and only minimizes when handler returns false', async () => {
    const mock = createMockDeps();
    const adapter = createAndroidAdapter(mock.deps);
    let shouldConsume = true;
    const stop = adapter.windowControl.onNativeBack(() => shouldConsume);
    await Promise.resolve();
    await Promise.resolve();

    mock.listeners.get('app:backButton')?.({ canGoBack: false });
    expect(mock.app.minimizeApp).not.toHaveBeenCalled();

    shouldConsume = false;
    mock.listeners.get('app:backButton')?.({ canGoBack: false });
    expect(mock.app.minimizeApp).toHaveBeenCalledTimes(1);
    stop();
  });

  it('parses OAuth deep link callbacks and closes Custom Tab browser', async () => {
    expect(parseOAuthCallbackUrl('laifos://oauth/callback?code=abc&state=xyz')).toEqual({
      code: 'abc',
      state: 'xyz',
      redirectUri: ANDROID_OAUTH_REDIRECT_URI,
    });
    expect(parseOAuthCallbackUrl('laifos://open?action=ugly-entry')).toBeNull();
    expect(() => parseOAuthCallbackUrl('laifos://oauth/callback?error=access_denied')).toThrow(
      'La autorización no se completó.',
    );

    const mock = createMockDeps();
    const adapter = createAndroidAdapter(mock.deps);
    const pending = adapter.oauth.startLoopbackOAuth(authUrl);
    await Promise.resolve();
    await Promise.resolve();
    mock.listeners.get('app:appUrlOpen')?.({
      url: 'laifos://oauth/callback?code=test-code&state=test-state',
    });
    const result = await pending;
    expect(mock.listeners.size).toBe(0);
    expect(result).toEqual({
      code: 'test-code',
      state: 'test-state',
      redirectUri: relay,
    });
    expect(mock.browser.close).toHaveBeenCalledTimes(1);
  });

  it('parses widget and notification app actions', () => {
    expect(parseAppActionUrl('laifos://open?tab=morning')).toBe('morning');
    expect(parseAppActionUrl('laifos://open?action=ugly-entry')).toBe('ugly-entry');
    expect(parseAppActionUrl('laifos://open?action=gentle-return')).toBe('gentle-return');
    expect(parseAppActionUrl('laifos://open?action=unknown')).toBeNull();
  });

  it('sanitizes home widget payload to prevent leaking sensitive keys', async () => {
    const mock = createMockDeps();
    const adapter = createAndroidAdapter(mock.deps);
    const unsafePayload = {
      phrase: '  Ir despacio también cuenta  ',
      entityName: 'Mote',
      entityPreviewPngBase64: 'data:image/png;base64,iVBORw0KGgo=',
      accentHex: '#8d9bb8',
      theme: 'dark',
      journalEntries: ['SECRET'],
      masterKey: 'DO_NOT_LEAK',
      thoughts: 'private',
    } as HomeWidgetPayload;

    const clean = sanitizeHomeWidgetPayload(unsafePayload);
    expect(clean).toEqual({ theme: 'dark', accentHex: '#8d9bb8', total: 0, done: 0, exercises: 0, rest: false, discrete: true });
    await adapter.homeWidget.syncHomeWidget(unsafePayload);
    expect(mock.widget.updateSnapshot).toHaveBeenCalledWith(clean);
    await adapter.homeWidget.clearHomeWidget();
    expect(mock.widget.clearSnapshot).toHaveBeenCalledTimes(1);
  });
});

it('ignores wrong states and lookalike routes and rejects concurrent authorization', async () => {
  const mock = createMockDeps();
  const { oauth } = createAndroidAdapter(mock.deps);
  const result = oauth.startLoopbackOAuth(authUrl);
  await vi.waitFor(() => expect(mock.browser.open).toHaveBeenCalledOnce());
  await expect(oauth.startLoopbackOAuth(authUrl)).rejects.toThrow('en curso');
  for (const url of [
    'laifos://oauth/callback-extra?code=a&state=test-state',
    'laifos://oauth/callback?error=bad&state=wrong',
    'laifos://oauth/callback?code=a&state=wrong&state=test-state',
  ])
    mock.listeners.get('app:appUrlOpen')?.({ url });
  expect(mock.browser.close).not.toHaveBeenCalled();
  const rejected = expect(result).rejects.toThrow('cancelada');
  await oauth.cancelLoopbackOAuth?.();
  await rejected;
  expect(mock.listeners.size).toBe(0);
  await expect(oauth.startLoopbackOAuth('https://example.invalid/')).rejects.toThrow();
});

it.each([true, false])('releases OAuth on tab closure or timeout (closed %s)', async (closed) => {
  vi.useFakeTimers();
  try {
    const mock = createMockDeps();
    const { oauth } = createAndroidAdapter(mock.deps);
    const rejection = expect(oauth.startLoopbackOAuth(authUrl)).rejects.toThrow(
      closed ? 'cancelada' : 'tiempo',
    );
    await vi.advanceTimersByTimeAsync(1);
    if (closed) mock.listeners.get('browser:browserFinished')?.({});
    await vi.advanceTimersByTimeAsync(closed ? 1501 : 300001);
    await rejection;
    expect(mock.listeners.size).toBe(0);
    expect(mock.browser.close).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

it('never asks for permissions during automatic rescheduling', async () => {
  const mock = createMockDeps();
  mock.notifications.checkPermissions = async () => ({ display: 'prompt' });
  const service = createAndroidAdapter(mock.deps).notifications;
  const data = {
    enabled: true,
    mode: 'daily' as const,
    inactivityDays: 3,
    preferredHour: 8,
    customMessage: 'Hola',
  };
  await service.scheduleLocalReminder(data, false);
  expect(mock.notifications.requestPermissions).not.toHaveBeenCalled();
  expect(mock.scheduled).toHaveLength(0);
  await service.scheduleLocalReminder(data);
  expect(mock.notifications.requestPermissions).toHaveBeenCalledOnce();
  expect(mock.notifications.createChannel).toHaveBeenCalledWith(expect.objectContaining({ importance: 3 }));
});

it('handles only valid widget and notification actions until disposal', async () => {
  const mock = createMockDeps();
  const handler = vi.fn();
  const stop = createAndroidAdapter(mock.deps).windowControl.onAppAction(handler);
  await vi.waitFor(() => expect(mock.listeners.size).toBe(2));
  const tap = mock.listeners.get('notif:localNotificationActionPerformed');
  const notification = { extra: { action: 'gentle-return' } };
  tap?.({ actionId: 'dismiss', notification });
  tap?.({ actionId: 'tap', notification });
  mock.listeners.get('app:appUrlOpen')?.({ url: 'laifos://open?action=ugly-entry' });
  stop();
  tap?.({ actionId: 'tap', notification });
  expect(handler.mock.calls).toEqual([['gentle-return'], ['ugly-entry']]);
  expect(mock.listeners.size).toBe(0);
});

it('allows only known tabs and public routine names with explicit consent', () => {
  for (const tab of ['hoy', 'arboles', 'entreno']) expect(parseAppActionUrl('laifos://open?tab=' + tab)).toBe(tab);
  expect(parseAppActionUrl('laifos://open?tab=hoy&tab=entreno')).toBeNull();
  const input = { theme: 'dark' as const, routine: 'Empuje', accentHex: 'wrong', phrase: 'private' };
  expect(sanitizeHomeWidgetPayload(input).routine).toBeUndefined();
  expect(sanitizeHomeWidgetPayload(input).accentHex).toBeUndefined();
  expect(sanitizeHomeWidgetPayload({...input, discrete:false}).routine).toBe('Empuje');
  expect(sanitizeHomeWidgetPayload({...input, discrete:false, routine:'private'}).routine).toBeUndefined();
});

it('captures cold-start getLaunchUrl OAuth callback once and deduplicates by code', async () => {
  const mock = createMockDeps();
  mock.app.getLaunchUrl = vi.fn(async () => ({
    url: 'laifos://oauth/callback?code=cold-code-123&state=cold-state-123',
  }));
  const { oauth } = createAndroidAdapter(mock.deps);
  const first = await oauth.consumeLaunchOAuthCallback?.();
  expect(first).toEqual({
    code: 'cold-code-123',
    state: 'cold-state-123',
    redirectUri: ANDROID_OAUTH_REDIRECT_URI,
  });
  const second = await oauth.consumeLaunchOAuthCallback?.();
  expect(second).toBeNull();
});
