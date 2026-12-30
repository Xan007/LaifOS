import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './Controls';
import type { ModalProps } from './Modal';
import { MotionSheet } from './MotionSheet';

type SheetProps = Omit<ModalProps, 'flexLayout' | 'compact'> & {
  heading?: ReactNode;
  headerAction?: ReactNode;
  footer?: ReactNode;
  bodyClassName?: string;
  closeLabel?: string;
};

export function SheetHeader({ title, action, onClose, closeLabel = 'Cerrar' }: {
  title: ReactNode;
  action?: ReactNode;
  onClose: () => void;
  closeLabel?: string;
}) {
  return (
    <header className="app-sheet-header" data-sheet-grip>
      <h2>{title}</h2>
      {action}
      <IconButton variant="close" aria-label={closeLabel} onClick={onClose}>
        <X size={18} aria-hidden />
      </IconButton>
    </header>
  );
}

export function Sheet({
  heading, headerAction, footer, children, bodyClassName = '', closeLabel, ...modal
}: SheetProps) {
  return (
    <MotionSheet {...modal} flexLayout>
      <SheetHeader title={heading ?? modal.label} action={headerAction} onClose={modal.onClose} closeLabel={closeLabel} />
      <div className={`app-sheet-body ${bodyClassName}`}>{children}</div>
      {footer && <footer className="app-sheet-footer">{footer}</footer>}
    </MotionSheet>
  );
}
