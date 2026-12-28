import { useBackHandler } from '../../lib/navigation-history';
import { useSheetMotion } from './hooks/useSheetMotion';
import { trapTab } from './FocusScope';
import { IconButton } from './Controls';
import { useRef, useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
export function BottomSheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const backdropDownRef = useRef(false);
  const { panel } = useSheetMotion(close);
  useBackHandler(true, close, `sheet:${title}`);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      el.close();
      document.body.style.overflow = old;
    };
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      aria-label={title}
      className="pl-sheet"
      onKeyDown={(event) => {
        if (!event.currentTarget.querySelector('[role="dialog"]')) trapTab(event.currentTarget, event);
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!ref.current?.querySelector('[role="dialog"]')) close();
      }}
      onPointerDown={(e) => {
        backdropDownRef.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (e.target === ref.current && backdropDownRef.current) close();
      }}
    >
      <motion.div {...panel} className="pl pl-panel">
        <div className="pl-handle sm:hidden" data-sheet-grip>
          <span />
        </div>
        <header data-sheet-grip className="flex items-center justify-between">
          <h2 className="font-semibold">{title}</h2>
          <IconButton aria-label="Cerrar" onClick={close}>
            <X size={18} />
          </IconButton>
        </header>
        {children}
      </motion.div>
    </dialog>,
    document.body,
  );
}
