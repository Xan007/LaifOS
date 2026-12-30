// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fullKnowledgeCatalog } from '../src/features/training/discoveryCatalog';
import { ProgressionPathsView } from '../src/features/training/ProgressionPathsView';

const noop = () => {};
let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(min-width: 64rem)',
    media: query,
    addEventListener: noop,
    removeEventListener: noop,
    addListener: noop,
    removeListener: noop,
    dispatchEvent: () => false,
    onchange: null,
  }));
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('does not switch ProgressionInspector on hover and keeps the same aside mounted on click', async () => {
  const catalog = fullKnowledgeCatalog();
  const scrollToSpy = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
    value: scrollToSpy,
    configurable: true,
  });

  await act(async () => {
    root.render(
      <ProgressionPathsView
        catalog={catalog}
        savedExercises={[]}
        query=""
        onQueryChange={noop}
        onOpenDetail={noop}
        onOpenSaved={noop}
      />,
    );
  });

  const asideBefore = host.querySelector('aside[aria-label="Detalle del ejercicio"]');
  expect(asideBefore).not.toBeNull();
  expect(asideBefore?.querySelector('h3')?.textContent).toBe('Flexiones en pared');

  const secondRowBtn = Array.from(host.querySelectorAll('ol button')).find((btn) =>
    btn.textContent?.includes('Flexiones inclinadas'),
  );
  expect(secondRowBtn).toBeDefined();

  // Hovering (mouseEnter / mouseOver) must NOT switch the inspected exercise.
  await act(async () => {
    secondRowBtn!.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
    secondRowBtn!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  });

  expect(asideBefore?.querySelector('h3')?.textContent).toBe('Flexiones en pared');

  // Clicking SHOULD switch the inspected exercise while preserving the same <aside> node.
  await act(async () => {
    secondRowBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  const asideAfter = host.querySelector('aside[aria-label="Detalle del ejercicio"]');
  expect(asideAfter).toBe(asideBefore);
  expect(asideAfter?.querySelector('h3')?.textContent).toBe('Flexiones inclinadas');
  expect(secondRowBtn?.getAttribute('aria-current')).toBe('true');
});
