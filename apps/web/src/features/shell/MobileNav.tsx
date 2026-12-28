import { prepareView } from './viewModules';
import { motion } from 'motion/react';
import { MotionButton } from '../../components/ui/Controls';
import { springs, timing } from '../../lib/motion';
import { type ViewId, SECTIONS } from './navigation';
import { DockIcon } from './DockIcon';
import { useDock } from './hooks/useDock';
import { useKeyboardVisible } from './hooks/useKeyboardVisible';
import { useIsImmersive } from '../../lib/immersive-mode';
import './dock.css';

export function MobileNav({ view, setView }: { view: ViewId; setView: (value: ViewId) => void }) {
  const dock = useDock(view, setView);
  const keyboardOpen = useKeyboardVisible();
  const immersive = useIsImmersive();
  const hidden = keyboardOpen || immersive;
  return (
    <motion.div
      className="mobile-dock md:hidden"
      inert={hidden}
      initial={false}
      animate={{ y: hidden ? '110%' : '0%', opacity: hidden ? 0 : 1 }}
      transition={timing.quick}
    >
      <nav style={{ '--dock-count': SECTIONS.length } as React.CSSProperties} aria-label="Navegación móvil" {...dock.events}>
        <div ref={dock.trackRef} className="dock-track" aria-hidden>
          <motion.div
            className="dock-indicator"
            layoutId="mobile-nav-pill"
            style={{ x: dock.x }}
            initial={false}
            animate={{ opacity: dock.selected < 0 ? 0 : 1 }}
            transition={timing.quick}
          >
            <motion.span
              initial={false}
              animate={{ scaleX: dock.pressed ? 1.065 : 1, scaleY: dock.pressed ? 0.95 : 1 }}
              transition={springs.dock}
            />
          </motion.div>
        </div>
        {SECTIONS.map((item, index) => {
          const selected = index === dock.selected;
          return (
            <MotionButton
              key={item.id}
              onPointerDown={(event) => {
                prepareView(item.id);
                dock.begin(event, index);
              }}
              onClick={(event) => dock.click(index, event.detail)}
              aria-current={view === item.id ? 'page' : undefined}
              data-view={item.id}
              data-selected={selected}
              className="dock-item"
            >
              <DockIcon id={item.id} selected={selected} />
              <motion.span
                className="dock-label"
                initial={false}
                animate={{ scale: selected ? 1.045 : 1 }}
                transition={springs.snappy}
              >
                {item.label}
              </motion.span>
            </MotionButton>
          );
        })}
      </nav>
    </motion.div>
  );
}
