import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppSidebar } from '../src/components/layout/AppSidebar';
import { AppSidebarContent } from '../src/components/layout/AppSidebarContent';
import { MobileWorkspaceHeader } from '../src/components/layout/MobileWorkspaceHeader';
import { WorkspaceTopHeader } from '../src/components/layout/WorkspaceTopHeader';
import { JournalHistoryDockedPanel } from '../src/features/journal/JournalHistoryDrawer';

import type { AppSidebarData } from '../src/components/layout/AppSidebarTypes';

import { makeSidebarData } from "./workspace-headerFixtures.ts";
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

  it('renders clean MobileWorkspaceHeader with drawer trigger and hides Ctrl+K hint inside mobile drawer', () => {
    const data = makeSidebarData({ view: 'habits' });
    const headerHtml = renderToStaticMarkup(
      <MobileWorkspaceHeader data={data} immersive={false} onOpenDrawer={vi.fn()} />,
    );
    expect(headerHtml).toContain('Abrir menú');
    expect(headerHtml).toContain('Hábitos');
    expect(headerHtml).not.toContain('Apariencia');
    expect(headerHtml).toContain('Buscar');
    expect(headerHtml).toContain('Asistente');
    expect(headerHtml).not.toContain('Buscar o preguntar');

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
    expect(mobileDrawerContent).toContain('Apariencia');
    expect(mobileDrawerContent).toContain('Buscar');
    expect(mobileDrawerContent).toContain('Asistente');
    expect(mobileDrawerContent).not.toContain('Buscar o preguntar');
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
    expect(dockedHistoryHtml).toContain('sticky top-[52px]');
    expect(dockedHistoryHtml).toContain('self-start');
  });

  it('keeps the desktop AppSidebar slot itself sticky to the viewport (not trapped inside overflow-hidden)', () => {
    const html = renderToStaticMarkup(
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
    const slotMatch = html.match(/<div[^>]*data-sidebar-slot="desktop"[^>]*>/);
    expect(slotMatch?.[0]).toContain('sticky top-0');
    expect(slotMatch?.[0]).toContain('h-svh');
    expect(slotMatch?.[0]).toContain('self-start');
  });
});
