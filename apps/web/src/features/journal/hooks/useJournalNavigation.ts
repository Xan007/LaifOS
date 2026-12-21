import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { HistoryViewMode, JournalEntry } from '../types';

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

export function useJournalNavigation(
  setSelectedId: (id: string) => void,
  selectedId?: string,
  initialScreen: 'history' | 'editor' = 'history',
) {
  const isDesktop = useIsDesktop();
  const [mobileScreen, setMobileScreen] = useState(initialScreen);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [historyViewMode, setHistoryViewMode] = useState<HistoryViewMode>('list');

  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);
  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 2100);
  }, []);

  const historyScroll = useRef(0);
  useLayoutEffect(() => {
    if (!isDesktop) window.scrollTo(0, mobileScreen === 'history' ? historyScroll.current : 0);
  }, [isDesktop, mobileScreen]);

  const handleSelectEntry = (id: string) => {
    if (!isDesktop && mobileScreen === 'history') historyScroll.current = window.scrollY;
    setSelectedId(id);
    setMobileScreen('editor');
    if (historyExpanded) {
      setHistoryExpanded(false);
      setSidebarOpen(true);
    }
  };

  const handlePickRandom = (matches: JournalEntry[]) => {
    if (!matches.length) return;
    const pool = matches.length > 1 ? matches.filter((e) => e.id !== selectedId) : matches;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    handleSelectEntry(picked.id);
    showNotice('Entrada al azar');
  };

  const expanded = isDesktop && historyExpanded;
  const showHistory = isDesktop ? sidebarOpen || expanded : mobileScreen === 'history';
  const showEditor = isDesktop ? !expanded : !showHistory;
  return {
    isDesktop, mobileScreen, setMobileScreen, sidebarOpen, setSidebarOpen,
    setHistoryExpanded, historyViewMode, setHistoryViewMode, notice, showNotice,
    handleSelectEntry, handlePickRandom, expanded, showHistory, showEditor,
  };
}
