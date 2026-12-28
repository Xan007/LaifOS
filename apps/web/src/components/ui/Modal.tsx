import { useBackHandler } from '../../lib/navigation-history';
import { useSheetMotion } from './hooks/useSheetMotion';
import { timing } from '../../lib/motion';
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Dialog } from '@base-ui/react/dialog';
import { FocusScope, trapTab } from './FocusScope';

let scrollLockCount = 0;
let savedBodyOverflow = '';

function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    if (scrollLockCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    scrollLockCount += 1;
    return () => {
      scrollLockCount = Math.max(0, scrollLockCount - 1);
      if (scrollLockCount === 0) {
        document.body.style.overflow = savedBodyOverflow;
      }
    };
  }, [active]);
}

type OverlayProps = { open: boolean; onClose: () => void; children: ReactNode };
type ModalProps = OverlayProps & {
  label: string;
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
  flexLayout?: boolean;
  elevated?: boolean;
  portalTarget?: HTMLElement | null;
};
const widths = { sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-lg [scrollbar-width:none]' };
export function Modal({
  open,
  onClose,
  children,
  compact = false,
  size = 'md',
  flexLayout = false,
  label,
  elevated, portalTarget,
}: ModalProps) {
  const { desktop, backdropOpacity, panel } = useSheetMotion(onClose);
  useBodyScrollLock(open);
  useBackHandler(open, onClose, `modal:${label}`);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, pointerEvents: 'auto' }}
          exit={{ opacity: 0, pointerEvents: 'none' }}
          transition={timing.quick}
          style={desktop ? undefined : { opacity: backdropOpacity }}
          onClick={onClose}
          className={'fixed inset-0 bg-black/48 ' + (elevated ? 'z-[130]' : 'z-[70]')}
        />
      )}
      {open && (
        <FocusScope key="modal-scope" onClose={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            data-journal-dialog={size === 'lg' ? undefined : ''}
            aria-label={label}
            {...panel}
            className={`fixed inset-x-0 bottom-0 ${elevated ? 'z-[140]' : 'z-[80]'} min-w-0 max-w-full overflow-x-clip [overflow-wrap:anywhere] ${
              flexLayout
                ? 'flex max-h-[88dvh] flex-col overflow-hidden p-0 sm:max-h-[86dvh]'
                : `${compact ? 'max-h-[82dvh]' : 'max-h-[85dvh]'} overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:p-6`
            } ${widths[size]} rounded-t-[1.5rem] border border-[var(--line)] bg-[var(--bg-elevated)] sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[var(--radius-outer)]`}
          >
            {children}
          </motion.div>
        </FocusScope>
      )}
    </AnimatePresence>,
    portalTarget ?? document.body,
  );
}

export function PanelModal({
  open,
  onClose,
  children,
  backdrop,
  className,
}: OverlayProps & { backdrop: string; className: string }) {
  useBackHandler(open, onClose, 'panel-modal');
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className={backdrop} />
        <Dialog.Popup onKeyDown={(event) => trapTab(event.currentTarget, event)} className={className}>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export const ModalTitle = Dialog.Title;
export const ModalClose = Dialog.Close;
