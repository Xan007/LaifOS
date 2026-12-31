import { useBackHandler } from '../../lib/navigation-history';
import { useSheetMotion, setTriggerOrigin } from './hooks/useSheetMotion';
import { type ReactNode } from 'react';
import { Sheet } from './Sheet';
import { AnimatePresence, motion } from 'motion/react';
import { FocusScope } from './FocusScope';
export function Popover({
  open,
  onClose,
  label,
  wide = false,
  compact = false,
  size = 'sm',
  desktopAlign = 'end',
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  wide?: boolean;
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
  desktopAlign?: 'end' | 'start-lg';
  children: ReactNode;
}) {
  const { desktop, panel } = useSheetMotion(onClose);
  useBackHandler(open && desktop, onClose);
  if (!desktop) return <Sheet open={open} onClose={onClose} label={label} size={size}>{children}</Sheet>;
  return (
    <>
      {open && <div className="fixed inset-0 z-30" onClick={onClose} />}
      <AnimatePresence>
        {open && (
          <FocusScope key="popover-scope" onClose={onClose}>
            <motion.div
              role="dialog"
              aria-label={label}
              aria-modal="true"
              {...panel}
              ref={setTriggerOrigin}
              className={`absolute ${desktopAlign === 'start-lg' ? 'right-0 lg:left-8 lg:right-auto' : 'right-0'} top-full z-40 mt-2 ${compact ? 'w-[280px]' : wide ? 'w-80' : 'w-60'} max-w-[90vw] max-h-[min(70dvh,32rem)] overflow-y-auto overscroll-contain rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] p-1.5`}
            >
              {children}
            </motion.div>
          </FocusScope>
        )}
      </AnimatePresence>
    </>
  );
}
