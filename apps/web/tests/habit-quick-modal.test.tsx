import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Canopy } from '../src/features/habits/Canopy';
import { dayKey, type Habit } from '../src/features/habits/habits';
import { PinnedHabits } from '../src/features/today/PinnedHabits';
import {
  createNavigationController,
  type NavigationWindowLike,
} from '../src/lib/navigation-controller';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'habit-read',
    label: 'Leer 10 minutos',
    kind: 'positive',
    rhythm: 'free',
    days: [],
    pinnedInHoy: true,
    paused: false,
    log: {},
    roots: [{ id: 'root-1', text: 'Me distraigo con el teléfono', status: 'open', createdAt: '2026-12-01T00:00:00.000Z' }],
    ...overrides,
  };
}

function createMockWindow(): NavigationWindowLike {
  const entries: { state: unknown }[] = [{ state: null }];
  let cursor = 0;
  const listeners = new Set<(event: PopStateEvent) => void>();
  const dispatch = () => {
    const event = { state: entries[cursor].state } as PopStateEvent;
    for (const listener of listeners) listener(event);
  };
  return {
    location: { pathname: '/', search: '' },
    history: {
      get state() {
        return entries[cursor].state;
      },
      pushState(data) {
        entries.splice(cursor + 1);
        entries.push({ state: data });
        cursor = entries.length - 1;
      },
      replaceState(data) {
        entries[cursor] = { state: data };
      },
      go(delta = 0) {
        const next = cursor + delta;
        if (next < 0 || next >= entries.length) return;
        cursor = next;
        dispatch();
      },
    },
    addEventListener(_type, listener) {
      listeners.add(listener);
    },
    removeEventListener(_type, listener) {
      listeners.delete(listener);
    },
  };
}

describe('Habit tree quick modal & PinnedHabits', () => {
  it('reuses Canopy without underground roots when showRoots is false', () => {
    const habit = makeHabit({ log: { [dayKey()]: ['pos'] } });
    const withRoots = renderToStaticMarkup(<Canopy habit={habit} />);
    const withoutRoots = renderToStaticMarkup(
      <Canopy habit={habit} showRoots={false} showCaption={false} highlightDate={dayKey()} />,
    );

    expect(withRoots).toContain('Raíces subterráneas');
    expect(withoutRoots).not.toContain('Raíces subterráneas');
    expect(withoutRoots).not.toContain('<figcaption');
    expect(withoutRoots).toContain('Árbol con 1 hoja');
  });

  it('renders clean chip actions in PinnedHabits with >=44px targets and undo state', () => {
    const today = dayKey();
    const pendingHabit = makeHabit({ id: 'h1', label: 'Salir a caminar', log: {} });
    const doneHabit = makeHabit({ id: 'h2', label: 'Leer', log: { [today]: ['pos'] } });

    const html = renderToStaticMarkup(
      <PinnedHabits
        pinnedHabits={[pendingHabit, doneHabit]}
        onLogPositive={vi.fn()}
        onLogNegative={vi.fn()}
        onOpenHabits={vi.fn()}
        onInspectHabit={vi.fn()}
      />,
    );

    expect(html).toContain('Ver árbol de Salir a caminar');
    expect(html).toContain('Hoja completa de Salir a caminar');
    expect(html).toContain('Hoja mínima de Salir a caminar');
    expect(html).toContain('Deshacer hoja completa de Leer');
    expect(html).not.toContain('Hoja completa de Leer');
    expect(html).toContain('min-h-11');
  });

  it('replaces the quick modal slot with habits view when tapping Ir al árbol', async () => {
    const win = createMockWindow();
    const controller = createNavigationController(win);
    const viewRestore = vi.fn();
    controller.start();
    controller.setViewListener(viewRestore);

    // Open HabitTreeQuickModal from Hoy.
    const modal = controller.registerLayer('modal:Árbol de Leer', vi.fn());
    // User taps "Ir al árbol": closes modal and navigates to habits in the same tick.
    modal.dismiss();
    controller.pushView('habits');
    await Promise.resolve();

    // Pressing Back from Hábitos goes straight to Hoy (no ghost modal entry).
    win.history.go(-1);
    expect(viewRestore).toHaveBeenCalledTimes(1);
    expect(viewRestore).toHaveBeenCalledWith(null);
    controller.stop();
  });
});
