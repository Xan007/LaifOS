import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { IconButton } from '../ui/Controls';
import { Modal } from '../ui/Modal';
import { defaults } from '../../lib/motion';
import { useBackHandler } from '../../lib/navigation-history';

const DESKTOP_MQ = '(min-width: 768px)';
const subscribeDesktop = (cb: () => void) => {
  if (typeof window === 'undefined' || !window.matchMedia) return () => undefined;
  const mql = window.matchMedia(DESKTOP_MQ);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
};
export const getIsDesktop = () =>
  typeof window === 'undefined' ? true : Boolean(window.matchMedia?.(DESKTOP_MQ).matches);
export const useIsDesktop = () => useSyncExternalStore(subscribeDesktop, getIsDesktop, () => true);

function readStoredOpen(key: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(`laifos.focus-panel.${key}`);
    return raw === null ? true : raw === '1';
  } catch { return true; }
}

function writeStoredOpen(key: string, open: boolean): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(`laifos.focus-panel.${key}`, open ? '1' : '0'); } catch { /* ignore */ }
}

export interface FocusWorkspaceContextValue {
  isDesktop: boolean;
  desktopOpen: boolean;
  setDesktopOpen: (next: boolean) => void;
  mobileOpen: boolean;
  openMobile: () => void;
  closeMobile: () => void;
}

export const FocusWorkspaceContext = createContext<FocusWorkspaceContextValue | null>(null);

export function useFocusWorkspace(): FocusWorkspaceContextValue {
  const ctx = useContext(FocusWorkspaceContext);
  if (ctx) return ctx;
  return {
    isDesktop: getIsDesktop(),
    desktopOpen: true,
    setDesktopOpen: () => undefined,
    mobileOpen: false,
    openMobile: () => undefined,
    closeMobile: () => undefined,
  };
}

export interface FocusWorkspaceLayoutProps {
  storageKey: string;
  panelLabel: string;
  panelAriaLabel?: string;
  activeTitle?: string;
  mobilePattern?: 'title-switcher' | 'stack';
  mobileBackLabel?: string;
  mobileSheetTitle?: string;
  mobileShowDetail?: boolean;
  onMobileShowDetailChange?: (show: boolean) => void;
  panel: ReactNode | ((controls: { closeMobile: () => void }) => ReactNode);
  panelHeaderAction?: ReactNode;
  mainHeaderRight?: ReactNode;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  mobileOpen?: boolean;
  onMobileOpenChange?: (next: boolean) => void;
  hideBar?: boolean;
  centerWhenFocused?: boolean;
  className?: string;
}

