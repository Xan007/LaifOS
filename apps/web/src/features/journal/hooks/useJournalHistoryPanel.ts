import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

const WIDE_DESKTOP_QUERY = '(min-width: 1200px)';
export const HISTORY_PANEL_STORAGE_KEY = 'laifos.journal.history-panel-open';

function subscribeWideDesktop(cb: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined;
  const mql = window.matchMedia(WIDE_DESKTOP_QUERY);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
}

function getIsWideDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') return window.matchMedia(WIDE_DESKTOP_QUERY).matches;
  return window.innerWidth >= 1200;
}

function readPersistedHistoryOpen(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(HISTORY_PANEL_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function useJournalHistoryPanel(isDesktop: boolean, docked = false) {
  const isWideDesktop = useSyncExternalStore(subscribeWideDesktop, getIsWideDesktop, () => false) && !docked;
  const [dockedOpen, setDockedOpen] = useState<boolean>(readPersistedHistoryOpen);
  const [overlayOpen, setOverlayOpen] = useState(false);

  const historyOpen = isWideDesktop ? dockedOpen : overlayOpen;

  const setHistoryOpen = useCallback(
    (updater: boolean | ((prev: boolean) => boolean)) => {
      if (isWideDesktop) {
        setDockedOpen((prev) => {
          const next = typeof updater === 'function' ? updater(prev) : updater;
          try {
            localStorage.setItem(HISTORY_PANEL_STORAGE_KEY, next ? '1' : '0');
          } catch {
            // Storage disabled in private browsing
          }
          return next;
        });
      } else {
        setOverlayOpen(updater);
      }
    },
    [isWideDesktop],
  );

  const toggleHistory = useCallback(() => setHistoryOpen((prev) => !prev), [setHistoryOpen]);
  const closeHistory = useCallback(() => setHistoryOpen(false), [setHistoryOpen]);

  useEffect(() => {
    if (!isDesktop) return;
    const onToggleEvent = () => toggleHistory();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const key = e.key.toLowerCase();
      const isAltH = e.altKey && !e.ctrlKey && !e.metaKey && key === 'h';
      const isCtrlShiftH = (e.ctrlKey || e.metaKey) && e.shiftKey && key === 'h';
      if (isAltH || isCtrlShiftH) {
        e.preventDefault();
        toggleHistory();
      }
    };
    window.addEventListener('laifos:toggle-journal-history', onToggleEvent);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('laifos:toggle-journal-history', onToggleEvent);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isDesktop, toggleHistory]);

  return { isWideDesktop, historyOpen, setHistoryOpen, toggleHistory, closeHistory };
}
