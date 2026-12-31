import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { timing } from '../../lib/motion';

export function TrainingDisclosure({
  label,
  defaultOpen = false,
  children,
}: {
  label: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const reduced = useReducedMotion();
  const id = useId();
  const instant = { duration: 0 };
  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className="disclosure-trigger flex min-h-11 w-full touch-manipulation items-center justify-between rounded-xl px-2 text-left text-[13px] font-medium hover:bg-[var(--bg-inset)]">
        {label}
        <motion.span className="ml-auto shrink-0 text-[var(--ink-soft)]" initial={false} animate={{ rotate: open ? 180 : 0 }} transition={reduced ? instant : timing.quick}>
          <ChevronDown aria-hidden size={16} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={id} className="overflow-hidden"
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0, transition: reduced ? instant : timing.leave }}
            transition={reduced ? instant : timing.section}>
            <div className="px-1 pb-2">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
