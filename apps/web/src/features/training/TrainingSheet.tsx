import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { MotionSheet } from '../../components/ui/MotionSheet';
import { IconButton } from '../../components/ui/Controls';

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
    <MotionSheet open label={title} size={size} flexLayout onClose={close}>
      <div className="training-scope shrink-0 px-4 pt-3 pb-3 sm:px-6 sm:pt-5" data-sheet-grip>
        <div className="mb-2.5 flex justify-center sm:hidden">
          <span className="h-1 w-10 rounded-full bg-[var(--line)]" aria-hidden="true" />
        </div>
        <header className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold tracking-tight text-[var(--ink)]">{title}</h2>
          <div className="flex shrink-0 items-center gap-2">
            {headerAction}
            <IconButton type="button" variant="close" aria-label="Cerrar" onClick={close}>
              <X size={16} />
            </IconButton>
          </div>
        </header>
      </div>

      <div
        className={`training-scope min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-clip overscroll-contain px-4 sm:px-6 ${
          footer ? 'pb-4' : 'pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:pb-6'
        }`}
      >
        {children}
      </div>

      {footer && (
        <footer className="training-scope shrink-0 [&_button]:min-h-12! [&_button]:text-sm! border-t border-[var(--line)] bg-[var(--bg-elevated)] px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:px-6 sm:pb-4">
          {footer}
        </footer>
      )}
    </MotionSheet>
  );
}
