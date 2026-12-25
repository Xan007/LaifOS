import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  APPEARANCE_STORAGE_KEY,
  DEFAULT_APPEARANCE,
  applyStylePreset,
  normalizeAppearance,
  patchAppearance,
  readStoredAppearance,
  resolveIsDark,
  toLegacyVaultFields,
  writeStoredAppearance,
} from '../src/lib/appearance';
import {
  AmbientBackground,
  resolveAmbientMotionState,
} from '../src/components/layout/AmbientBackground';
import { AppearanceStudioPanel } from '../src/features/theme/AppearanceStudioPanel';

describe('Appearance system, presets, migration & AmbientBackground', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const map = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        matchMedia: () => ({
          matches: true,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }),
        localStorage: {
          getItem: (k: string) => map.get(k) ?? null,
          setItem: (k: string, v: string) => {
            map.set(k, v);
          },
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

  it('applies a curated style preset updating palette, accent, typography, and background while keeping mode & scale', () => {
    const start = { ...DEFAULT_APPEARANCE, mode: 'light' as const, readingScale: 'large' as const };
    const editorial = applyStylePreset(start, 'editorial');
    expect(editorial).toEqual({
      mode: 'light',
      style: 'editorial',
      accent: 'terracotta',
      typography: 'editorial',
      readingScale: 'large',
      background: 'paper',
      backgroundMotion: true,
    });

    const studio = applyStylePreset(editorial, 'studio');
    expect(studio.style).toBe('studio');
    expect(studio.accent).toBe('indigo');
    expect(studio.typography).toBe('precise');
    expect(studio.background).toBe('dots');
    expect(studio.mode).toBe('light');
    expect(studio.readingScale).toBe('large');
  });

  it('customizing only typography or background preserves all other preferences', () => {
    const forest = applyStylePreset(DEFAULT_APPEARANCE, 'forest');
    const customFont = patchAppearance(forest, { typography: 'editorial' });
    expect(customFont.style).toBe('forest');
    expect(customFont.accent).toBe('sage');
    expect(customFont.background).toBe('aurora');
    expect(customFont.typography).toBe('editorial');

    const customBg = patchAppearance(customFont, { background: 'dots' });
    expect(customBg.typography).toBe('editorial');
    expect(customBg.accent).toBe('sage');
    expect(customBg.background).toBe('dots');
  });

  it('safely migrates legacy vault theme + palette preferences and handles corrupt localStorage', () => {
    const migratedForest = normalizeAppearance(null, {
      theme: 'light',
      palette: { preset: 'Musgo', primaryHue: 155, auraHue: 190, intensity: 40 },
    });
    expect(migratedForest.mode).toBe('light');
    expect(migratedForest.style).toBe('forest');
    expect(migratedForest.accent).toBe('sage');

    const migratedWarm = normalizeAppearance(null, {
      theme: 'dark',
      palette: { preset: 'Arena', primaryHue: 42, auraHue: 18, intensity: 44 },
    });
    expect(migratedWarm.mode).toBe('dark');
    expect(migratedWarm.style).toBe('editorial');

    // Corrupt storage falls back gracefully
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, '{not-valid-json');
    expect(readStoredAppearance()).toEqual(DEFAULT_APPEARANCE);

    // Roundtrip serialization + legacy vault sync fields
    const saved = applyStylePreset({ ...DEFAULT_APPEARANCE, mode: 'light' }, 'coffee');
    writeStoredAppearance(saved);
    expect(readStoredAppearance()).toEqual(saved);

    const legacyFields = toLegacyVaultFields(saved);
    expect(legacyFields.theme).toBe('light');
    expect(legacyFields.palette.preset).toBe('coffee');
    expect(legacyFields.appearance).toEqual(saved);
    expect(resolveIsDark('system', false)).toBe(false);
    expect(resolveIsDark('system', true)).toBe(true);
  });

  it('respects prefers-reduced-motion, immersive mode, background visibility, and matte zero-layer savings', () => {
    expect(
      resolveAmbientMotionState({
        background: 'aurora',
        backgroundMotion: true,
        reducedMotion: true,
        immersive: false,
        documentHidden: false,
      }),
    ).toEqual({ animate: false, paused: true });

    expect(
      resolveAmbientMotionState({
        background: 'aurora',
        backgroundMotion: true,
        reducedMotion: false,
        immersive: true,
        documentHidden: false,
      }),
    ).toEqual({ animate: true, paused: true });

    expect(
      resolveAmbientMotionState({
        background: 'mist',
        backgroundMotion: true,
        reducedMotion: false,
        immersive: false,
        documentHidden: true,
      }),
    ).toEqual({ animate: true, paused: true });

    expect(
      resolveAmbientMotionState({
        background: 'aurora',
        backgroundMotion: true,
        reducedMotion: false,
        immersive: false,
        documentHidden: false,
      }),
    ).toEqual({ animate: true, paused: false });

    expect(renderToStaticMarkup(<AmbientBackground backgroundOverride="matte" />)).toBe('');

    const reducedAuroraHtml = renderToStaticMarkup(
      <AmbientBackground backgroundOverride="aurora" motionOverride={true} reducedOverride={true} />,
    );
    expect(reducedAuroraHtml).toContain('data-bg-kind="aurora"');
    expect(reducedAuroraHtml).toContain('data-animate="false"');
    expect(reducedAuroraHtml).toContain('data-paused="true"');

    const dotsHtml = renderToStaticMarkup(<AmbientBackground backgroundOverride="dots" />);
    expect(dotsHtml).toContain('ambient-dots');
  });

  it('renders AppearanceStudioPanel with all 5 curated styles, modes, fonts, reading scales, and backgrounds', () => {
    const html = renderToStaticMarkup(
      <AppearanceStudioPanel
        utilities={{
          simpleView: false,
          onToggleSimpleView: vi.fn(),
          showPetsButton: true,
          onOpenPets: vi.fn(),
        }}
      />,
    );

    expect(html).toContain('Claro');
    expect(html).toContain('Oscuro');
    expect(html).toContain('Sistema');
    expect(html).toContain('Obsidiana');
    expect(html).toContain('Editorial');
    expect(html).toContain('Bosque');
    expect(html).toContain('Café');
    expect(html).toContain('Estudio');
    expect(html).toContain('Limpia');
    expect(html).toContain('Suave');
    expect(html).toContain('Precisa');
    expect(html).toContain('Mate');
    expect(html).toContain('Aurora');
    expect(html).toContain('Bruma');
    expect(html).toContain('Papel');
    expect(html).toContain('Puntos');
    expect(html).toContain('Despejar vista');
    expect(html).toContain('Mascotas');
  });
});