export function FocusWorkspaceLayout({
  storageKey,
  panelLabel,
  panelAriaLabel,
  mobilePattern = 'title-switcher',
  mobileBackLabel,
  mobileSheetTitle,
  mobileShowDetail: controlledMobileShowDetail,
  onMobileShowDetailChange,
  panel,
  panelHeaderAction,
  mainHeaderRight,
  children,
  open: controlledOpen,
  onOpenChange,
  mobileOpen: controlledMobileOpen,
  onMobileOpenChange,
  hideBar = false,
  centerWhenFocused = true,
  className = '',
}: FocusWorkspaceLayoutProps) {
  const isDesktop = useIsDesktop();
  const reduced = useReducedMotion();
  const [localDesktopOpen, setLocalDesktopOpen] = useState(() => readStoredOpen(storageKey));
  const [localMobileOpen, setLocalMobileOpen] = useState(false);
  const [localDetailOpen, setLocalDetailOpen] = useState(false);

  const desktopOpen = controlledOpen ?? localDesktopOpen;
  const mobileOpen = controlledMobileOpen ?? localMobileOpen;
  const detailOpen = controlledMobileShowDetail ?? localDetailOpen;

  const setDesktopOpen = useCallback((next: boolean) => {
    if (controlledOpen === undefined) { setLocalDesktopOpen(next); writeStoredOpen(storageKey, next); }
    onOpenChange?.(next);
  }, [controlledOpen, onOpenChange, storageKey]);

  const setMobileOpen = useCallback((next: boolean) => {
    if (controlledMobileOpen === undefined) setLocalMobileOpen(next);
    onMobileOpenChange?.(next);
  }, [controlledMobileOpen, onMobileOpenChange]);

  const setDetailOpen = useCallback((next: boolean) => {
    if (controlledMobileShowDetail === undefined) setLocalDetailOpen(next);
    onMobileShowDetailChange?.(next);
  }, [controlledMobileShowDetail, onMobileShowDetailChange]);

  const openMobile = useCallback(
    () => (mobilePattern === 'stack' ? setDetailOpen(false) : setMobileOpen(true)),
    [mobilePattern, setDetailOpen, setMobileOpen],
  );
  const closeMobile = useCallback(
    () => (mobilePattern === 'stack' ? setDetailOpen(true) : setMobileOpen(false)),
    [mobilePattern, setDetailOpen, setMobileOpen],
  );

  useBackHandler(!isDesktop && mobilePattern === 'stack' && detailOpen && !hideBar, () => setDetailOpen(false), `focus-stack:${storageKey}`);

  useEffect(() => {
    if (!isDesktop) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      const isBracket = event.key === '[' && !event.ctrlKey && !event.metaKey && !event.altKey;
      const isCtrlBackslash = (event.ctrlKey || event.metaKey) && event.key === '\\';
      if (isBracket || isCtrlBackslash) { event.preventDefault(); setDesktopOpen(!desktopOpen); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [desktopOpen, isDesktop, setDesktopOpen]);

  const contextValue = useMemo<FocusWorkspaceContextValue>(
    () => ({ isDesktop, desktopOpen, setDesktopOpen, mobileOpen, openMobile, closeMobile }),
    [isDesktop, desktopOpen, setDesktopOpen, mobileOpen, openMobile, closeMobile],
  );
  const panelContent = typeof panel === 'function' ? panel({ closeMobile }) : panel;
  const showDesktopSidebar = isDesktop && desktopOpen;

  return (
    <FocusWorkspaceContext.Provider value={contextValue}>
      <div className={`relative w-full ${showDesktopSidebar ? 'grid items-start gap-6 md:grid-cols-[256px_minmax(0,1fr)] lg:gap-8' : 'block'} ${className}`}>
        {isDesktop && (
          <motion.aside
            inert={!showDesktopSidebar}
            initial={false}
            animate={{ opacity: showDesktopSidebar ? 1 : 0, x: showDesktopSidebar ? 0 : reduced ? 0 : -12 }}
            transition={defaults}
            aria-label={panelAriaLabel ?? panelLabel}
            className={
              showDesktopSidebar
                ? 'sticky top-[72px] max-h-[calc(100svh-88px)] min-w-0 self-start overflow-y-auto overscroll-contain'
                : 'pointer-events-none absolute inset-y-0 left-0 w-[256px] overflow-hidden'
            }
          >
            {panelContent}
          </motion.aside>
        )}

        <motion.div
          layout={isDesktop && !reduced ? 'position' : false}
          layoutDependency={showDesktopSidebar}
          transition={defaults}
          className={`min-w-0 ${!showDesktopSidebar && centerWhenFocused ? 'mx-auto w-full max-w-2xl' : ''}`}
        >
          {isDesktop ? (
            <>
              {!hideBar && (
                <div className="mb-2 flex min-h-9 items-center justify-between gap-2">
                  <IconButton
                    type="button"
                    onClick={() => setDesktopOpen(!desktopOpen)}
                    title={desktopOpen ? 'Ocultar panel (Ctrl+\\)' : 'Mostrar panel (Ctrl+\\)'}
                    aria-label={desktopOpen ? 'Ocultar panel' : 'Mostrar panel'}
                    aria-expanded={desktopOpen}
                    className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                  >
                    {desktopOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
                  </IconButton>
                  {mainHeaderRight}
                </div>
              )}
              {children}
            </>
          ) : mobilePattern === 'stack' ? (
            detailOpen ? (
              <>
                {!hideBar && (
                  <div className="mb-3 flex min-h-10 items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailOpen(false)}
                      className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full px-2 text-sm font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                    >
                      <ArrowLeft size={16} />
                      <span>{mobileBackLabel ?? panelLabel}</span>
                    </button>
                    {mainHeaderRight}
                  </div>
                )}
                {children}
              </>
            ) : (
              <div className="min-w-0 pb-6">{panelContent}</div>
            )
          ) : (
            <>{children}</>
          )}
        </motion.div>

        {!isDesktop && mobilePattern === 'title-switcher' && (
          <Modal open={mobileOpen} onClose={() => setMobileOpen(false)} label={mobileSheetTitle ?? panelLabel} size="md" flexLayout>
            <div className="shrink-0 px-4 pt-3 pb-2" data-sheet-grip>
              <div className="mb-2.5 flex justify-center">
                <span className="h-1 w-10 rounded-full bg-[var(--line)]" aria-hidden="true" />
              </div>
              <div className="flex min-h-10 items-center justify-between gap-2">
                <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">{mobileSheetTitle ?? panelLabel}</h2>
                <div className="flex items-center gap-1">
                  {panelHeaderAction}
                  <IconButton
                    type="button"
                    variant="close"
                    aria-label={`Cerrar ${(mobileSheetTitle ?? panelLabel).toLowerCase()}`}
                    onClick={() => setMobileOpen(false)}
                  >
                    <X size={16} />
                  </IconButton>
                </div>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
              {panelContent}
            </div>
          </Modal>
        )}
      </div>
    </FocusWorkspaceContext.Provider>
  );
}
