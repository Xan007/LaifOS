export type PlatformRuntime = 'web' | 'desktop' | 'android';

export type LocalReminderMode = 'inactivity' | 'daily' | 'both';

export type PlatformAppAction = 'ugly-entry' | 'gentle-return';

export interface HomeWidgetPayload {
  readonly phrase?: string | null;
  readonly entityName?: string | null;
  readonly entityPreviewPngBase64?: string | null;
  readonly accentHex?: string;
  readonly theme: 'dark' | 'light';
}

export interface PlatformHomeWidgetService {
  syncHomeWidget(payload: HomeWidgetPayload): Promise<void>;
  clearHomeWidget(): Promise<void>;
}

export interface PlatformCapabilities {
  readonly localNotifications: boolean;
  readonly webPush: boolean;
  readonly globalShortcut: boolean;
  readonly systemTray: boolean;
  readonly desktopPetOverlay: boolean;
  readonly homeWidget: boolean;
  readonly biometricUnlock: boolean;
  readonly nativeBackButton: boolean;
}

export interface LocalReminderSchedule {
  readonly enabled: boolean;
  readonly mode: LocalReminderMode;
  readonly preferredHour: number;
  readonly inactivityDays: number;
  readonly customMessage: string;
}

export interface OAuthCallbackResult {
  readonly code: string;
  readonly state: string;
  readonly redirectUri: string;
}

export interface DesktopPetVisualPayload {
  readonly name: string;
  readonly movementMode: string;
  readonly spriteDataUrl: string;
  readonly fps: number;
  readonly frames: number;
}

export interface DesktopPetReactionEvent {
  readonly kind: 'habit:positive' | 'habit:negative' | 'emotion:checkin' | 'journal:saved' | 'plan:step';
}

export interface PlatformNotificationsService {
  scheduleLocalReminder(schedule: LocalReminderSchedule, requestPermission?: boolean): Promise<void>;
  cancelLocalReminder(): Promise<void>;
  sendLocalTest(message: string): Promise<void>;
}

export interface PlatformOAuthService {
  cancelLoopbackOAuth?(): Promise<void>;
  startLoopbackOAuth(authUrl: string, port?: number): Promise<OAuthCallbackResult>;
}

export interface PlatformWindowControl {
  minimizeToTray(): Promise<void>;
  setMinimizeOnClose(enabled: boolean): Promise<void>;
  toggleDesktopPetOverlay(visible: boolean): Promise<void>;
  setIgnoreCursorEvents(ignore: boolean): Promise<void>;
  onPetRequest?(listener: () => void): () => void;
  onPetReady?(listener: () => void): () => void;
  onQuickEntryShortcut(listener: () => void): () => void;
  syncDesktopPetVisual(payload: DesktopPetVisualPayload): Promise<void>;
  sendDesktopPetReaction(event: DesktopPetReactionEvent): Promise<void>;
  clearDesktopPetSession(): Promise<void>;
  onDesktopPetVisual(listener: (payload: DesktopPetVisualPayload | null) => void): () => void;
  onDesktopPetReaction(listener: (event: DesktopPetReactionEvent) => void): () => void;
  onNativeBack(handler: () => boolean): () => void;
  onAppAction(listener: (action: PlatformAppAction) => void): () => void;
  syncSystemBars(theme: 'dark' | 'light', backgroundHex: string): Promise<void>;
}

export interface PlatformAdapter {
  readonly updates?: {
    check(): Promise<string | null>;
    install(version: string): Promise<'permission' | 'installer' | void>;
  };
  readonly runtime: PlatformRuntime;
  readonly capabilities: PlatformCapabilities;
  readonly notifications: PlatformNotificationsService;
  readonly oauth: PlatformOAuthService;
  readonly windowControl: PlatformWindowControl;
  readonly homeWidget: PlatformHomeWidgetService;
}
