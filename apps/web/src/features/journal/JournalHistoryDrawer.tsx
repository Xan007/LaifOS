import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { EASE_EDITORIAL } from '../../lib/motion';
import { IconButton } from '../../components/ui/Controls';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';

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
  const { setTempAutoCollapsed } = useWorkspaceShell();

  // On medium desktops (< 1200px), auto-collapse the global sidebar while browsing history and restore on close.
  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      setTempAutoCollapsed(false);
      return;
    }
    const narrow = window.innerWidth < 1200;
    if (narrow) setTempAutoCollapsed(true);
    return () => setTempAutoCollapsed(false);
  }, [open, setTempAutoCollapsed]);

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

  const transition = reduced ? { duration: 0.01 } : { duration: 0.2, ease: EASE_EDITORIAL };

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
            transition={transition}
            className="fixed inset-0 z-40 bg-black/25"
          />
          <motion.aside
            key="journal-history-drawer"
            role="dialog"
            aria-label="Historial del diario"
            initial={reduced ? { opacity: 0 } : { x: '100%' }}
            animate={{ x: 0, opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { x: '100%' }}
            transition={transition}
            className="journal fixed inset-y-0 right-0 z-50 flex w-[min(340px,92vw)] flex-col border-l border-[var(--line)] bg-[var(--bg-canvas)] text-[var(--ink)]"
          >
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--line)] px-4">
              <h2 className="text-sm font-semibold tracking-tight text-[var(--ink)]">Historial</h2>
              <IconButton
                type="button"
                variant="close"
                aria-label="Cerrar historial"
                onClick={onClose}
                className="grid size-8 cursor-pointer place-items-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <X size={15} />
              </IconButton>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
