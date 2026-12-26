import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { formatRelevantThoughtsForAi, type Thought } from '@laifos/core';
import {
  createWorkspaceHeaderStore,
  WorkspaceShellContext,
  type WorkspaceShellContextValue,
} from '../src/components/layout/WorkspaceHeaderContext';
import { WorkspaceTopHeader } from '../src/components/layout/WorkspaceTopHeader';
import { AppSidebarSections } from '../src/components/layout/AppSidebarSections';
import type { AppSidebarData } from '../src/components/layout/AppSidebarTypes';
import { ThoughtsMomentHero } from '../src/features/journal/thoughts/ThoughtsMomentHero';
import { ThoughtsListSection } from '../src/features/journal/thoughts/ThoughtsListSection';
import { ThoughtReadView } from '../src/features/journal/thoughts/ThoughtReadView';
import {
  getThoughtExcerpt,
  getThoughtHeadline,
  pickTodaySuggestedThought,
  searchThoughts,
} from '../src/features/journal/thoughts/thoughtContent';
import { QuickThoughtsSearch } from '../src/features/chat/QuickThoughtsSearch';
import { TodayView } from '../src/features/today/TodayView';
import { MoreMenuItems } from '../src/features/journal/MoreMenuItems';
import { JournalHistoryDockedPanel } from '../src/features/journal/JournalHistoryDrawer';

const SAMPLE_THOUGHTS: Thought[] = [
  {
    id: 'tho-1',
    title: 'Cuando quiero resolver todo hoy',
    body: '<p>No tengo que cerrar cada pendiente antes de dormir.</p><p>Solo elegir uno.</p>',
    topics: ['descanso', 'foco'],
    pinned: true,
    readWhen: 'Cuando el día se acelera',
    linkedEmotions: ['Ansiedad'],
    helpfulCount: 2,
    postscripts: [{ id: 'ps-1', text: 'Releído en viernes lluvioso', createdAt: '2026-12-20T10:00:00Z' }],
    createdAt: '2026-12-10T10:00:00Z',
    updatedAt: '2026-12-20T10:00:00Z',
  },
  {
    id: 'tho-2',
    title: '',
    body: '<p>Dormir temprano arregla la mitad de los problemas imaginarios.</p><p>Mañana lo veo con luz.</p>',
    topics: [],
    pinned: false,
    createdAt: '2026-12-12T10:00:00Z',
    updatedAt: '2026-12-12T10:00:00Z',
  },
];

function createShellValue(isDesktop = true): WorkspaceShellContextValue {
  return {
    isDesktop,
    collapsed: false,
    effectiveCollapsed: false,
    immersive: false,
    toggleCollapsed: vi.fn(),
    setTempAutoCollapsed: vi.fn(),
    headerStore: createWorkspaceHeaderStore(),
  };
}

