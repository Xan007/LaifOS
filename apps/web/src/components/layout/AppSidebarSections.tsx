import {
  BookOpen,
  CheckSquare,
  ChevronDown,
  ChevronRight,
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
import { prepareView } from '../../features/shell/viewModules';
import type {
  SidebarExpandedLists,
  SidebarSectionKey,
  SidebarSectionsOpen,
} from './useAppSidebarState';
import type { AppSidebarData } from './AppSidebarTypes';
import { SidebarInlineItemList, SidebarSectionGroup } from './AppSidebarTreeList';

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
  const { view, simpleView, journalSubView, habitsSubView, trainingSection, plansSubView } = data;
  const inJournal = !simpleView && view === 'journal';
  const inHabits = !simpleView && view === 'habits';
  const inPlans = !simpleView && view === 'plans';

  return (
    <nav aria-label="Espacios" className="min-h-0 flex-1 space-y-4 overflow-y-auto px-2.5 py-2">
      <SidebarSectionGroup title="Diario" open={sectionsOpen.journal} onToggle={() => onToggleSection('journal')}>
        <div className="sidebar-row-group relative flex items-center">
          <button
            type="button"
            onPointerEnter={() => prepareView('journal')}
            onFocus={() => prepareView('journal')}
            data-active={inJournal && journalSubView === 'entries'}
            aria-current={inJournal && journalSubView === 'entries' ? 'page' : undefined}
            title={inJournal && journalSubView === 'entries' ? 'Mostrar u ocultar historial (Alt+H)' : undefined}
            onClick={() => {
              onNavigate();
              if (inJournal && journalSubView === 'entries') {
                window.dispatchEvent(new CustomEvent('laifos:toggle-journal-history'));
              } else {
                data.onSelectJournal('entries');
              }
            }}
            className={`sidebar-row ${inJournal && journalSubView === 'entries' ? 'pr-14' : 'pr-8'}`}
          >
            <BookOpen size={15} className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">Entradas</span>
          </button>
          <div className="absolute right-1 flex items-center gap-0.5">
            {inJournal && journalSubView === 'entries' && (
              <button
                type="button"
                aria-label="Alternar historial de entradas"
                title="Historial de entradas (Alt+H)"
                onClick={(e) => {
                  e.stopPropagation();
                  window.dispatchEvent(new CustomEvent('laifos:toggle-journal-history'));
                }}
                className="grid size-6 cursor-pointer place-items-center rounded-md text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <History size={13} />
              </button>
            )}
            <button
              type="button"
              aria-label="Nueva entrada"
              title="Nueva entrada"
              onClick={(e) => { e.stopPropagation(); onNavigate(); data.onNewJournalEntry(); }}
              className="sidebar-row-quick-add grid size-6 cursor-pointer place-items-center rounded-md text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
            >
              <Plus size={13} />
            </button>
          </div>
        </div>

        <button
          type="button"
          onPointerEnter={() => prepareView('journal')}
          data-active={inJournal && journalSubView === 'thoughts'}
          aria-current={inJournal && journalSubView === 'thoughts' ? 'page' : undefined}
          onClick={() => { onNavigate(); data.onSelectJournal('thoughts'); }}
          className="sidebar-row"
        >
          <FileText size={15} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">Escritos</span>
        </button>

        <button
          type="button"
          onPointerEnter={() => prepareView('journal')}
          data-active={inJournal && journalSubView === 'map'}
          aria-current={inJournal && journalSubView === 'map' ? 'page' : undefined}
          onClick={() => { onNavigate(); data.onSelectJournal('map'); }}
          className="sidebar-row"
        >
          <Compass size={15} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">Mapa</span>
        </button>
      </SidebarSectionGroup>

      <SidebarSectionGroup title="Hábitos" open={sectionsOpen.habits} onToggle={() => onToggleSection('habits')}>
        <div className="sidebar-row-group relative flex items-center">
          <button
            type="button"
            onPointerEnter={() => prepareView('habits')}
            onFocus={() => prepareView('habits')}
            data-active={inHabits && habitsSubView === 'trees' && data.trees.length === 0}
            aria-current={inHabits && habitsSubView === 'trees' && data.trees.length === 0 ? 'page' : undefined}
            onClick={() => { onNavigate(); data.onSelectTrees(); }}
            className="sidebar-row pr-14"
          >
            <Leaf size={15} className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">Árboles</span>
          </button>
          <div className="absolute right-1 flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Plantar árbol"
              title="Plantar árbol"
              onClick={(e) => { e.stopPropagation(); onNavigate(); data.onNewTree(); }}
              className="sidebar-row-quick-add grid size-6 cursor-pointer place-items-center rounded-md text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
            >
              <Plus size={13} />
            </button>
            {data.trees.length > 0 && (
              <button
                type="button"
                aria-label={expanded.trees ? 'Ocultar árboles' : 'Mostrar árboles'}
                aria-expanded={expanded.trees}
                onClick={() => onToggleExpanded('trees')}
                className="grid size-6 cursor-pointer place-items-center rounded-md text-[var(--ink-faint)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                {expanded.trees ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>
            )}
          </div>
        </div>
        {expanded.trees && (
          <SidebarInlineItemList
            items={data.trees}
            activeId={data.selectedTreeId}
            sectionActive={inHabits && habitsSubView === 'trees'}
            onSelect={(id) => { onNavigate(); data.onSelectTrees(id); }}
          />
        )}

        <div className="relative flex items-center">
          <button
            type="button"
            onPointerEnter={() => prepareView('habits')}
            data-active={inHabits && habitsSubView === 'training' && !expanded.training}
            onClick={() => { onNavigate(); data.onSelectTraining(trainingSection); }}
            className="sidebar-row pr-8"
          >
            <Dumbbell size={15} className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">Entreno</span>
          </button>
          <button
            type="button"
            aria-label={expanded.training ? 'Ocultar subsecciones de entreno' : 'Mostrar subsecciones de entreno'}
            aria-expanded={expanded.training}
            onClick={() => onToggleExpanded('training')}
            className="absolute right-1 grid size-6 cursor-pointer place-items-center rounded-md text-[var(--ink-faint)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            {expanded.training ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>
        </div>
        {expanded.training && (
          <div className="space-y-0.5 pt-0.5">
            {(
              [
                { id: 'routines', label: 'Rutinas', icon: ListChecks },
                { id: 'exercises', label: 'Ejercicios', icon: Dumbbell },
                { id: 'notes', label: 'Apuntes', icon: NotebookPen },
              ] as const
            ).map((sub) => {
              const Icon = sub.icon;
              const active = inHabits && habitsSubView === 'training' && trainingSection === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  data-active={active}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => { onNavigate(); data.onSelectTraining(sub.id); }}
                  className="sidebar-row sidebar-row--sub"
                >
                  <Icon size={13} className="shrink-0 opacity-75" />
                  <span className="min-w-0 flex-1 truncate">{sub.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </SidebarSectionGroup>

      <SidebarSectionGroup title="Planes" open={sectionsOpen.plans} onToggle={() => onToggleSection('plans')}>
        <div className="sidebar-row-group relative flex items-center">
          <button
            type="button"
            onPointerEnter={() => prepareView('plans')}
            onFocus={() => prepareView('plans')}
            data-active={inPlans && plansSubView === 'plans' && data.plans.length === 0}
            aria-current={inPlans && plansSubView === 'plans' && data.plans.length === 0 ? 'page' : undefined}
            onClick={() => { onNavigate(); data.onSelectPlans('plans'); }}
            className="sidebar-row pr-14"
          >
            <StickyNote size={15} className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">Mis planes</span>
          </button>
          <div className="absolute right-1 flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Nuevo plan"
              title="Nuevo plan"
              onClick={(e) => { e.stopPropagation(); onNavigate(); data.onNewPlan(); }}
              className="sidebar-row-quick-add grid size-6 cursor-pointer place-items-center rounded-md text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
            >
              <Plus size={13} />
            </button>
            {data.plans.length > 0 && (
              <button
                type="button"
                aria-label={expanded.plans ? 'Ocultar planes' : 'Mostrar planes'}
                aria-expanded={expanded.plans}
                onClick={() => onToggleExpanded('plans')}
                className="grid size-6 cursor-pointer place-items-center rounded-md text-[var(--ink-faint)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                {expanded.plans ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>
            )}
          </div>
        </div>
        {expanded.plans && (
          <SidebarInlineItemList
            items={data.plans}
            activeId={data.selectedPlanId}
            sectionActive={inPlans && plansSubView === 'plans'}
            onSelect={(id) => { onNavigate(); data.onSelectPlans('plans', id); }}
          />
        )}

        <button
          type="button"
          onPointerEnter={() => prepareView('plans')}
          data-active={inPlans && plansSubView === 'pending'}
          aria-current={inPlans && plansSubView === 'pending' ? 'page' : undefined}
          onClick={() => { onNavigate(); data.onSelectPlans('pending'); }}
          className="sidebar-row"
        >
          <CheckSquare size={15} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">Pendientes</span>
        </button>

        <button
          type="button"
          onPointerEnter={() => prepareView('plans')}
          data-active={inPlans && plansSubView === 'shopping'}
          aria-current={inPlans && plansSubView === 'shopping' ? 'page' : undefined}
          onClick={() => { onNavigate(); data.onSelectPlans('shopping'); }}
          className="sidebar-row"
        >
          <ShoppingBasket size={15} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">Compras</span>
        </button>
      </SidebarSectionGroup>
    </nav>
  );
}
