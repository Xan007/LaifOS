import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EASE_EDITORIAL, timing } from '../../lib/motion';
import { useBackHandler } from '../../lib/navigation-history';
import { triggerHaptic } from '../../lib/sound-haptics';
import { AppSidebarContent } from './AppSidebarContent';
import type { AppSidebarData } from './AppSidebarTypes';
import type {
  SidebarExpandedLists,
  SidebarSectionKey,
  SidebarSectionsOpen,
} from './useAppSidebarState';

export function MobileSidebarDrawer({
  open,
  onClose,
  data,
  sectionsOpen,
  onToggleSection,
  expanded,
  onToggleExpanded,
}: {
  open: boolean;
  onClose: () => void;
  data: AppSidebarData;
  sectionsOpen: SidebarSectionsOpen;
  onToggleSection: (key: SidebarSectionKey) => void;
  expanded: SidebarExpandedLists;
  onToggleExpanded: (key: keyof SidebarExpandedLists) => void;
}) {
  const reduced = useReducedMotion();

  useBackHandler(open, onClose, 'mobile-sidebar-drawer');

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose, open]);

  if (typeof document === 'undefined') return null;

  const drawerTransition = reduced
    ? { duration: 0.01 }
    : { duration: 0.24, ease: EASE_EDITORIAL };

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="mobile-drawer-backdrop"
            aria-hidden="true"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={timing.quick}
            className="fixed inset-0 z-[70] bg-black/42 md:hidden"
          />
          <motion.aside
            key="mobile-drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Menú de navegación"
            initial={reduced ? { opacity: 0 } : { x: '-100%' }}
            animate={{ x: 0, opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { x: '-100%' }}
            transition={drawerTransition}
            drag="x"
            dragDirectionLock
            dragConstraints={{ left: -320, right: 0 }}
            dragElastic={{ left: 0.14, right: 0 }}
            onDragEnd={(_event, info) => {
              if (info.offset.x < -64 || info.velocity.x < -300) {
                triggerHaptic('light');
                onClose();
              }
            }}
            className="mobile-sidebar-drawer fixed inset-y-0 left-0 z-[75] flex w-[min(84vw,304px)] flex-col border-r border-[var(--line)] bg-[var(--bg-sidebar)] pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] text-[var(--ink)] md:hidden"
          >
            <AppSidebarContent
              data={data}
              sectionsOpen={sectionsOpen}
              onToggleSection={onToggleSection}
              expanded={expanded}
              onToggleExpanded={onToggleExpanded}
              onCollapse={onClose}
              onNavigate={() => {
                triggerHaptic('selection');
                onClose();
              }}
              mode="mobile"
            />
          </motion.aside>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
