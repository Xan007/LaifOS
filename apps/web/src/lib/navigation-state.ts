export type NavEntryKind = 'root' | 'view' | 'layer';

export interface LaifosNavState {
  __laifosNav: true;
  gen: number;
  seq: number;
  kind: NavEntryKind;
  id: string;
}

export interface HistoryLike {
  readonly state: unknown;
  pushState(data: unknown, unused: string, url?: string | URL | null): void;
  replaceState(data: unknown, unused: string, url?: string | URL | null): void;
  go(delta?: number): void;
}

export interface LocationLike {
  readonly pathname: string;
  readonly search: string;
}

export interface NavigationWindowLike {
  readonly history: HistoryLike;
  readonly location: LocationLike;
  addEventListener(type: 'popstate', listener: (event: PopStateEvent) => void): void;
  removeEventListener(type: 'popstate', listener: (event: PopStateEvent) => void): void;
}

export type ViewRestoreListener = (viewId: string | null) => void;

export type LayerBehavior = 'overlay' | 'drawer' | 'page';

export interface LayerRegistration {
  readonly seq: number;
  dismiss(): void;
}

export interface InternalLayer {
  seq: number;
  id: string;
  onClose: () => void;
  behavior: LayerBehavior;
  popped: boolean;
  detached: boolean;
}

export interface NavigationControllerOptions {
  readonly nativeBackMode?: boolean;
  readonly labLayers?: boolean;
}

export interface NavigationController {
  readonly isBypassed: boolean;
  start(): void;
  stop(): void;
  pushView(viewId: string): void;
  replaceView(viewId: string): void;
  setViewListener(listener: ViewRestoreListener | null): void;
  registerLayer(id: string, onClose: () => void, behavior?: LayerBehavior): LayerRegistration;
  handleBack(): boolean;
  resetOnLock(): void;
  getSnapshot(): {
    gen: number;
    seq: number;
    stack: readonly { seq: number; kind: NavEntryKind; id: string }[];
  };
}

const OAUTH_PARAMS = ['code', 'state', 'error'] as const;

export function shouldBypassNavigationHistory(loc: LocationLike): boolean {
  if (loc.pathname.startsWith('/dev/ui')) return true;
  const params = new URLSearchParams(loc.search);
  if (params.get('connect') === '1') return true;
  return OAUTH_PARAMS.some((key) => params.has(key));
}

export function isLaifosNavState(value: unknown): value is LaifosNavState {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    record.__laifosNav === true &&
    typeof record.gen === 'number' &&
    typeof record.seq === 'number' &&
    (record.kind === 'root' || record.kind === 'view' || record.kind === 'layer') &&
    typeof record.id === 'string'
  );
}

export function mergeNavState(previous: unknown, next: LaifosNavState): Record<string, unknown> {
  if (previous && typeof previous === 'object' && !Array.isArray(previous)) {
    return { ...(previous as Record<string, unknown>), ...next };
  }
  return { ...next };
}

export function stripNavState(previous: unknown): Record<string, unknown> | null {
  if (!previous || typeof previous !== 'object' || Array.isArray(previous)) return null;
  const copy = { ...(previous as Record<string, unknown>) };
  delete copy.__laifosNav;
  delete copy.gen;
  delete copy.seq;
  delete copy.kind;
  delete copy.id;
  return Object.keys(copy).length > 0 ? copy : null;
}

export function scheduleMicrotask(cb: () => void): void {
  if (typeof queueMicrotask === 'function') {
    queueMicrotask(cb);
  } else {
    void Promise.resolve().then(cb);
  }
}
