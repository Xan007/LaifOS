import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { getIsDesktop } from './FocusWorkspaceLayout';

export interface BreadcrumbSwitcherItem {
  id: string;
  label: string;
  active?: boolean;
  dotColor?: string;
  onSelect: () => void;
}

export interface BreadcrumbItem {
  id: string;
  label: string;
  onClick?: () => void;
  switcher?: {
    ariaLabel: string;
    items: readonly BreadcrumbSwitcherItem[];
  };
}

export interface WorkspaceHeaderConfig {
  breadcrumbs: readonly BreadcrumbItem[];
  leadingActions?: ReactNode;
  actions?: ReactNode;
  leftPanel?: ReactNode;
}

const EMPTY_CONFIG: WorkspaceHeaderConfig = { breadcrumbs: [] };

export interface WorkspaceHeaderStore {
  getSnapshot: () => WorkspaceHeaderConfig;
  subscribe: (listener: () => void) => () => void;
  set: (ownerId: string, config: WorkspaceHeaderConfig) => void;
  clear: (ownerId: string) => void;
}

export function createWorkspaceHeaderStore(): WorkspaceHeaderStore {
  let current: WorkspaceHeaderConfig = EMPTY_CONFIG;
  let currentOwner: string | null = null;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  return {
    getSnapshot: () => current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: (ownerId, config) => {
      currentOwner = ownerId;
      current = config;
      emit();
    },
    clear: (ownerId) => {
      if (currentOwner !== ownerId) return;
      currentOwner = null;
      current = EMPTY_CONFIG;
      emit();
    },
  };
}

export interface WorkspaceShellContextValue {
  isDesktop: boolean;
  collapsed: boolean;
  assistantDocked?: boolean;
  effectiveCollapsed: boolean;
  immersive: boolean;
  toggleCollapsed: () => void;
  setTempAutoCollapsed: (next: boolean) => void;
  headerStore: WorkspaceHeaderStore;
}

const fallbackStore = createWorkspaceHeaderStore();

export const WorkspaceShellContext = createContext<WorkspaceShellContextValue>({
  isDesktop: false,
  collapsed: false,
  effectiveCollapsed: false,
  immersive: false,
  toggleCollapsed: () => undefined,
  setTempAutoCollapsed: () => undefined,
  headerStore: fallbackStore,
});

export function useWorkspaceShell(): WorkspaceShellContextValue {
  return useContext(WorkspaceShellContext);
}

export function useWorkspaceHeaderSnapshot(): WorkspaceHeaderConfig {
  const { headerStore } = useWorkspaceShell();
  return useSyncExternalStore(headerStore.subscribe, headerStore.getSnapshot, headerStore.getSnapshot);
}

export function useWorkspaceHeader(config: WorkspaceHeaderConfig | null): void {
  const { headerStore, isDesktop } = useWorkspaceShell();
  const ownerId = useId();
  useLayoutEffect(() => {
    if (!isDesktop || !config) return;
    headerStore.set(ownerId, config);
  });
  useLayoutEffect(() => {
    return () => headerStore.clear(ownerId);
  }, [headerStore, ownerId]);
}

export function useCreateWorkspaceShellValue(params: {
  isDesktop: boolean;
  collapsed: boolean;
  assistantDocked?: boolean;
  effectiveCollapsed: boolean;
  immersive: boolean;
  toggleCollapsed: () => void;
  setTempAutoCollapsed: (next: boolean) => void;
}): WorkspaceShellContextValue {
  const headerStore = useMemo(() => createWorkspaceHeaderStore(), []);
  return useMemo(
    () => ({
      isDesktop: params.isDesktop ?? getIsDesktop(),
      collapsed: params.collapsed,
      assistantDocked: params.assistantDocked,
      effectiveCollapsed: params.effectiveCollapsed,
      immersive: params.immersive,
      toggleCollapsed: params.toggleCollapsed,
      setTempAutoCollapsed: params.setTempAutoCollapsed,
      headerStore,
    }),
    [
      params.isDesktop,
      params.collapsed,
      params.assistantDocked, params.effectiveCollapsed,
      params.immersive,
      params.toggleCollapsed,
      params.setTempAutoCollapsed,
      headerStore,
    ],
  );
}
