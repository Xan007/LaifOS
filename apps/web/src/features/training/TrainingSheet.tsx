import type { ReactNode } from 'react';
import { Sheet } from '../../components/ui/Sheet';

export function TrainingSheet({
  title,
  close,
  size = 'md',
  headerAction,
  footer,
  children,
}: {
  title: string;
  close: () => void;
  size?: 'sm' | 'md' | 'lg';
  headerAction?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Sheet open label={title} size={size} onClose={close} headerAction={headerAction}
      bodyClassName="training-scope"
      footer={footer && <div className="training-scope">{footer}</div>}>
      {children}
    </Sheet>
  );
}
