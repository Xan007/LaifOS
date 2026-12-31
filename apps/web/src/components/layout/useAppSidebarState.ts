import { useCallback, useEffect, useRef, useState } from 'react';

export const SIDEBAR_COLLAPSED_KEY = 'laifos.sidebar.collapsed';
export const SIDEBAR_SECTIONS_KEY = 'laifos.sidebar.sections';
export const SIDEBAR_EXPANDED_KEY = 'laifos.sidebar.expanded';

export type SidebarSectionKey = 'journal' | 'habits' | 'plans';
export type SidebarSectionsOpen = Record<SidebarSectionKey, boolean>;
export interface SidebarExpandedLists {
  trees: boolean;
  plans: boolean;
  training: boolean;
}

const DEFAULT_SECTIONS: SidebarSectionsOpen = { journal: false, habits: false, plans: false };
const DEFAULT_EXPANDED: SidebarExpandedLists = { trees: false, plans: false, training: false };

export function readStoredBool(key: string, fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === '1') return true;
    if (raw === '0') return false;
    return fallback;
  } catch {
    return fallback;
  }
}

export function writeStoredBool(key: string, value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value ? '1' : '0');
  } catch {
    /* ignore storage errors */
  }
}

export function computeEffectiveSidebarCollapsed({
  collapsed,
  immersive,
  tempAutoCollapsed = false,
}: {
  collapsed: boolean;
  immersive: boolean;
  tempAutoCollapsed?: boolean;
}): boolean {
  return immersive || collapsed || tempAutoCollapsed;
}

export function isSidebarToggleShortcut(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  defaultPrevented?: boolean;
}): boolean {
  if (event.defaultPrevented) return false;
  return (event.ctrlKey || event.metaKey) && event.key === '\\';
}

export function readStoredJson<T extends object>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<T>;
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

export function writeStoredJson<T extends object>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore storage errors */
  }
}

export function useAppSidebarState({
  isDesktop,
  immersive,
}: {
  isDesktop: boolean;
  immersive: boolean;
}) {
  const [collapsed, setCollapsedState] = useState<boolean>(() => readStoredBool(SIDEBAR_COLLAPSED_KEY, false));
  const [tempAutoCollapsed, setTempAutoCollapsed] = useState(false);
  const [sectionsOpen, setSectionsOpen] = useState<SidebarSectionsOpen>(() =>
    readStoredJson(SIDEBAR_SECTIONS_KEY, DEFAULT_SECTIONS),
  );
  const [expanded, setExpanded] = useState<SidebarExpandedLists>(() =>
    readStoredJson(SIDEBAR_EXPANDED_KEY, DEFAULT_EXPANDED),
  );
  const [peeking, setPeeking] = useState(false);

  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearPeekTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const setCollapsed = useCallback(
    (next: boolean) => {
      setCollapsedState(next);
      writeStoredBool(SIDEBAR_COLLAPSED_KEY, next);
      setTempAutoCollapsed(false);
      clearPeekTimers();
      setPeeking(false);
    },
    [clearPeekTimers],
  );

  const toggleCollapsed = useCallback(() => {
    setCollapsed(!collapsed);
  }, [collapsed, setCollapsed]);

  const toggleSection = useCallback((key: SidebarSectionKey) => {
    setSectionsOpen((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      writeStoredJson(SIDEBAR_SECTIONS_KEY, next);
      return next;
    });
  }, []);

  const toggleExpandedList = useCallback((key: keyof SidebarExpandedLists) => {
    setExpanded((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      writeStoredJson(SIDEBAR_EXPANDED_KEY, next);
      return next;
    });
  }, []);

  const effectiveCollapsed = computeEffectiveSidebarCollapsed({ collapsed, immersive, tempAutoCollapsed });

  useEffect(() => {
    if (!effectiveCollapsed || immersive || !isDesktop) {
      clearPeekTimers();
      setPeeking(false);
    }
  }, [clearPeekTimers, effectiveCollapsed, immersive, isDesktop]);

  useEffect(() => clearPeekTimers, [clearPeekTimers]);

  // Global desktop shortcut: Ctrl+\ or Cmd+\
  useEffect(() => {
    if (!isDesktop || immersive) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (isSidebarToggleShortcut(event)) {
        event.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [immersive, isDesktop, toggleCollapsed]);

  const onEdgeEnter = useCallback(() => {
    if (!isDesktop || immersive || !effectiveCollapsed) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (peeking || openTimerRef.current !== null) return;
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      setPeeking(true);
    }, 220);
  }, [effectiveCollapsed, immersive, isDesktop, peeking]);

  const onEdgeLeave = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  }, []);

  const onPeekEnter = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const onPeekLeave = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (!peeking) return;
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setPeeking(false);
    }, 260);
  }, [peeking]);

  const closePeek = useCallback(() => {
    clearPeekTimers();
    setPeeking(false);
  }, [clearPeekTimers]);

  return {
    collapsed,
    effectiveCollapsed,
    setCollapsed,
    toggleCollapsed,
    setTempAutoCollapsed,
    sectionsOpen,
    toggleSection,
    expanded,
    toggleExpandedList,
    peeking,
    onEdgeEnter,
    onEdgeLeave,
    onPeekEnter,
    onPeekLeave,
    closePeek,
  };
}
