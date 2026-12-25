export { buildCapabilities, detectRuntime, detectClientOs, type ClientOs } from './detect.ts';
export { PlatformProvider, usePlatform } from './react.tsx';
export { createWebAdapter } from './web-adapter.ts';
export { createWebScreenWake } from './web-wake-lock.ts';
export type {
  PetSignals,PetAction,PetOptions,DesktopPetPayload,DesktopPetReactionEvent,
  DesktopPetVisualPayload,
  SurfaceDiagnostics,
  HomeWidgetPayload,
  LocalReminderMode,
  LocalReminderSchedule,
  OAuthCallbackResult,
  PlatformAdapter,
  PlatformAppAction,
  PlatformCapabilities,
  PlatformHomeWidgetService,
  PlatformNotificationsService,
  PlatformOAuthService,
  PlatformScreenWakeService,
  PlatformRuntime,
  PlatformWindowControl,
} from './types.ts';
