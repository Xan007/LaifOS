import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { EASE_EDITORIAL, SPRING_SIDEBAR_PANEL } from '../../lib/motion';
import { IconButton } from '../../components/ui/Controls';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';

const SIDEBAR_WIDTH_PX = 244;

function HistoryPanelCloseButton({ onClose }: { onClose: () => void }) {
  return (
    <IconButton
      type="button"
      variant="close"
      aria-label="Cerrar historial"
      title="Cerrar historial (Alt+H)"
      onClick={onClose}
      className="absolute right-3 top-3 z-10 grid size-7 cursor-pointer place-items-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] active:scale-[0.95]"
    >
      <X size={14} />
    </IconButton>
  );
}

/**
 * Wide-desktop (>= 1200px) docked left panel: renders immediately beside AppSidebar
 * ([AppSidebar | Historial | Editor]) separated by a matte 1px divider.
 * Uses the same 2-beat fixed-width choreography as AppSidebar so entries never reflow or wrap.
 */
export function JournalHistoryDockedPanel({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const enterTransition = reduced ? { duration: 0.01 } : SPRING_SIDEBAR_PANEL;
  const exitTransition = reduced
    ? { duration: 0.01 }
    : { duration: 0.2, delay: 0.025, ease: EASE_EDITORIAL };
  const innerEnterTransition = reduced
    ? { duration: 0.01 }
    : {
        x: SPRING_SIDEBAR_PANEL,
        opacity: { duration: 0.18, delay: 0.035, ease: EASE_EDITORIAL },
      };
  const innerExitTransition = reduced
    ? { duration: 0.01 }
    : { duration: 0.13, ease: EASE_EDITORIAL };

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.aside
          key="journal-history-docked"
          aria-label="Historial del diario"
          data-history-placement="left-docked"
          initial={{ width: 0 }}
          animate={{ width: 308, transition: enterTransition }}
          exit={{ width: 0, transition: exitTransition }}
          className="journal sticky top-[52px] hidden h-[calc(100svh-52px)] shrink-0 overflow-hidden border-r border-[var(--line)] bg-[var(--bg-canvas)] text-[var(--ink)] md:flex"
        >
          <motion.div
            initial={reduced ? { opacity: 0 } : { x: -10, opacity: 0 }}
            animate={{ x: 0, opacity: 1, transition: innerEnterTransition }}
            exit={reduced ? { opacity: 0 } : { x: -10, opacity: 0, transition: innerExitTransition }}
            className="relative flex h-full w-[308px] min-w-[308px] shrink-0 flex-col"
          >
            <HistoryPanelCloseButton onClose={onClose} />
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
          </motion.div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

/**
 * Medium-desktop (768px - 1199px) left-edge overlay: slides out flush beside AppSidebar
 * without squishing the editor or jumping to the right side.
 */
export function JournalHistoryDrawer({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const { effectiveCollapsed } = useWorkspaceShell();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  if (typeof document === 'undefined') return null;

  const enterTransition = reduced ? { duration: 0.01 } : SPRING_SIDEBAR_PANEL;
  const exitTransition = reduced ? { duration: 0.01 } : { duration: 0.18, ease: EASE_EDITORIAL };
  const backdropTransition = reduced ? { duration: 0.01 } : { duration: 0.18, ease: EASE_EDITORIAL };
  const leftOffset = effectiveCollapsed ? 0 : SIDEBAR_WIDTH_PX;

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="journal-history-backdrop"
            aria-hidden="true"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={backdropTransition}
            style={{ left: leftOffset }}
            className="fixed inset-y-0 right-0 z-40 bg-black/25"
          />
          <motion.aside
            key="journal-history-drawer"
            role="dialog"
            aria-label="Historial del diario"
            data-history-placement="left-overlay"
            initial={reduced ? { opacity: 0 } : { x: '-100%', opacity: 0.96 }}
            animate={{ x: 0, opacity: 1, transition: enterTransition }}
            exit={reduced ? { opacity: 0 } : { x: '-100%', opacity: 0.96, transition: exitTransition }}
            style={{ left: leftOffset }}
            className={`journal fixed inset-y-0 z-50 flex flex-col border-r border-[var(--line)] bg-[var(--bg-canvas)] text-[var(--ink)] ${
              effectiveCollapsed ? 'w-[min(320px,92vw)]' : 'w-[min(320px,calc(100vw-244px))]'
            }`}
          >
            <div className="relative flex min-h-0 flex-1 flex-col">
              <HistoryPanelCloseButton onClose={onClose} />
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
