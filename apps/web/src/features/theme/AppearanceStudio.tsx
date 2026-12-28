import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { useIsDesktop } from '../../components/layout/FocusWorkspaceLayout';
import { IconButton } from '../../components/ui/Controls';
import { FocusScope } from '../../components/ui/FocusScope';
import type { AppearanceConfig } from '../../lib/appearance';
import { SPRING_TACTILE, springs, timing } from '../../lib/motion';
import { useBackHandler } from '../../lib/navigation-history';
import { triggerHaptic } from '../../lib/sound-haptics';
import { AppearanceStudioPanel } from './AppearanceStudioPanel';

export function AppearanceStudio({
  open,
  onClose,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  onChange?: (next: AppearanceConfig) => void;
}) {
  const isDesktop = useIsDesktop();
  const reduced = useReducedMotion();
  const dragControls = useDragControls();

  useBackHandler(open, onClose, 'appearance-studio');

  useEffect(() => {
    if (!open || isDesktop || typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isDesktop, open]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="appearance-backdrop"
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, pointerEvents: 'auto' }}
          exit={{ opacity: 0, pointerEvents: 'none' }}
          transition={timing.quick}
          onClick={onClose}
          className="fixed inset-0 z-[80] bg-black/26 md:bg-transparent"
        />
      )}
      {open && (
        <FocusScope key="appearance-scope" onClose={onClose}>
          {isDesktop ? (
            <motion.aside
              key="appearance-popover"
              role="dialog"
              aria-modal="true"
              aria-label="Apariencia"
              style={{ transformOrigin: 'bottom left' }}
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0, pointerEvents: 'auto' }}
              exit={{
                ...(reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 4 }),
                transition: reduced ? { duration: 0 } : timing.leave,
                pointerEvents: 'none',
              }}
              transition={reduced ? { duration: 0.08 } : SPRING_TACTILE}
              className="fixed bottom-[104px] left-4 z-[85] max-h-[calc(100dvh-7.5rem)] w-[320px] overflow-y-auto overscroll-contain rounded-[18px] border border-[var(--line)] bg-[var(--bg-elevated)] p-4 text-[var(--ink)] shadow-[0_18px_48px_oklch(0_0_0/0.26)]"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
                  Apariencia
                </span>
                <IconButton
                  type="button"
                  variant="close"
                  aria-label="Cerrar apariencia"
                  onClick={onClose}
                >
                  <X size={15} />
                </IconButton>
              </div>
              <AppearanceStudioPanel onChange={onChange} />
            </motion.aside>
          ) : (
            <motion.aside
              key="appearance-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Apariencia"
              initial={reduced ? { opacity: 0 } : { y: '100%' }}
              animate={{ y: 0, opacity: 1, pointerEvents: 'auto' }}
              exit={{
                ...(reduced ? { opacity: 0 } : { y: '100%' }),
                transition: reduced ? { duration: 0 } : timing.leave,
                pointerEvents: 'none',
              }}
              transition={reduced ? { duration: 0.08 } : springs.sheet}
              drag="y"
              dragControls={dragControls}
              dragListener={false}
              dragConstraints={{ top: 0 }}
              dragElastic={{ top: 0, bottom: 0.35 }}
              onDragEnd={(_event, info) => {
                if (info.offset.y > 76 || info.velocity.y > 380) {
                  triggerHaptic('light');
                  onClose();
                }
              }}
              className="fixed inset-x-0 bottom-0 z-[85] flex max-h-[76dvh] flex-col rounded-t-[24px] border-t border-[var(--line)] bg-[var(--bg-elevated)] text-[var(--ink)] shadow-[0_-12px_36px_oklch(0_0_0/0.24)]"
            >
              <div
                data-sheet-grip
                onPointerDown={(e) => {
                  if ((e.target as Element).closest('button,input,textarea,a')) return;
                  dragControls.start(e);
                }}
                style={{ touchAction: 'none' }}
                className="shrink-0 cursor-grab px-4 pt-2.5 pb-2 active:cursor-grabbing"
              >
                <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-[var(--line)]" />
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold tracking-[-0.01em] text-[var(--ink)]">
                    Apariencia
                  </span>
                  <IconButton
                    type="button"
                    variant="close"
                    aria-label="Cerrar apariencia"
                    onClick={onClose}
                    className="active:bg-[var(--bg-inset)] active:text-[var(--ink)]"
                  >
                    <X size={16} />
                  </IconButton>
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
                <AppearanceStudioPanel onChange={onChange} />
              </div>
            </motion.aside>
          )}
        </FocusScope>
      )}
    </AnimatePresence>,
    document.body,
  );
}
