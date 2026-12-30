import type {PetSurface,PetBehaviorConfig} from '@laifos/entities'
export type PlatformRuntime = 'web' | 'desktop' | 'android';

export type LocalReminderMode = 'inactivity' | 'daily' | 'both';

export type PlatformAppAction = 'morning' | 'ugly-entry' | 'gentle-return' | 'hoy' | 'entreno' | 'arboles' | 'active-workout' | 'rest-day' | 'pending';

export interface SharedTextPayload {
  readonly text: string;
  readonly url?: string;
  readonly title?: string;
}

export interface HomeWidgetPayload {
  morning?: 'pending' | 'in_progress' | 'completed' | 'dismissed';
  morningEnd?: number;
  readonly week?: number;
  readonly streak?: number;
  readonly idle?: number;
  readonly total?: number;
  readonly done?: number;
  readonly rest?: boolean;
  readonly routine?: string;
  readonly exercises?: number;
  readonly discrete?: boolean;
  readonly primaryHex?: string;
  readonly accentHex?: string;
  readonly theme: 'dark' | 'light';
}

export interface PlatformHomeWidgetService {
  syncSession?(data: {step:number;steps:number;circuit:boolean}): Promise<void>;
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

export type PetAction =
  | 'sm'
  | 'md'
  | 'lg'
  | 'sleep'
  | 'wake'
  | 'wander'
  | 'perch'
  | 'stationary'
  | 'studio'
  | 'hide'
  | 'quick'
  | 'open'
  | 'talk'
  | 'calm';
export type PetOptions = PetBehaviorConfig
export interface DesktopPetPayload {
  id: string;
  name: string;
  size: 'sm' | 'md' | 'lg';
  movementMode: 'wander' | 'stationary' | 'perch';
  autonomyLevel: 'quiet' | 'balanced' | 'lively';
  respectDespejar: boolean;
  elasticity?: 'soft' | 'light';
  sleeping: boolean;
  phrases: { trigger: string; lines: string[] }[];
  spritesheet: {
    state: string;
    frameCount: number;
    frameWidth: number;
    frameHeight: number;
    fps: number;
    loop: boolean;
    data: string;
  }[];
}
export interface DesktopPetVisualPayload {
  entities: DesktopPetPayload[];
  theme: { dark: boolean; hue: number; aura: number; intensity: number };
  options: PetOptions;
  clear: boolean;
  typing: boolean;
}
export interface PetProbePayload {
  bubble?: { x: number; y: number; width: number; height: number };
  x: number;
  y: number;
  width: number;
  height: number;
  supportY?: number;
  isGrounded: boolean;
}
export interface SurfaceDiagnostics {
  backend: string;
  captureMs: number;
  detectMs: number;
  roiMs?: number;
  roiCount?: number;
  dirtyTiles: number;
  rawCandidates: number;
  stableCount: number;
  wallCount: number;
  pauseReason?: string;
}
export interface PetSignals {
  paused: boolean;
  surfaces: PetSurface[];
  diagnostics: SurfaceDiagnostics;
  away: boolean;
  break: null;
  bring: [number, number];
  action: [string, PetAction];
}
export interface DesktopPetReactionEvent {
  readonly kind:
    | 'habit:positive'
    | 'habit:negative'
    | 'emotion:checkin'
    | 'journal:saved'
    | 'plan:step'
    | 'plan:completed'
    | 'focus:started'
    | 'focus:ended'
    | 'journal:typing'
    | 'journal:idle'
    | 'app:unlocked'
    | 'happy'
    | 'comfort'
    | 'jump'
    | 'climb'
    | 'wave'
    | 'sit'
    | 'play'
    | 'fight'
    | 'pet'
    | 'celebrate'
    | 'left'
    | 'right'
    | 'sleep'
    | 'wake';
  readonly id?: string;
}

export interface PlatformNotificationsService {
  scheduleLocalReminder(schedule: LocalReminderSchedule, requestPermission?: boolean): Promise<void>;
  cancelLocalReminder(): Promise<void>;
  sendLocalTest(message: string): Promise<void>;
  scheduleTimerAlert?(fireAtMs: number, title: string, body: string): Promise<void>;
  cancelTimerAlert?(): Promise<void>;
}

export interface PlatformScreenWakeService {
  keepAwake(): Promise<void>;
  allowSleep(): Promise<void>;
}

export interface PlatformOAuthService {
  cancelLoopbackOAuth?(): Promise<void>;
  consumeLaunchOAuthCallback?(): Promise<OAuthCallbackResult | null>;
  startLoopbackOAuth(authUrl: string, port?: number): Promise<OAuthCallbackResult>;
}

export interface PlatformWindowControl {
  minimizeToTray(): Promise<void>;
  setMinimizeOnClose(enabled: boolean): Promise<void>;
  toggleDesktopPetOverlay(visible: boolean): Promise<void>;
  petDom?(surfaces:PetSurface[]):Promise<void>;
  petProbes?(probes: PetProbePayload[]): Promise<void>;
  petAction?(id: string, action: PetAction): Promise<void>;
  petHits?(
    rects: { x: number; y: number; width: number; height: number }[],
    pointerCaptureLock: boolean,
  ): Promise<void>;
  petSignal?<K extends keyof PetSignals>(name: K, listener: (value: PetSignals[K]) => void): () => void;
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
  onSharedText?(listener: (payload: SharedTextPayload) => void): () => void;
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
  readonly screenWake?: PlatformScreenWakeService;
}
