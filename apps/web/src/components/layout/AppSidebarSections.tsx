import {
  BookOpen,
  CheckSquare,
  Compass,
  FileText,
  History,
  Leaf,
  Plus,
  ShoppingBasket,
  StickyNote,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { prepareView } from '../../features/shell/viewModules';
import { EASE_EDITORIAL } from '../../lib/motion';
import type {
  SidebarExpandedLists,
  SidebarSectionKey,
  SidebarSectionsOpen,
} from './useAppSidebarState';
import type { AppSidebarData } from './AppSidebarTypes';
import {
  SidebarBranchRow,
  SidebarInlineItemList,
  SidebarStaggerItem,
} from './AppSidebarTreeList';
import { SidebarRow } from './SidebarRow';

export function AppSidebarSections({
  data,
  sectionsOpen,
  onToggleSection,
  expanded,
  onToggleExpanded,
  onNavigate,
}: {
  data: AppSidebarData;
  sectionsOpen: SidebarSectionsOpen;
  onToggleSection: (key: SidebarSectionKey) => void;
  expanded: SidebarExpandedLists;
  onToggleExpanded: (key: keyof SidebarExpandedLists) => void;
  onNavigate: () => void;
}) {
  const reduced = useReducedMotion();
  const { view, simpleView, journalSubView, habitsSubView, plansSubView } = data;
  const inJournal = !simpleView && view === 'journal';
  const inHabits = !simpleView && view === 'habits';
  const inPlans = !simpleView && view === 'plans';
  const entriesActive = inJournal && journalSubView === 'entries';
  const actionTransition = reduced ? { duration: 0.01 } : { duration: 0.13, ease: EASE_EDITORIAL };

  return (
    <div className="space-y-0.5 px-2.5">
      <SidebarBranchRow rowId="journal" label="Diario" icon={<BookOpen size={16} />}
        active={inJournal && !sectionsOpen.journal}
        expanded={sectionsOpen.journal} hasChildren
        expandLabel="Mostrar opciones de Diario" collapseLabel="Ocultar opciones de Diario"
        onPrepare={() => prepareView('journal')} onToggleExpand={() => onToggleSection('journal')}
        onSelect={() => { onNavigate(); data.onSelectJournal('entries'); }}>
        <div className="sidebar-children">
          <SidebarStaggerItem index={0}>
            <div className="sidebar-row-group relative flex items-center">
              <SidebarRow
                rowId="journal:entries"
                active={entriesActive}
                title={entriesActive ? 'Mostrar u ocultar historial (Alt+H)' : undefined}
                onPointerEnter={() => prepareView('journal')}
                onFocus={() => prepareView('journal')}
                onClick={() => {
                  onNavigate();
                  if (entriesActive) {
                    window.dispatchEvent(new CustomEvent('laifos:toggle-journal-history'));
                  } else {
                    data.onSelectJournal('entries');
                  }
                }}
                icon={<BookOpen size={15} className="shrink-0" />}
                className={entriesActive ? 'pr-14' : 'pr-8'}
              >
                <span className="min-w-0 flex-1 truncate">Entradas</span>
              </SidebarRow>
              <div className="absolute right-1 z-20 flex items-center gap-0.5">
                <AnimatePresence initial={false}>
                  {entriesActive && (
                    <motion.button
                      key="entries-history-btn"
                      type="button"
                      data-motion-control="true"
                      aria-label="Alternar historial de entradas"
                      title="Historial de entradas (Alt+H)"
                      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
                      whileTap={reduced ? undefined : { scale: 0.94 }}
                      transition={actionTransition}
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigate();
                        window.dispatchEvent(new CustomEvent('laifos:toggle-journal-history'));
                      }}
                      className="grid size-6 cursor-pointer place-items-center rounded-md text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                    >
                      <History size={13} />
                    </motion.button>
                  )}
                </AnimatePresence>
                <button
                  type="button"
                  aria-label="Nueva entrada"
                  title="Nueva entrada"
                  onClick={(e) => { e.stopPropagation(); onNavigate(); data.onNewJournalEntry(); }}
                  className="sidebar-row-quick-add grid size-6 cursor-pointer place-items-center rounded-md text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] active:scale-[0.94]"
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>
          </SidebarStaggerItem>

          <SidebarStaggerItem index={1}>
            <SidebarRow
              rowId="journal:thoughts"
              active={inJournal && journalSubView === 'thoughts'}
              onPointerEnter={() => prepareView('journal')}
              onClick={() => { onNavigate(); data.onSelectJournal('thoughts'); }}
              icon={<FileText size={15} className="shrink-0" />}
            >
              <span className="min-w-0 flex-1 truncate">Escritos</span>
            </SidebarRow>
          </SidebarStaggerItem>

          <SidebarStaggerItem index={2}>
            <SidebarRow
              rowId="journal:map"
              active={inJournal && journalSubView === 'map'}
              onPointerEnter={() => prepareView('journal')}
              onClick={() => { onNavigate(); data.onSelectJournal('map'); }}
              icon={<Compass size={15} className="shrink-0" />}
            >
              <span className="min-w-0 flex-1 truncate">Mapa</span>
            </SidebarRow>
          </SidebarStaggerItem>
        </div>
      </SidebarBranchRow>

      <SidebarBranchRow rowId="habits" label="Hábitos" icon={<Leaf size={16} />}
        active={inHabits && habitsSubView === 'trees' && !sectionsOpen.habits}
        expanded={sectionsOpen.habits} hasChildren
        expandLabel="Mostrar opciones de Hábitos" collapseLabel="Ocultar opciones de Hábitos"
        onPrepare={() => prepareView('habits')} onToggleExpand={() => onToggleSection('habits')}
        onSelect={() => { onNavigate(); data.onSelectTrees(); }}>
        <div className="sidebar-children">
          <SidebarStaggerItem index={0}>
            <SidebarBranchRow
              rowId="habits:trees"
              label="Árboles"
              icon={<Leaf size={15} className="shrink-0" />}
              active={inHabits && habitsSubView === 'trees' && (!expanded.trees || !data.trees.some(tree => tree.id === data.selectedTreeId))}
              expanded={expanded.trees}
              hasChildren={data.trees.length > 0}
              expandLabel="Mostrar árboles"
              collapseLabel="Ocultar árboles"
              addLabel="Plantar árbol"
              onPrepare={() => prepareView('habits')}
              onSelect={() => { onNavigate(); data.onSelectTrees(); }}
              onAdd={() => { onNavigate(); data.onNewTree(); }}
              onToggleExpand={() => onToggleExpanded('trees')}
            >
              <SidebarInlineItemList
                prefix="tree"
                items={data.trees}
                activeId={data.selectedTreeId}
                sectionActive={inHabits && habitsSubView === 'trees'}
                onSelect={(id) => { onNavigate(); data.onSelectTrees(id); }}
              />
            </SidebarBranchRow>
          </SidebarStaggerItem>

        </div>
      </SidebarBranchRow>

      <SidebarBranchRow rowId="plans" label="Planes" icon={<StickyNote size={16} />}
        active={inPlans && !sectionsOpen.plans}
        expanded={sectionsOpen.plans} hasChildren
        expandLabel="Mostrar opciones de Planes" collapseLabel="Ocultar opciones de Planes"
        onPrepare={() => prepareView('plans')} onToggleExpand={() => onToggleSection('plans')}
        onSelect={() => { onNavigate(); data.onSelectPlans('plans'); }}>
        <div className="sidebar-children">
          <SidebarStaggerItem index={0}>
            <SidebarBranchRow
              rowId="plans:plans"
              label="Mis planes"
              icon={<StickyNote size={15} className="shrink-0" />}
              active={inPlans && plansSubView === 'plans' && (!expanded.plans || !data.plans.some(plan => plan.id === data.selectedPlanId))}
              expanded={expanded.plans}
              hasChildren={data.plans.length > 0}
              hasAttention={data.plans.some((p) => p.dueToday)}
              expandLabel="Mostrar planes"
              collapseLabel="Ocultar planes"
              addLabel="Nuevo plan"
              onPrepare={() => prepareView('plans')}
              onSelect={() => { onNavigate(); data.onSelectPlans('plans'); }}
              onAdd={() => { onNavigate(); data.onNewPlan(); }}
              onToggleExpand={() => onToggleExpanded('plans')}
            >
              <SidebarInlineItemList
                prefix="plan"
                items={data.plans}
                activeId={data.selectedPlanId}
                sectionActive={inPlans && plansSubView === 'plans'}
                onSelect={(id) => { onNavigate(); data.onSelectPlans('plans', id); }}
              />
            </SidebarBranchRow>
          </SidebarStaggerItem>

          <SidebarStaggerItem index={1}>
            <SidebarRow
              rowId="plans:pending"
              active={inPlans && plansSubView === 'pending'}
              onPointerEnter={() => prepareView('plans')}
              onClick={() => { onNavigate(); data.onSelectPlans('pending'); }}
              icon={<CheckSquare size={15} className="shrink-0" />}
            >
              <span className="min-w-0 flex-1 truncate">Pendientes</span>
            </SidebarRow>
          </SidebarStaggerItem>

          <SidebarStaggerItem index={2}>
            <SidebarRow
              rowId="plans:shopping"
              active={inPlans && plansSubView === 'shopping'}
              onPointerEnter={() => prepareView('plans')}
              onClick={() => { onNavigate(); data.onSelectPlans('shopping'); }}
              icon={<ShoppingBasket size={15} className="shrink-0" />}
            >
              <span className="min-w-0 flex-1 truncate">Compras</span>
            </SidebarRow>
          </SidebarStaggerItem>
        </div>
      </SidebarBranchRow>
    </div>
  );
}
