import { buildCapabilities } from './detect.ts';
import { createWebScreenWake } from './web-wake-lock.ts';
import type {
  DesktopPetReactionEvent,
  DesktopPetVisualPayload,
  LocalReminderSchedule,
  OAuthCallbackResult,
  PlatformAdapter,
} from './types.ts';

import { invoke as invokeTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

function listenTauri<T>(eventName: string, handler: (payload: T) => void, ready?: () => void) {
  let disposed = false;
  const registration = listen<T>(eventName, (event) => {
    if (!disposed) handler(event.payload);
  });
  void registration
    .then(() => {
      if (!disposed) ready?.();
    })
    .catch(() => undefined);
  return () => {
    disposed = true;
    void registration.then((stop) => stop()).catch(() => undefined);
  };
}

const errors: Record<string, string> = {
  PortOccupied: 'El puerto de conexión está ocupado. Cierra la otra conexión y vuelve a intentarlo.',
  Busy: 'Ya hay una conexión en curso.',
  Timeout: 'Se agotó el tiempo de conexión. Vuelve a intentarlo.',
  Cancelled: 'Conexión cancelada.',
  Browser: 'No se pudo abrir el navegador.',
};

export function createDesktopAdapter(): PlatformAdapter {
  // Serialize creation and teardown, including a lock during WebView startup.
  let lifecycle = Promise.resolve();
  function queue(command: string, args?: Record<string, unknown>) {
    const next = lifecycle.then(() => invokeTauri<void>(command, args));
    lifecycle = next.catch(() => undefined);
    return next;
  }
  return {
    runtime: 'desktop',
    updates: {
      check: () => invokeTauri<string | null>('check_update'),
      install: version => invokeTauri<void>('install_update', { version }),
    },
    capabilities: buildCapabilities('desktop'),
    notifications: {
      async scheduleLocalReminder(schedule: LocalReminderSchedule) {
        await invokeTauri('schedule_local_reminder', { schedule });
      },
      async cancelLocalReminder() {
        await invokeTauri('cancel_local_reminder');
      },
      async sendLocalTest(message: string) {
        await invokeTauri('send_local_test_notification', { message });
      },
    },
    oauth: {
      cancelLoopbackOAuth: () => invokeTauri<void>('cancel_oauth_loopback'),
      async startLoopbackOAuth(authUrl: string, port?: number): Promise<OAuthCallbackResult> {
        const result = await invokeTauri<{
          code: string;
          state: string;
          redirect_uri: string;
        }>('start_oauth_loopback', { authUrl, port }).catch((reason: unknown) => {
          throw new Error(
            typeof reason === 'string' && Object.hasOwn(errors, reason)
              ? errors[reason]
              : 'No se pudo iniciar la conexión.',
          );
        });
        return {
          code: result.code,
          state: result.state,
          redirectUri: result.redirect_uri,
        };
      },
    },
    windowControl: {
      async minimizeToTray() {
        await invokeTauri('minimize_to_tray');
      },
      async setMinimizeOnClose(enabled: boolean) {
        await invokeTauri('set_minimize_on_close', { enabled });
      },
      async toggleDesktopPetOverlay(visible: boolean) {
        await queue('toggle_desktop_pet', { visible });
      },
      petDom:surfaces=>invokeTauri<void>('pet_dom',{surfaces}),
      petProbes:(probes)=>invokeTauri<void>('pet_probes',{probes}),
      petAction:(id,action)=>invokeTauri<void>('pet_action',{id,action}),
      petHits:(rects,pointerCaptureLock)=>invokeTauri<void>('pet_hitboxes',{hits:{rects,pointerCaptureLock}}),
      petSignal:(name,listener)=>listenTauri('pet:'+name,listener),
      onPetRequest: (listener) => listenTauri('laifos://pet-request', listener),
      onPetReady: (listener) => listenTauri('laifos://pet-ready', listener),
      onQuickEntryShortcut(listener: () => void) {
        return listenTauri<void>('laifos://quick-entry', () => listener());
      },
      async syncDesktopPetVisual(payload: DesktopPetVisualPayload) {
        await invokeTauri('sync_desktop_pet_visual', { payload });
      },
      async sendDesktopPetReaction(event: DesktopPetReactionEvent) {
        await invokeTauri('send_desktop_pet_reaction', { event: event.kind, id:event.id??null });
      },
      async clearDesktopPetSession() {
        await queue('clear_desktop_pet_session');
      },
      onDesktopPetVisual(listener: (payload: DesktopPetVisualPayload | null) => void) {
        const stopVisual = listenTauri<DesktopPetVisualPayload>(
          'laifos://pet-visual',
          (payload) => {
            listener(payload);
          },
          () => void invokeTauri('pet_ready').catch(() => undefined),
        );
        const stopClear = listenTauri<void>('laifos://pet-clear', () => {
          listener(null);
        });
        return () => {
          stopVisual();
          stopClear();
        };
      },
      onDesktopPetReaction(listener: (event: DesktopPetReactionEvent) => void) {
        return listenTauri<[DesktopPetReactionEvent['kind'],string]>('laifos://pet-reaction', ([kind,id]) => {
          listener({kind,id});
        });
      },
      onNativeBack() {
        return () => undefined;
      },
      onAppAction() {
        return () => undefined;
      },
      async syncSystemBars() {
        // Safe no-op on desktop.
      },
    },
    homeWidget: {
      async syncHomeWidget() {
        // Safe no-op on desktop.
      },
      async clearHomeWidget() {
        // Safe no-op on desktop.
      },
    },
    screenWake: createWebScreenWake(),
  };
}
