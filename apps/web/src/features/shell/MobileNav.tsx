import { prepareView } from './viewModules';
import { motion, useReducedMotion } from 'motion/react';
import { MotionButton } from '../../components/ui/Controls';
import { springs, timing } from '../../lib/motion';
import type { AppSidebarData } from '../../components/layout/AppSidebarTypes';
import { type ViewId, SECTIONS, TRAINING_DOCK } from './navigation';
import { DockIcon } from './DockIcon';
import { useDock } from './hooks/useDock';
import { useKeyboardVisible } from './hooks/useKeyboardVisible';
import { useIsImmersive } from '../../lib/immersive-mode';
import './dock.css';

export function MobileNav({ view, setView, sidebar }: {
  view: ViewId;
  setView: (value: ViewId) => void;
  sidebar?: Pick<AppSidebarData, 'plansSubView' | 'onSelectPlans' | 'habitsSubView' | 'onSelectTraining' | 'onSelectTrees'>;
}) {
  const reduced = useReducedMotion();
  const sections = sidebar ? TRAINING_DOCK : SECTIONS;
  const current = view === 'plans' && sidebar?.plansSubView === 'shopping' ? 'shopping' : view === 'habits' && sidebar?.habitsSubView === 'training' ? 'training' : view;
  const dock = useDock(current, next => {
    if (next === 'training') sidebar?.onSelectTraining('routines');
    else if (next === 'habits' && sidebar?.habitsSubView === 'training') sidebar.onSelectTrees();
    else if (next === 'plans' && sidebar?.plansSubView === 'shopping') sidebar.onSelectPlans('plans');
    else setView(next);
  }, sections);
  const keyboardOpen = useKeyboardVisible();
  const immersive = useIsImmersive();
  const hidden = keyboardOpen || immersive;
  return (
    <motion.div
      className="mobile-dock md:hidden"
      inert={hidden}
      initial={false}
      animate={{ y: hidden ? '110%' : '0%', opacity: hidden ? 0 : 1 }}
      transition={reduced ? { duration: 0 } : timing.quick}
    >
      <nav style={{ '--dock-count': sections.length } as React.CSSProperties} aria-label="Navegación móvil" {...dock.events}>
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
              animate={{ scaleX: dock.pressed && !reduced ? 1.065 : 1, scaleY: dock.pressed && !reduced ? 0.95 : 1 }}
              transition={springs.dock}
            />
          </motion.div>
        </div>
        {sections.map((item, index) => {
          const selected = index === dock.selected;
          return (
            <MotionButton
              key={item.id}
              onPointerDown={(event) => {
                prepareView(item.id === 'training' ? 'habits' : item.id);
                dock.begin(event, index);
              }}
              onClick={(event) => dock.click(index, event.detail)}
              aria-current={current === item.id ? 'page' : undefined}
              data-view={item.id}
              data-selected={selected}
              className="dock-item"
            >
              <DockIcon id={item.id} selected={selected} />
              <span className="dock-label">{item.label}</span>
            </MotionButton>
          );
        })}
      </nav>
    </motion.div>
  );
}
