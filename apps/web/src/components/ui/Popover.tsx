import { useBackHandler } from '../../lib/navigation-history';
import { useSheetMotion, setTriggerOrigin } from './hooks/useSheetMotion';
import { type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { FocusScope } from './FocusScope';
export function Popover({
  open,
  onClose,
  label,
  wide = false,
  compact = false,
  desktopAlign = 'end',
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  wide?: boolean;
  compact?: boolean;
  desktopAlign?: 'end' | 'start-lg';
  children: ReactNode;
}) {
  const { desktop, panel } = useSheetMotion(onClose);
  useBackHandler(open, onClose, `popover:${label}`);
  const content = (
    <>
      {open && desktop && <div className="fixed inset-0 z-30" onClick={onClose} />}
      <AnimatePresence>
        {open && !desktop && (
          <motion.div
            key="popover-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, pointerEvents: 'auto' }}
            exit={{ opacity: 0, pointerEvents: 'none' }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/48"
          />
        )}
        {open && (
          <FocusScope key="popover-scope" onClose={onClose}>
            <motion.div
              role="dialog"
              aria-label={label}
              aria-modal="true"
              data-journal-dialog={desktop ? undefined : ''}
              {...panel}
              ref={desktop ? setTriggerOrigin : undefined}
              className={
                desktop
                  ? `absolute ${desktopAlign === 'start-lg' ? 'right-0 lg:left-8 lg:right-auto' : 'right-0'} top-full z-40 mt-2 ${compact ? 'w-[280px]' : wide ? 'w-80' : 'w-60'} max-w-[90vw] rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] p-1.5`
                  : 'fixed inset-x-0 bottom-0 z-[90] max-h-[85dvh] overflow-y-auto overscroll-contain [overflow-wrap:anywhere] rounded-t-[1.5rem] border border-[var(--line)] bg-[var(--bg-elevated)] p-4 safe-bottom'
              }
            >
              {!desktop && (
                <div data-sheet-grip className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--line)]" />
              )}
              {children}
            </motion.div>
          </FocusScope>
        )}
      </AnimatePresence>
    </>
  );
  return desktop ? content : createPortal(content, document.body);
}
