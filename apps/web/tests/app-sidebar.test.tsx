import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SIDEBAR_COLLAPSED_KEY,
  SIDEBAR_SECTIONS_KEY,
  computeEffectiveSidebarCollapsed,
  isSidebarToggleShortcut,
  readStoredBool,
  readStoredJson,
  writeStoredBool,
  writeStoredJson,
} from '../src/components/layout/useAppSidebarState';
import { AppSidebar } from '../src/components/layout/AppSidebar';
import { AppSidebarContent } from '../src/components/layout/AppSidebarContent';
import { MobileWorkspaceHeader } from '../src/components/layout/MobileWorkspaceHeader';
import { WorkspaceTopHeader } from '../src/components/layout/WorkspaceTopHeader';
import { JournalHistoryDockedPanel } from '../src/features/journal/JournalHistoryDrawer';
import {
  WorkspaceShellContext,
  createWorkspaceHeaderStore,
} from '../src/components/layout/WorkspaceHeaderContext';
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
    onOpenSearch: vi.fn(),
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

describe('AppSidebar state, persistence, immersive mode & WorkspaceTopHeader', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const map = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        localStorage: {
          getItem: (k: string) => map.get(k) ?? null,
          setItem: (k: string, v: string) => { map.set(k, v); },
          clear: () => map.clear(),
        },
      },
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: originalWindow,
    });
  });

  it('persists collapsed state and section collapse state in localStorage', () => {
    expect(readStoredBool(SIDEBAR_COLLAPSED_KEY, false)).toBe(false);
    writeStoredBool(SIDEBAR_COLLAPSED_KEY, true);
    expect(readStoredBool(SIDEBAR_COLLAPSED_KEY, false)).toBe(true);

    writeStoredJson(SIDEBAR_SECTIONS_KEY, { journal: false, habits: true, plans: true });
    expect(readStoredJson(SIDEBAR_SECTIONS_KEY, { journal: true, habits: true, plans: true })).toEqual({
      journal: false,
      habits: true,
      plans: true,
    });
  });

  it('auto-hides in immersive mode and restores exact previous open/collapsed state', () => {
    // Open before immersive -> hidden during immersive -> open again on exit
    expect(computeEffectiveSidebarCollapsed({ collapsed: false, immersive: false })).toBe(false);
    expect(computeEffectiveSidebarCollapsed({ collapsed: false, immersive: true })).toBe(true);
    expect(computeEffectiveSidebarCollapsed({ collapsed: false, immersive: false })).toBe(false);

    // Manually collapsed before immersive -> remains collapsed on exit
    expect(computeEffectiveSidebarCollapsed({ collapsed: true, immersive: true })).toBe(true);
    expect(computeEffectiveSidebarCollapsed({ collapsed: true, immersive: false })).toBe(true);
  });

  it('recognizes Ctrl+\\ and Cmd+\\ shortcuts and respects defaultPrevented', () => {
    expect(isSidebarToggleShortcut({ key: '\\', ctrlKey: true, metaKey: false })).toBe(true);
    expect(isSidebarToggleShortcut({ key: '\\', ctrlKey: false, metaKey: true })).toBe(true);
    expect(isSidebarToggleShortcut({ key: '\\', ctrlKey: true, metaKey: false, defaultPrevented: true })).toBe(false);
    expect(isSidebarToggleShortcut({ key: 'k', ctrlKey: true, metaKey: false })).toBe(false);
  });

  it('renders capped 5 inline items + Ver todos, clean 2-control footer, Mis planes without echo, and Ctrl+K search', () => {
    const html = renderToStaticMarkup(
      <AppSidebar
        data={makeSidebarData({
          syncIndicator: { state: 'idle', label: 'Sincronización al día' },
        })}
        collapsed={false}
        immersive={false}
        sectionsOpen={{ journal: true, habits: true, plans: true }}
        onToggleSection={vi.fn()}
        expanded={{ trees: true, plans: true, training: true }}
        onToggleExpanded={vi.fn()}
        onCollapse={vi.fn()}
        peeking={false}
        onEdgeEnter={vi.fn()}
        onEdgeLeave={vi.fn()}
        onPeekEnter={vi.fn()}
        onPeekLeave={vi.fn()}
        closePeek={vi.fn()}
      />,
    );

    expect(html).toContain('Buscar o preguntar');
    expect(html).toContain('Ctrl+K');
    expect(html).toContain('Tomar agua');
    expect(html).not.toContain('Sexto árbol');
    expect(html).toContain('Ver todos (6)');
    expect(html).toContain('Mis planes');
    expect(html).toContain('Ajustes');
    expect(html).toContain('Apariencia');
    expect(html).toContain('Ajustes — Sincronizado');
    expect(html).not.toContain('Despejar vista');
    expect(html).not.toContain('Mascotas de escritorio');
  });

  it('renders inline PanelLeftOpen in WorkspaceTopHeader when collapsed and omits header on mobile or immersive', () => {
    const store = createWorkspaceHeaderStore();
    store.set('test', {
      breadcrumbs: [
        { id: 'habits', label: 'Hábitos' },
        { id: 'trees', label: 'Árboles' },
      ],
      actions: <button type="button">Plantar árbol</button>,
    });

    const collapsedDesktop = renderToStaticMarkup(
      <WorkspaceShellContext.Provider
        value={{
          isDesktop: true,
          collapsed: true,
          effectiveCollapsed: true,
          immersive: false,
          toggleCollapsed: vi.fn(),
          setTempAutoCollapsed: vi.fn(),
          headerStore: store,
        }}
      >
        <WorkspaceTopHeader />
      </WorkspaceShellContext.Provider>,
    );
    expect(collapsedDesktop).toContain('Mostrar barra lateral');
    expect(collapsedDesktop).toContain('Hábitos');
    expect(collapsedDesktop).toContain('Plantar árbol');

    const mobileHtml = renderToStaticMarkup(
      <WorkspaceShellContext.Provider
        value={{
          isDesktop: false,
          collapsed: false,
          effectiveCollapsed: false,
          immersive: false,
          toggleCollapsed: vi.fn(),
          setTempAutoCollapsed: vi.fn(),
          headerStore: store,
        }}
      >
        <WorkspaceTopHeader />
      </WorkspaceShellContext.Provider>,
    );
    expect(mobileHtml).toBe('');

    const immersiveHtml = renderToStaticMarkup(
      <WorkspaceShellContext.Provider
        value={{
          isDesktop: true,
          collapsed: false,
          effectiveCollapsed: true,
          immersive: true,
          toggleCollapsed: vi.fn(),
          setTempAutoCollapsed: vi.fn(),
          headerStore: store,
        }}
      >
        <WorkspaceTopHeader />
      </WorkspaceShellContext.Provider>,
    );
    expect(immersiveHtml).toBe('');
  });

  it('renders clean MobileWorkspaceHeader with drawer trigger and hides Ctrl+K hint inside mobile drawer', () => {
    const data = makeSidebarData({ view: 'habits' });
    const headerHtml = renderToStaticMarkup(
      <MobileWorkspaceHeader data={data} immersive={false} onOpenDrawer={vi.fn()} />,
    );
    expect(headerHtml).toContain('Abrir menú');
    expect(headerHtml).toContain('Hábitos');
    expect(headerHtml).toContain('Apariencia');
    expect(headerHtml).toContain('Buscar o preguntar');

    const hiddenImmersive = renderToStaticMarkup(
      <MobileWorkspaceHeader data={data} immersive={true} onOpenDrawer={vi.fn()} />,
    );
    expect(hiddenImmersive).toBe('');

    const mobileDrawerContent = renderToStaticMarkup(
      <AppSidebarContent
        data={data}
        sectionsOpen={{ journal: true, habits: true, plans: true }}
        onToggleSection={vi.fn()}
        expanded={{ trees: true, plans: true, training: true }}
        onToggleExpanded={vi.fn()}
        onCollapse={vi.fn()}
        onNavigate={vi.fn()}
        mode="mobile"
      />,
    );
    expect(mobileDrawerContent).toContain('Cerrar menú');
    expect(mobileDrawerContent).toContain('Buscar o preguntar');
    expect(mobileDrawerContent).not.toContain('Ctrl+K');
  });

  it('maintains active layoutId pill with accent bar across views and preserves aria-expanded on accordions', () => {
    const todayHtml = renderToStaticMarkup(
      <AppSidebar
        data={makeSidebarData({ view: 'today' })}
        collapsed={false}
        immersive={false}
        sectionsOpen={{ journal: true, habits: false, plans: true }}
        onToggleSection={vi.fn()}
        expanded={{ trees: true, plans: false, training: false }}
        onToggleExpanded={vi.fn()}
        onCollapse={vi.fn()}
        peeking={false}
        onEdgeEnter={vi.fn()}
        onEdgeLeave={vi.fn()}
        onPeekEnter={vi.fn()}
        onPeekLeave={vi.fn()}
        closePeek={vi.fn()}
      />,
    );

    expect(todayHtml).toContain('data-layout-id="laifos-sidebar-active"');
    expect(todayHtml).toContain('data-sidebar-accent-bar="true"');
    expect(todayHtml).toContain('aria-expanded="true"');
    expect(todayHtml).toContain('aria-expanded="false"');
    // Habits section collapsed -> its children are not rendered
    expect(todayHtml).not.toContain('Árboles');
    // Plans section open, but sub-list collapsed -> Mis planes visible, item hidden
    expect(todayHtml).toContain('Mis planes');
    expect(todayHtml).not.toContain('Ordenar la cama');

    // Switching view to Journal -> Entradas keeps single active pill with layoutId
    const journalHtml = renderToStaticMarkup(
      <AppSidebar
        data={makeSidebarData({ view: 'journal', journalSubView: 'entries' })}
        collapsed={false}
        immersive={false}
        sectionsOpen={{ journal: true, habits: true, plans: true }}
        onToggleSection={vi.fn()}
        expanded={{ trees: true, plans: true, training: true }}
        onToggleExpanded={vi.fn()}
        onCollapse={vi.fn()}
        peeking={false}
        onEdgeEnter={vi.fn()}
        onEdgeLeave={vi.fn()}
        onPeekEnter={vi.fn()}
        onPeekLeave={vi.fn()}
        closePeek={vi.fn()}
      />,
    );
    const activePillMatches = journalHtml.match(/data-layout-id="laifos-sidebar-active"/g) ?? [];
    expect(activePillMatches).toHaveLength(1);
    expect(journalHtml).toContain('Alternar historial de entradas');
  });

  it('preserves constant fixed widths during Ctrl+\\ sidebar collapse and docked Historial panel', () => {
    const collapsedHtml = renderToStaticMarkup(
      <AppSidebar
        data={makeSidebarData({ view: 'plans', plansSubView: 'shopping' })}
        collapsed
        immersive={false}
        sectionsOpen={{ journal: true, habits: true, plans: true }}
        onToggleSection={vi.fn()}
        expanded={{ trees: true, plans: true, training: true }}
        onToggleExpanded={vi.fn()}
        onCollapse={vi.fn()}
        peeking={false}
        onEdgeEnter={vi.fn()}
        onEdgeLeave={vi.fn()}
        onPeekEnter={vi.fn()}
        onPeekLeave={vi.fn()}
        closePeek={vi.fn()}
      />,
    );
    expect(collapsedHtml).toContain('data-collapsed="true"');
    expect(collapsedHtml).toContain('w-[244px]');
    expect(collapsedHtml).toContain('inert=""');

    const dockedHistoryHtml = renderToStaticMarkup(
      <JournalHistoryDockedPanel open onClose={vi.fn()}>
        <div>Entradas pasadas</div>
      </JournalHistoryDockedPanel>,
    );
    expect(dockedHistoryHtml).toContain('data-history-placement="left-docked"');
    expect(dockedHistoryHtml).toContain('w-[308px]');
    expect(dockedHistoryHtml).toContain('Entradas pasadas');
  });
});
