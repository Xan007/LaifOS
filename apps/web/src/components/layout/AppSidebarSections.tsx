import {
  BookOpen,
  CheckSquare,
  Compass,
  Dumbbell,
  FileText,
  History,
  Leaf,
  ListChecks,
  NotebookPen,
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
  SidebarSectionGroup,
  SidebarStaggerItem,
} from './AppSidebarTreeList';
import { SidebarRow } from './SidebarRow';

const TRAINING_SUBS = [
  { id: 'routines', label: 'Rutinas', icon: ListChecks },
  { id: 'exercises', label: 'Ejercicios', icon: Dumbbell },
  { id: 'notes', label: 'Apuntes', icon: NotebookPen },
] as const;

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
  const { view, simpleView, journalSubView, habitsSubView, trainingSection, plansSubView } = data;
  const inJournal = !simpleView && view === 'journal';
  const inHabits = !simpleView && view === 'habits';
  const inPlans = !simpleView && view === 'plans';
  const entriesActive = inJournal && journalSubView === 'entries';
  const actionTransition = reduced ? { duration: 0.01 } : { duration: 0.13, ease: EASE_EDITORIAL };

  return (
    <nav aria-label="Espacios" className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-2.5 py-2">
      <SidebarSectionGroup title="Diario" open={sectionsOpen.journal} onToggle={() => onToggleSection('journal')}>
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
      </SidebarSectionGroup>

      <SidebarSectionGroup title="Hábitos" open={sectionsOpen.habits} onToggle={() => onToggleSection('habits')}>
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

        <SidebarStaggerItem index={1}>
          <SidebarBranchRow
            rowId="habits:training"
            label="Entreno"
            icon={<Dumbbell size={15} className="shrink-0" />}
            active={inHabits && habitsSubView === 'training' && !expanded.training}
            expanded={expanded.training}
            hasChildren
            expandLabel="Mostrar subsecciones de entreno"
            collapseLabel="Ocultar subsecciones de entreno"
            onPrepare={() => prepareView('habits')}
            onSelect={() => { onNavigate(); data.onSelectTraining(trainingSection); }}
            onToggleExpand={() => onToggleExpanded('training')}
          >
            <div className="space-y-0.5 pt-0.5">
              {TRAINING_SUBS.map((sub, index) => {
                const Icon = sub.icon;
                const active = inHabits && habitsSubView === 'training' && trainingSection === sub.id;
                return (
                  <SidebarStaggerItem key={sub.id} index={index}>
                    <SidebarRow
                      rowId={`training:${sub.id}`}
                      active={active}
                      onClick={() => { onNavigate(); data.onSelectTraining(sub.id); }}
                      icon={<Icon size={13} className="shrink-0 opacity-75" />}
                      className="sidebar-row--sub"
                    >
                      <span className="min-w-0 flex-1 truncate">{sub.label}</span>
                    </SidebarRow>
                  </SidebarStaggerItem>
                );
              })}
            </div>
          </SidebarBranchRow>
        </SidebarStaggerItem>
      </SidebarSectionGroup>

      <SidebarSectionGroup title="Planes" open={sectionsOpen.plans} onToggle={() => onToggleSection('plans')}>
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
      </SidebarSectionGroup>
    </nav>
  );
}
