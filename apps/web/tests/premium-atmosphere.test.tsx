import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PremiumAtmosphere,
  shouldPauseAtmosphere,
} from '../src/components/layout/PremiumAtmosphere';
import { AppearanceStudioPanel } from '../src/features/theme/AppearanceStudioPanel';

describe('PremiumAtmosphere (GPU-safe OKLCH canvas, battery/immersive pause & clean Appearance popover)', () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;

  function mockEnv({
    reducedMotion = false,
    documentHidden = false,
  }: {
    reducedMotion?: boolean;
    documentHidden?: boolean;
  } = {}) {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        requestAnimationFrame: vi.fn(() => 1),
        cancelAnimationFrame: vi.fn(),
        matchMedia: (query: string) => ({
          matches:
            query.includes('prefers-reduced-motion: reduce')
              ? reducedMotion
              : query.includes('hover: hover'),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }),
        localStorage: {
          getItem: () => null,
          setItem: vi.fn(),
          clear: vi.fn(),
        },
      },
    });

    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        hidden: documentHidden,
        visibilityState: documentHidden ? 'hidden' : 'visible',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        documentElement: {
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        },
      },
    });
  }

  beforeEach(() => {
    mockEnv();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    Object.defineProperty(globalThis, 'document', { configurable: true, value: originalDocument });
  });

  it('computes pause state accurately across reduced motion, hidden tab, and immersive modes', () => {
    expect(shouldPauseAtmosphere({})).toBe(false);
    expect(shouldPauseAtmosphere({ reducedMotion: true })).toBe(true);
    expect(shouldPauseAtmosphere({ documentHidden: true })).toBe(true);
    expect(shouldPauseAtmosphere({ immersive: true })).toBe(true);
    expect(shouldPauseAtmosphere({ paused: true })).toBe(true);
  });

  it('renders 3 OKLCH radial layers, top veil, desktop pointer whisper, and micro-grain when active', () => {
    const html = renderToStaticMarkup(<PremiumAtmosphere />);
    expect(html).toContain('data-atmosphere="premium"');
    expect(html).toContain('data-paused="false"');
    expect(html).toContain('data-reduced-motion="false"');
    expect(html).toContain('data-document-hidden="false"');
    expect(html).toContain('atmosphere-orb--primary');
    expect(html).toContain('atmosphere-orb--accent');
    expect(html).toContain('atmosphere-orb--depth');
    expect(html).toContain('atmosphere-top-veil');
    expect(html).toContain('atmosphere-pointer');
    expect(html).toContain('atmosphere-grain');
    expect(html).toContain('aria-hidden="true"');
  });

  it('respects prefers-reduced-motion: reduce and pauses all orbital animations', () => {
    mockEnv({ reducedMotion: true });
    const html = renderToStaticMarkup(<PremiumAtmosphere />);
    expect(html).toContain('data-reduced-motion="true"');
    expect(html).toContain('data-paused="true"');
  });

  it('pauses animations automatically when document.hidden is true', () => {
    mockEnv({ documentHidden: true });
    const html = renderToStaticMarkup(<PremiumAtmosphere />);
    expect(html).toContain('data-document-hidden="true"');
    expect(html).toContain('data-paused="true"');
  });

  it('pauses animations in immersive modes (Sesión activa, Timer Plus, Modo Cocina)', () => {
    const html = renderToStaticMarkup(<PremiumAtmosphere paused />);
    expect(html).toContain('data-paused="true"');
  });

  it('uses zero filter: blur() or backdrop-filter in premium-atmosphere.css and drives colors from OKLCH vars', () => {
    const css = readFileSync(
      resolve(__dirname, '../src/styles/premium-atmosphere.css'),
      'utf8',
    );
    expect(css).not.toMatch(/filter:\s*blur\(/i);
    expect(css).not.toMatch(/backdrop-filter/i);
    expect(css).toContain('--hue-a');
    expect(css).toContain('--chroma-a');
    expect(css).toContain('--hue-b');
    expect(css).toContain('--chroma-b');
    expect(css).toContain('animation-play-state: paused');
    expect(css).toContain('prefers-reduced-motion: reduce');
  });

  it('keeps the Appearance popover strictly intact with 3 clean blocks and zero added background toggles', () => {
    const html = renderToStaticMarkup(<AppearanceStudioPanel />);
    expect(html).toContain('Claro');
    expect(html).toContain('Oscuro');
    expect(html).toContain('Sistema');
    expect(html).toContain('Acento');
    expect(html).toContain('Ambiente');
    expect(html).toContain('Fuente');
    expect(html).not.toContain('Animación sutil');
    expect(html).not.toContain('Fondo');
    expect(html).not.toContain('Atmósfera');
    expect(html).not.toContain('Estilos');
  });
});