function makeSidebarData(overrides: Partial<AppSidebarData> = {}): AppSidebarData {
  return {
    view: 'journal',
    simpleView: false,
    journalSubView: 'entries',
    habitsSubView: 'trees',
    trainingSection: 'routines',
    plansSubView: 'plans',
    trees: [],
    plans: [],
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

describe('Bloque 1 — Escritos UI, phantom hero fix, titles, and shell preservation', () => {
  it('renders nothing (zero phantom container) when thoughtsCount > 0 and recommended is null', () => {
    const html = renderToStaticMarkup(
      <ThoughtsMomentHero
        thoughtsCount={2}
        recommended={null}
        contextLabel=""
        manualMoments={[]}
        recentSource="none"
        reduced={false}
        onStartPreset={vi.fn()}
        onResetManual={vi.fn()}
        onRead={vi.fn()}
        onOpenPicker={vi.fn()}
        onNextOption={vi.fn()}
        onOpenAiPicker={vi.fn()}
      />,
    );
    expect(html).toBe('');
  });

  it('falls back cleanly to first body line without redundant "Escrito sin título" and shows metadata in list', () => {
    const untitled = SAMPLE_THOUGHTS[1]!;
    expect(getThoughtHeadline(untitled)).toBe('Dormir temprano arregla la mitad de los problemas imaginarios.');
    expect(getThoughtHeadline(untitled)).not.toContain('Escrito sin título');
    expect(getThoughtExcerpt(untitled)).toBe('Mañana lo veo con luz.');

    const listHtml = renderToStaticMarkup(
      <ThoughtsListSection
        filtered={SAMPLE_THOUGHTS}
        hasHelpful
        listSort="all"
        setListSort={vi.fn()}
        searchOpen={false}
        setSearchOpen={vi.fn()}
        query=""
        setQuery={vi.fn()}
        reduced={false}
        onSelectThought={vi.fn()}
      />,
    );
    expect(listHtml).not.toContain('Escrito sin título');
    expect(listHtml).toContain('Dormir temprano arregla la mitad de los problemas imaginarios.');
    expect(listHtml).toContain('1 posdata');
    expect(listHtml).toContain('descanso');
  });

  it('renders reading view with Me sirvió hoy, chronological posdatas, and desktop-hidden duplicate header', () => {
    const html = renderToStaticMarkup(
      <ThoughtReadView
        thought={SAMPLE_THOUGHTS[0]!}
        hideDesktopHeader
        onBack={vi.fn()}
        onEdit={vi.fn()}
        onTogglePin={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
        onMarkHelpful={vi.fn()}
        onAppendPostscript={vi.fn()}
      />,
    );
    expect(html).toContain('md:hidden');
    expect(html).toContain('De mí para mí');
    expect(html).toContain('Me sirvió hoy');
    expect(html).toContain('Añadir posdata');
    expect(html).toContain('Releído en viernes lluvioso');
  });
});

describe('Bloque 2 — Cross-app integrations (Ctrl+K, Entradas, Hoy, AI)', () => {
  it('searches across title, body, topics, and postscripts', () => {
    expect(searchThoughts(SAMPLE_THOUGHTS, 'viernes lluvioso').map((t) => t.id)).toEqual(['tho-1']);
    expect(searchThoughts(SAMPLE_THOUGHTS, 'problemas imaginarios').map((t) => t.id)).toEqual(['tho-2']);
    expect(searchThoughts(SAMPLE_THOUGHTS, 'foco').map((t) => t.id)).toEqual(['tho-1']);

    const searchHtml = renderToStaticMarkup(
      <QuickThoughtsSearch thoughts={SAMPLE_THOUGHTS} onSelect={vi.fn()} />,
    );
    expect(searchHtml).toContain('Buscar escritos');
  });

  it('offers discreet Guardar como escrito inside Entradas ... menu', () => {
    const html = renderToStaticMarkup(
      <MoreMenuItems
        forReread={false}
        focused={false}
        onEditDate={vi.fn()}
        onToggleReread={vi.fn()}
        onSaveAsThought={vi.fn()}
        onToggleFocus={vi.fn()}
        onInsertPrivate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(html).toContain('Guardar como escrito');
  });

  it('TodayView renders silent 1-line link only when suggestedThought exists (zero empty box)', () => {
    const emptyHtml = renderToStaticMarkup(
      <TodayView
        habits={[]}
        simpleView={false}
        onLogPositive={vi.fn()}
        onLogNegative={vi.fn()}
        onOpenJournal={vi.fn()}
        onOpenHabits={vi.fn()}
        suggestedThought={null}
        onOpenThought={vi.fn()}
      />,
    );
    expect(emptyHtml).not.toContain('Algo que te dejaste escrito');

    const suggested = pickTodaySuggestedThought(SAMPLE_THOUGHTS, []);
    expect(suggested?.id).toBe('tho-1');

    const withSuggestionHtml = renderToStaticMarkup(
      <TodayView
        habits={[]}
        simpleView={false}
        onLogPositive={vi.fn()}
        onLogNegative={vi.fn()}
        onOpenJournal={vi.fn()}
        onOpenHabits={vi.fn()}
        suggestedThought={suggested}
        onOpenThought={vi.fn()}
      />,
    );
    expect(withSuggestionHtml).toContain('Algo que te dejaste escrito:');
    expect(withSuggestionHtml).toContain('Cuando quiero resolver todo hoy');
  });

  it('formats relevant user escritos transparently for AI context', () => {
    const formatted = formatRelevantThoughtsForAi([
      { title: 'Ancla calma', anchorQuote: 'Respira lento', tinyStep: 'Beber agua' },
    ]);
    expect(formatted).toContain('Ancla calma');
    expect(formatted).toContain('Respira lento');
    expect(formatted).toContain('Beber agua');
  });
});

describe('Bloque 3 — Left-side Historial relocation in Diario → Entradas', () => {
  it('renders leadingActions (Historial trigger) on the LEFT before breadcrumbs in WorkspaceTopHeader', () => {
    const shell = createShellValue(true);
    shell.headerStore.set('journal-entries', {
      leadingActions: <button type="button" aria-label="Historial de entradas">Historial</button>,
      breadcrumbs: [
        { id: 'journal', label: 'Diario' },
        { id: 'entries', label: 'Entradas' },
      ],
      actions: <button type="button">Nueva</button>,
    });

    const html = renderToStaticMarkup(
      <WorkspaceShellContext.Provider value={shell}>
        <WorkspaceTopHeader />
      </WorkspaceShellContext.Provider>,
    );
    const historyIdx = html.indexOf('Historial de entradas');
    const breadcrumbIdx = html.indexOf('Ubicación actual');
    const newBtnIdx = html.indexOf('>Nueva<');
    expect(historyIdx).toBeGreaterThan(-1);
    expect(historyIdx).toBeLessThan(breadcrumbIdx);
    expect(breadcrumbIdx).toBeLessThan(newBtnIdx);
  });

  it('renders wide-desktop docked Historial anchored to the LEFT with matte border-r divider', () => {
    const html = renderToStaticMarkup(
      <JournalHistoryDockedPanel open onClose={vi.fn()}>
        <div>Lista intacta</div>
      </JournalHistoryDockedPanel>,
    );
    expect(html).toContain('data-history-placement="left-docked"');
    expect(html).toContain('border-r');
    expect(html).toContain('Lista intacta');
    expect(html).not.toContain('right-0');
  });

  it('exposes quick Historial toggle button on active Entradas row in AppSidebar', () => {
    const html = renderToStaticMarkup(
      <AppSidebarSections
        data={makeSidebarData({ view: 'journal', journalSubView: 'entries' })}
        sectionsOpen={{ journal: true, habits: true, plans: true }}
        onToggleSection={vi.fn()}
        expanded={{ trees: false, training: false, plans: false }}
        onToggleExpanded={vi.fn()}
        onNavigate={vi.fn()}
      />,
    );
    expect(html).toContain('Alternar historial de entradas');
    expect(html).toContain('Historial de entradas (Alt+H)');
  });
});
