import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { Skeleton } from './Skeleton';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('./skeleton.css', import.meta.url), 'utf8');

it('reserves geometry while suppressing the initial flash', () => {
  for (const delayMs of [undefined, 240, 0]) {
    const html = renderToStaticMarkup(createElement(Skeleton, { kind: 'habits', delayMs }));
    expect(html).toContain('data-delay="' + (delayMs ?? 120) + '"');
    expect(html).toContain(delayMs === 0 ? 'visibility:visible' : 'visibility:hidden');
    expect(html).toContain('<svg');
  }
});

it('only breathes with motion enabled', () => {
  expect(css).toMatch(/prefers-reduced-motion: no-preference[\s\S]+animation: skeleton-breathe/);
  expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]+animation: none/);
});
