import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Skeleton, type SkeletonKind } from './Skeleton';

const ALL_KINDS: readonly SkeletonKind[] = [
  'access',
  'today',
  'journal',
  'thoughts',
  'map',
  'habits',
  'training',
  'plans',
  'pending',
  'shopping',
  'off-search',
  'offers',
  'ai-thinking',
  'chat',
  'university',
  'settings',
  'studio',
  'media',
  'sealed',
];

describe('Skeleton', () => {
  it('renders accessible status wrapper and aria-hidden geometry for every kind', () => {
    for (const kind of ALL_KINDS) {
      const html = renderToStaticMarkup(createElement(Skeleton, { kind, immediate: true }));
      expect(html).toContain('role="status"');
      expect(html).toContain(`data-skeleton="${kind}"`);
      expect(html).toContain('aria-hidden="true"');
      expect(html).toContain('skeleton-bar');
      expect(html).not.toMatch(/\b(?:bg|border|divide|shadow)-/);
    }
  });

  it('renders custom label for ai-thinking skeleton', () => {
    const html = renderToStaticMarkup(
      createElement(Skeleton, { kind: 'ai-thinking', immediate: true, label: 'Leyendo con calma…' }),
    );
    expect(html).toContain('Leyendo con calma…');
  });
});
