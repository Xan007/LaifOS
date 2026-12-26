import { vi } from 'vitest';







import type { AppSidebarData } from '../src/components/layout/AppSidebarTypes';

function makeSidebarData(overrides: Partial<AppSidebarData> = {}): AppSidebarData {
  return {
    view: 'today',
    simpleView: false,
    journalSubView: 'entries',
    habitsSubView: 'trees',
    trainingSection: 'routines',
    plansSubView: 'plans',
    trees: [
      { id: 't1', label: 'Tomar agua', dotColor: '#4a9' },
      { id: 't2', label: 'Salir a la luz', dotColor: '#48c' },
      { id: 't3', label: 'Estirar 5 min', dotColor: '#8a5' },
      { id: 't4', label: 'Leer', dotColor: '#a64' },
      { id: 't5', label: 'Dormir antes', dotColor: '#76c' },
      { id: 't6', label: 'Sexto árbol', dotColor: '#999' },
    ],
    selectedTreeId: 't1',
    plans: [{ id: 'p1', label: 'Ordenar la cama', dotColor: '#5aa' }],
    selectedPlanId: 'p1',
    themeOpen: false,
    onSelectToday: vi.fn(),
    onOpenAssistant: vi.fn(), onOpenSearch: vi.fn(),
    onSelectJournal: vi.fn(),
    onNewJournalEntry: vi.fn(),
    onSelectTrees: vi.fn(),
    onNewTree: vi.fn(),
    onSelectTraining: vi.fn(),
    onSelectPlans: vi.fn(),
    onNewPlan: vi.fn(),
    onToggleSimpleView: vi.fn(),
    onToggleTheme: vi.fn(),
    onOpenSettings: vi.fn(),
    ...overrides,
  };
}


export { makeSidebarData };
