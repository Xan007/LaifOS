import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { useDelayedLoading } from './hooks/useDelayedLoading';

function Probe({ loading }: { loading: boolean }) {
  const show = useDelayedLoading(loading, { showDelayMs: 120, minDisplayMs: 220 });
  return createElement('span', { 'data-show': String(show) });
}

describe('useDelayedLoading', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts hidden on initial render even when loading is true (anti-flicker)', () => {
    const html = renderToStaticMarkup(createElement(Probe, { loading: true }));
    expect(html).toContain('data-show="false"');
  });

  it('stays hidden when loading is false', () => {
    const html = renderToStaticMarkup(createElement(Probe, { loading: false }));
    expect(html).toContain('data-show="false"');
  });
});
