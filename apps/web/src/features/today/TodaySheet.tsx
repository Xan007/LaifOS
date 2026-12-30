import type { ReactNode } from 'react';
import { Sheet } from '../../components/ui/Sheet';
import './today.css';

export function TodaySheet({
  title,
  close,
  size = 'md',
  children,
  footer,
}: {
  title: string;
  close: () => void;
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Sheet open label={title} size={size} footer={footer} onClose={close}>
      <div className="grid min-w-0 gap-4">{children}</div>
    </Sheet>
  );
}
