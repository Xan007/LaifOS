import { useBackHandler } from '../../lib/navigation-history';
import { useSheetMotion } from './hooks/useSheetMotion';
import { timing } from '../../lib/motion';
import { createContext, useContext, useId, useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import './modal.css';
import { useBodyScrollLock } from './hooks/useBodyScrollLock';
import { FocusScope } from './FocusScope';

const ModalLayer = createContext(0);

export function ModalLayerBoundary({ zIndex, children }: { zIndex: number; children: ReactNode }) {
  const parent = useContext(ModalLayer);
  return <ModalLayer.Provider value={Math.max(parent, zIndex)}>{children}</ModalLayer.Provider>;
}

// A confirmation may be mounted by a sibling host, outside the invoking sheet.
const layers = new Map<string, number>();

function useModalLayer(open: boolean, elevated: boolean) {
  const id = useId();
  const parent = useContext(ModalLayer);
  const base = Math.max(parent + 2, elevated ? 140 : 90);
  const [layer, setLayer] = useState(base);
  useLayoutEffect(() => {
    if (!open) return;
    const next = Math.max(base, ...Array.from(layers.values(), value => value + 2));
    layers.set(id, next);
    setLayer(next);
    return () => { layers.delete(id); };
  }, [open, id, base]);
  return layer;
}

type OverlayProps = { open: boolean; onClose: () => void; children: ReactNode };
export type ModalProps = OverlayProps & {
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
  const layer = useModalLayer(open, !!elevated);
  useBodyScrollLock(open);
  useBackHandler(open, onClose);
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
          style={{ zIndex: layer - 1, opacity: desktop ? undefined : backdropOpacity }}
          onClick={onClose}
          className="app-modal-backdrop fixed inset-0"
        />
      )}
      {open && (
        <FocusScope key="modal-scope" onClose={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            data-app-modal=""
            aria-label={label}
            {...panel}
            style={{ ...panel.style, zIndex: layer }}
            className={`fixed inset-x-0 bottom-0 min-w-0 max-w-full overflow-x-clip [overflow-wrap:anywhere] ${
              flexLayout
                ? 'flex flex-col overflow-hidden p-0'
                : `${compact ? 'max-h-[82dvh]' : 'max-h-[85dvh]'} overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:p-4`
            } ${widths[size]} rounded-t-[var(--radius-outer)] border border-b-0 border-[var(--line)] bg-[var(--bg-elevated)] sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[var(--radius-outer)] sm:border-b`}
          >
            <ModalLayer.Provider value={layer}>{children}</ModalLayer.Provider>
          </motion.div>
        </FocusScope>
      )}
    </AnimatePresence>,
    portalTarget ?? document.body,
  );
}
