import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { FocusScope } from '../ui/FocusScope';
import { IconButton } from '../ui/Controls';
import { defaults, springs, timing } from '../../lib/motion';
import { useBackHandler } from '../../lib/navigation-history';

const DESKTOP_MQ = '(min-width: 768px)';
const subscribeDesktop = (cb: () => void) => {
  if (typeof window === 'undefined' || !window.matchMedia) return () => undefined;
  const mql = window.matchMedia(DESKTOP_MQ);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
};
const getDesktop = () =>
  typeof window === 'undefined' ? true : Boolean(window.matchMedia?.(DESKTOP_MQ).matches);

function readStoredOpen(key: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(`laifos.focus-panel.${key}`);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

function writeStoredOpen(key: string, open: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`laifos.focus-panel.${key}`, open ? '1' : '0');
  } catch { /* ignore */ }
}

export interface FocusWorkspaceLayoutProps {
  storageKey: string;
  panelLabel: string;
  panelAriaLabel?: string;
  activeTitle?: string;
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
  activeTitle,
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
  const isDesktop = useSyncExternalStore(subscribeDesktop, getDesktop, () => true);
  const reduced = useReducedMotion();

  const [localDesktopOpen, setLocalDesktopOpen] = useState(() => readStoredOpen(storageKey));
  const [localMobileOpen, setLocalMobileOpen] = useState(false);

  const desktopOpen = controlledOpen ?? localDesktopOpen;
  const mobileOpen = controlledMobileOpen ?? localMobileOpen;

  const setDesktopOpen = useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) {
        setLocalDesktopOpen(next);
        writeStoredOpen(storageKey, next);
      }
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange, storageKey],
  );

  const setMobileOpen = useCallback(
    (next: boolean) => {
      if (controlledMobileOpen === undefined) setLocalMobileOpen(next);
      onMobileOpenChange?.(next);
    },
    [controlledMobileOpen, onMobileOpenChange],
  );

  const closeMobile = useCallback(() => setMobileOpen(false), [setMobileOpen]);

  useBackHandler(!isDesktop && mobileOpen, closeMobile, `focus-drawer:${storageKey}`);

  // Keyboard shortcut: `[` or Ctrl/Cmd + `\` toggles desktop panel when not typing.
  useEffect(() => {
    if (!isDesktop) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const isBracket = event.key === '[' && !event.ctrlKey && !event.metaKey && !event.altKey;
      const isCtrlBackslash = (event.ctrlKey || event.metaKey) && event.key === '\\';
      if (isBracket || isCtrlBackslash) {
        event.preventDefault();
        setDesktopOpen(!desktopOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [desktopOpen, isDesktop, setDesktopOpen]);

  const panelContent = typeof panel === 'function' ? panel({ closeMobile }) : panel;
  const showDesktopSidebar = isDesktop && desktopOpen;

  return (
    <div
      className={`relative w-full ${
        showDesktopSidebar
          ? 'grid items-start gap-6 md:grid-cols-[256px_minmax(0,1fr)] lg:gap-8'
          : 'block'
      } ${className}`}
    >
      {isDesktop && (
        <motion.aside
          inert={!showDesktopSidebar}
          initial={false}
          animate={{
            opacity: showDesktopSidebar ? 1 : 0,
            x: showDesktopSidebar ? 0 : reduced ? 0 : -12,
          }}
          transition={defaults}
          aria-label={panelAriaLabel ?? panelLabel}
          className={
            showDesktopSidebar
              ? 'min-w-0'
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
        {!hideBar && (
          <div className="mb-3 flex min-h-11 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <IconButton
                type="button"
                onClick={() => (isDesktop ? setDesktopOpen(!desktopOpen) : setMobileOpen(true))}
                aria-label={
                  isDesktop
                    ? desktopOpen
                      ? `Ocultar ${panelLabel.toLowerCase()}`
                      : `Mostrar ${panelLabel.toLowerCase()}`
                    : `Abrir ${panelLabel.toLowerCase()}`
                }
                aria-expanded={isDesktop ? desktopOpen : mobileOpen}
                className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full px-2.5 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                {isDesktop && desktopOpen ? (
                  <>
                    <PanelLeftClose size={16} />
                    <span>Enfoque</span>
                  </>
                ) : (
                  <>
                    <PanelLeftOpen size={16} />
                    <span>{panelLabel}</span>
                  </>
                )}
              </IconButton>
              {activeTitle && (!isDesktop || !desktopOpen) && (
                <span className="truncate text-xs text-[var(--ink-faint)]">{activeTitle}</span>
              )}
            </div>
            {mainHeaderRight}
          </div>
        )}
        {children}
      </motion.div>

      {/* Mobile slide-in drawer */}
      {!isDesktop &&
        typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {mobileOpen && (
              <>
                <motion.div
                  key="focus-drawer-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: timing.leave }}
                  transition={timing.quick}
                  onClick={closeMobile}
                  className="fixed inset-0 z-50 bg-black/48"
                />
                <FocusScope onClose={closeMobile}>
                  <motion.aside
                    key="focus-drawer-panel"
                    role="dialog"
                    aria-modal="true"
                    aria-label={panelAriaLabel ?? panelLabel}
                    initial={reduced ? { opacity: 0 } : { x: '-100%' }}
                    animate={reduced ? { opacity: 1 } : { x: 0 }}
                    exit={reduced ? { opacity: 0 } : { x: '-100%', transition: timing.leave }}
                    transition={reduced ? timing.quick : springs.sheet}
                    className="fixed inset-y-0 left-0 z-[60] flex w-[min(86vw,300px)] flex-col overflow-y-auto overscroll-contain border-r border-[var(--line)] bg-[var(--bg-elevated)] p-4 safe-bottom"
                  >
                    <div className="mb-3 flex min-h-11 items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold text-[var(--ink)]">{panelLabel}</h2>
                      <div className="flex items-center gap-1">
                        {panelHeaderAction}
                        <IconButton
                          type="button"
                          variant="close"
                          aria-label={`Cerrar ${panelLabel.toLowerCase()}`}
                          onClick={closeMobile}
                        >
                          <X size={16} />
                        </IconButton>
                      </div>
                    </div>
                    <div className="min-h-0 flex-1">{panelContent}</div>
                  </motion.aside>
                </FocusScope>
              </>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
