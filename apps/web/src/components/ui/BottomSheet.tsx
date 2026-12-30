import type { ReactNode } from 'react';
import { Sheet } from './Sheet';

export function BottomSheet({ open = true, title, close, children, footer, size = 'md' }: {
  open?: boolean;
  title: string;
  close: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <Sheet open={open} label={title} onClose={close} size={size} footer={footer} bodyClassName="pl">
      {children}
    </Sheet>
  );
}
