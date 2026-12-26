import { useBackHandler } from '../../lib/navigation-history';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useSyncExternalStore, type ComponentProps, type CSSProperties } from 'react';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { Maximize2, MessageCircle, X } from 'lucide-react';
import { IconButton } from '../../components/ui/Controls';
import { LoadSurface } from '../../components/ui/LoadSurface';
import { springs, timing } from '../../lib/motion';
import type { Thought } from '@laifos/core';
import { useViewportState } from '../shell/hooks/useKeyboardVisible';
import { VaultChatView, prepareView } from '../shell/viewModules';
import { QuickThoughtsSearch } from './QuickThoughtsSearch';

const mobileQuery = '(max-width: 639px)';
const subscribeMobile = (cb: () => void) => {
  const mql = window.matchMedia(mobileQuery);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
};
const getIsMobile = () => window.matchMedia(mobileQuery).matches;

function FocusDesktopInput() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const id = window.requestAnimationFrame(() => {
      document.querySelector<HTMLTextAreaElement>('.quick-panel textarea')?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, []);
  return null;
}

export interface QuickAssistantAction {
  id: string;
  label: string;
  onSelect: () => void;
}

type Props = ComponentProps<typeof VaultChatView> & {
  onExpand: () => void;
  open: boolean;
  setOpen: (value: boolean) => void;
  hideTrigger?: boolean;
  quickActions?: readonly QuickAssistantAction[];
  thoughts?: readonly Thought[];
  onOpenThought?: (id: string) => void;
};

export function QuickAssistantDrawer({
  open,
  setOpen,
  onExpand,
  hideTrigger = false,
  quickActions,
  thoughts,
  onOpenThought,
  ...props
}: Props) {
  const isMobile = useSyncExternalStore(subscribeMobile, getIsMobile, () => false);
  const viewport = useViewportState();
  const dragControls = useDragControls();
  const panel = useRef<HTMLElement>(null);
  const close = () => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && panel.current?.contains(active)) active.blur();
    setOpen(false);
  };
  useBackHandler(open, close, 'quick-assistant');

  useEffect(() => {
    if (!open || !isMobile) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open, isMobile]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      }
      if (open && e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, setOpen]);

  // On mobile, anchor directly to visualViewport so iOS Safari and Android Chrome
  // never hide the composer under the keyboard or push the header off-screen.
  const mobileSheetStyle: CSSProperties | undefined =
    isMobile && viewport.height > 0
      ? (() => {
          const topGap = 12;
          const sheetHeight = viewport.keyboardOpen
            ? Math.max(220, viewport.height - topGap)
            : Math.min(Math.round(viewport.height * 0.68), 560);
          const sheetTop = Math.max(
            viewport.offsetTop + topGap,
            viewport.offsetTop + viewport.height - sheetHeight,
          );
          return {
            top: `${Math.round(sheetTop)}px`,
            height: `${Math.round(Math.min(sheetHeight, viewport.height - topGap))}px`,
            bottom: 'auto',
            paddingBottom: viewport.keyboardOpen
              ? '8px'
              : 'max(12px, env(safe-area-inset-bottom, 0px))',
          };
        })()
      : undefined;

  const headerActions = (
    <>
      <IconButton
        type="button"
        aria-label="Abrir chat completo"
        title="Abrir chat completo"
        onClick={() => {
          close();
          onExpand();
        }}
      >
        <Maximize2 size={16} />
      </IconButton>
      <IconButton type="button" aria-label="Cerrar asistente" title="Cerrar" onClick={close}>
        <X size={17} />
      </IconButton>
    </>
  );

  return (
    <>
      {!hideTrigger && (
        <IconButton
          type="button"
          aria-label="Asistente rápido"
          title="Asistente rápido (Ctrl+K)"
          onPointerEnter={() => prepareView('chat')}
          onFocus={() => prepareView('chat')}
          aria-expanded={open}
          className="grid size-9 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]"
          onClick={() => setOpen(!open)}
        >
          <MessageCircle size={17} />
        </IconButton>
      )}
      {createPortal(
        <AnimatePresence>
          {open && (
            <>
              <motion.div
                key="quick-backdrop"
                aria-hidden="true"
                onClick={close}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={timing.quick}
                className="fixed inset-0 z-[119] bg-black/35"
              />
              <motion.aside
                key="quick-panel"
                ref={panel}
                aria-label="Asistente rápido"
                style={mobileSheetStyle}
                initial={isMobile ? { y: '100%' } : { x: '100%' }}
                animate={isMobile ? { y: 0 } : { x: 0 }}
                exit={
                  isMobile
                    ? { y: '100%', transition: timing.leave }
                    : { x: '100%', transition: timing.leave }
                }
                transition={springs.sheet}
                drag={isMobile ? 'y' : false}
                dragControls={dragControls}
                dragListener={false}
                dragConstraints={{ top: 0 }}
                dragElastic={{ top: 0, bottom: 0.35 }}
                onDragEnd={(_event, info) => {
                  if (info.offset.y > 80 || info.velocity.y > 400) close();
                }}
                className="quick-panel fixed inset-x-0 bottom-0 z-[120] flex flex-col overflow-hidden rounded-t-[24px] border-t border-[var(--line)] bg-[var(--bg-canvas)] px-3.5 pt-1 text-[var(--ink)] sm:inset-y-0 sm:left-auto sm:right-0 sm:h-auto sm:w-[min(440px,100vw)] sm:rounded-none sm:border-t-0 sm:border-l sm:px-[18px] sm:py-3.5"
              >
                {isMobile && (
                  <div
                    data-sheet-grip
                    onPointerDown={(e) => dragControls.start(e)}
                    className="flex shrink-0 cursor-grab justify-center py-2 active:cursor-grabbing"
                    style={{ touchAction: 'none' }}
                  >
                    <span className="h-1 w-10 rounded-full bg-[var(--line)]" />
                  </div>
                )}
                {quickActions && quickActions.length > 0 && (
                  <div
                    aria-label="Acciones rápidas"
                    className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[var(--line)] py-2"
                  >
                    {quickActions.map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        onClick={() => {
                          close();
                          action.onSelect();
                        }}
                        className="!min-h-7 !min-w-0 cursor-pointer rounded-full border border-[var(--line)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                )}
                {thoughts && thoughts.length > 0 && onOpenThought && (
                  <QuickThoughtsSearch
                    thoughts={thoughts}
                    onSelect={(id) => {
                      close();
                      onOpenThought(id);
                    }}
                  />
                )}
                <LoadSurface kind="chat" loading={props.chat.loading} failed={props.chat.loadFailed}>
                  <FocusDesktopInput />
                  <VaultChatView
                    {...props}
                    compact
                    headerActions={headerActions}
                    onOpenSettings={() => {
                      close();
                      props.onOpenSettings();
                    }}
                    onOpenJournalEntry={(id) => {
                      close();
                      props.onOpenJournalEntry(id);
                    }}
                  />
                </LoadSurface>
              </motion.aside>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
