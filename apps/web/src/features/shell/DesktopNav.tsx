import { prepareView } from './viewModules';
import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { beats, springs } from '../../lib/motion';
import { Button } from '../../components/ui/Controls';
import { type ViewId, SECTIONS } from './navigation';

export function DesktopNav({ view, navigate }: { view: ViewId; navigate: (id: ViewId) => void }) {
  const [over, setOver] = useState<ViewId | null>(null);
  return (
    <nav
      className="hidden items-center gap-5 md:flex"
      aria-label="Secciones"
      onPointerLeave={() => setOver(null)}
      onPointerCancel={() => setOver(null)}
    >
      {SECTIONS.map((item) => {
        const active = view === item.id;
        return (
          <Button
            key={item.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onFocus={() => prepareView(item.id)}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse' && !event.buttons) {
                prepareView(item.id);
                setOver(item.id);
              }
            }}
            onClick={() => navigate(item.id)}
            className={`relative cursor-pointer rounded-md py-1.5 text-sm transition-colors ${
              active ? 'font-medium text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            <AnimatePresence>
              {over === item.id && (
                <motion.span
                  aria-hidden
                  layoutId="nav-hover"
                  exit={{ opacity: 0 }}
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={springs.snappy}
                  className="pointer-events-none absolute -inset-x-2 inset-y-0 rounded-xl bg-[var(--bg-inset)]"
                />
              )}
            </AnimatePresence>
            <motion.span
              className="relative inline-block"
              initial={false}
              animate={active ? { y: [0, -3, 0] } : { y: 0 }}
              transition={active ? beats.tap : springs.snappy}
            >
              {item.label}
            </motion.span>
            {active && (
              <motion.span
                layoutId="desktop-nav-underline"
                transition={springs.snappy}
                className="absolute inset-x-0 -bottom-[15px] h-[1.5px] bg-[var(--ink)]"
              />
            )}
          </Button>
        );
      })}
    </nav>
  );
}
