import { buildCapabilities } from './detect.ts';
import { createWebScreenWake } from './web-wake-lock.ts';
import type { PlatformAdapter } from './types.ts';

export function createWebAdapter(win?: unknown): PlatformAdapter {
  return {
    runtime: 'web',
    capabilities: buildCapabilities('web', win),
    notifications: {
      async scheduleLocalReminder() {
        throw new Error('LOCAL_NOTIFICATIONS_UNSUPPORTED');
      },
      async cancelLocalReminder() {
        // Safe no-op on web.
      },
      async sendLocalTest() {
        throw new Error('LOCAL_NOTIFICATIONS_UNSUPPORTED');
      },
    },
    oauth: {
      async startLoopbackOAuth() {
        throw new Error('LOOPBACK_OAUTH_UNSUPPORTED');
      },
    },
    windowControl: {
      async minimizeToTray() {
        // Safe no-op on web.
      },
      async setMinimizeOnClose() {
        // Safe no-op on web.
      },
      async toggleDesktopPetOverlay() {
        // Safe no-op on web.
      },
      onQuickEntryShortcut() {
        return () => undefined;
      },
      async syncDesktopPetVisual() {
        // Safe no-op on web.
      },
      async sendDesktopPetReaction() {
        // Safe no-op on web.
      },
      async clearDesktopPetSession() {
        // Safe no-op on web.
      },
      onDesktopPetVisual() {
        return () => undefined;
      },
      onDesktopPetReaction() {
        return () => undefined;
      },
      onNativeBack() {
        return () => undefined;
      },
      onAppAction() {
        return () => undefined;
      },
      async syncSystemBars() {
        // Safe no-op on web.
      },
    },
    homeWidget: {
      async syncHomeWidget() {
        // Safe no-op on web.
      },
      async clearHomeWidget() {
        // Safe no-op on web.
      },
    },
    screenWake: createWebScreenWake(),
  };
}
