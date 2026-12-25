import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { FocusWorkspaceLayout } from '../src/components/layout/FocusWorkspaceLayout';
import { Canopy } from '../src/features/habits/Canopy';
import { LeafActions } from '../src/features/habits/LeafActions';
import { dayKey, type Habit } from '../src/features/habits/habits';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h-test',
    label: 'Caminar 15 min',
    kind: 'positive',
    rhythm: 'free',
    days: [],
    pinnedInHoy: false,
    paused: false,
    log: {},
    ...overrides,
  };
}

describe('LeafActions 2-button flow & badge-free Canopy', () => {
  it('renders 2 calm buttons before and after logging today without Quitar/Cambiar clutter', () => {
    const today = dayKey();
    const record = vi.fn();

    const emptyHtml = renderToStaticMarkup(
      <LeafActions habit={makeHabit()} date={today} record={record} />,
    );
    expect(emptyHtml).toContain('Hoja completa');
    expect(emptyHtml).toContain('Hoja mínima');
    expect(emptyHtml).not.toContain('Cambiar a');

    const fullHtml = renderToStaticMarkup(
      <LeafActions habit={makeHabit({ log: { [today]: ['pos'] } })} date={today} record={record} />,
    );
    expect(fullHtml).toContain('aria-pressed="true"');
    expect(fullHtml).toContain('title="Tocar para quitar"');
    expect(fullHtml).not.toContain('Cambiar a mínima');

    const minHtml = renderToStaticMarkup(
      <LeafActions habit={makeHabit({ log: { [today]: ['minimal'] } })} date={today} record={record} />,
    );
    expect(minHtml).toContain('aria-pressed="true"');
    expect(minHtml).not.toContain('Cambiar a completa');
  });

  it('omits gamified stage badges (Brote/Joven/Frondoso/Maduro) from the tree caption', () => {
    const html = renderToStaticMarkup(
      <Canopy habit={makeHabit({ log: { [dayKey()]: ['pos'] } })} />,
    );
    expect(html).not.toContain('Brote');
    expect(html).not.toContain('Joven');
    expect(html).not.toContain('Frondoso');
    expect(html).not.toContain('Maduro');
    expect(html).toContain('completa');
    expect(html).toContain('mínimas');
  });
});

describe('FocusWorkspaceLayout', () => {
  it('renders discreet panel icon toggle when open and centers content when collapsed', () => {
    const openHtml = renderToStaticMarkup(
      <FocusWorkspaceLayout
        storageKey="test-open"
        panelLabel="Mis árboles"
        open={true}
        panel={<div>Lista lateral</div>}
      >
        <div>Contenido principal</div>
      </FocusWorkspaceLayout>,
    );
    expect(openHtml).toContain('Ocultar panel');
    expect(openHtml).toContain('Lista lateral');
    expect(openHtml).toContain('Contenido principal');

    const focusedHtml = renderToStaticMarkup(
      <FocusWorkspaceLayout
        storageKey="test-focused"
        panelLabel="Mis árboles"
        open={false}
        panel={<div>Lista lateral</div>}
      >
        <div>Contenido principal</div>
      </FocusWorkspaceLayout>,
    );
    expect(focusedHtml).toContain('Mostrar panel');
    expect(focusedHtml).toContain('max-w-2xl');
  });
});
