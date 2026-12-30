// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoadSurface } from './LoadSurface';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.restoreAllMocks();
});

describe('LoadSurface defer', () => {
  it('paints skeleton immediately before mounting deferred children on animation frame', () => {
    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

    const rendered = vi.fn();
    function Child() {
      rendered();
      return <div data-child="ready">Contenido</div>;
    }

    act(() => {
      root.render(
        <LoadSurface kind="journal" defer>
          <Child />
        </LoadSurface>,
      );
    });

    expect(container.querySelector('[data-skeleton="journal"]')).not.toBeNull();
    expect(rendered).not.toHaveBeenCalled();
    expect(container.querySelector('[data-child="ready"]')).toBeNull();
    expect(rafQueue.length).toBeGreaterThan(0);

    act(() => {
      const cb = rafQueue.shift();
      cb?.(16);
    });

    expect(rendered).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-child="ready"]')).not.toBeNull();
    expect(container.querySelector('[aria-busy="false"]')).not.toBeNull();
  });

  it('cancels mounting the previous tab when kind changes rapidly', () => {
    const rafMap = new Map<number, FrameRequestCallback>();
    let nextId = 1;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextId++;
      rafMap.set(id, cb);
      return id;
    });
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafMap.delete(id);
    });

    const renderedJournal = vi.fn();
    const renderedHabits = vi.fn();

    function JournalChild() {
      renderedJournal();
      return <div data-child="journal" />;
    }
    function HabitsChild() {
      renderedHabits();
      return <div data-child="habits" />;
    }

    act(() => {
      root.render(
        <LoadSurface kind="journal" defer>
          <JournalChild />
        </LoadSurface>,
      );
    });
    expect(container.querySelector('[data-skeleton="journal"]')).not.toBeNull();
    expect(renderedJournal).not.toHaveBeenCalled();

    act(() => {
      root.render(
        <LoadSurface kind="habits" defer>
          <HabitsChild />
        </LoadSurface>,
      );
    });

    expect(cancelSpy).toHaveBeenCalled();
    expect(container.querySelector('[data-skeleton="habits"]')).not.toBeNull();

    act(() => {
      for (const cb of [...rafMap.values()]) cb(32);
    });

    expect(renderedJournal).not.toHaveBeenCalled();
    expect(renderedHabits).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-child="habits"]')).not.toBeNull();
  });
});
