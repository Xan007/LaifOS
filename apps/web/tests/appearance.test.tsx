import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appearanceSettingsSchema } from '@laifos/core';
import {
  APPEARANCE_STORAGE_KEY,
  DEFAULT_APPEARANCE,
  applyAppearanceToDom,
  isDefaultColors,
  normalizeAppearance,
  patchAppearance,
  previewOklchColorToDom,
  readStoredAppearance,
  resolveIsDark,
  toLegacyVaultFields,
  writeStoredAppearance,
} from '../src/lib/appearance';
import {
  OklchColorPad,
  pointToOklchCoord,
  stepOklchCoordByKey,
} from '../src/components/appearance/OklchColorPad';
import { FontSelectDropdown } from '../src/components/appearance/FontSelectDropdown';
import { AppearanceStudioPanel } from '../src/features/theme/AppearanceStudioPanel';

describe('2-color OKLCH appearance system, OklchColorPad & FontSelectDropdown', () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;

  beforeEach(() => {
    const map = new Map<string, string>();
    const styles = new Map<string, string>();
    const dataset: Record<string, string> = {};
    const classes = new Set<string>();

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        clearTimeout: vi.fn(),
        setTimeout: vi.fn(),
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

    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        documentElement: {
          dataset,
          classList: {
            add: (c: string) => classes.add(c),
            remove: (c: string) => classes.delete(c),
            toggle: (c: string, force?: boolean) => {
              if (force) classes.add(c);
              else classes.delete(c);
            },
            has: (c: string) => classes.has(c),
          },
          style: {
            setProperty: (k: string, v: string) => {
              styles.set(k, v);
            },
            getPropertyValue: (k: string) => styles.get(k) ?? '',
          },
        },
        querySelector: () => null,
      },
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    Object.defineProperty(globalThis, 'document', { configurable: true, value: originalDocument });
  });

  it('maps 2D pad pointer coordinates accurately with strict [0..1] clamping and keyboard steps', () => {
    const rect = { left: 100, top: 50, width: 200, height: 100 };

    // Center of pad -> hue 180, chroma 0.5
    expect(pointToOklchCoord(200, 100, rect)).toEqual({ hue: 180, chroma: 0.5 });
    // Top-left -> hue 0, chroma 1
    expect(pointToOklchCoord(100, 50, rect)).toEqual({ hue: 0, chroma: 1 });
    // Bottom-right clamped beyond bounds -> hue 0 (360 wraps to 0), chroma 0 (pure neutral)
    expect(pointToOklchCoord(999, 999, rect)).toEqual({ hue: 0, chroma: 0 });
    // Negative overshoot clamped cleanly
    expect(pointToOklchCoord(-50, -50, rect)).toEqual({ hue: 0, chroma: 1 });

    // Keyboard arrow stepping
    expect(stepOklchCoordByKey({ hue: 10, chroma: 0.5 }, 'ArrowRight', false)).toEqual({ hue: 18, chroma: 0.5 });
    expect(stepOklchCoordByKey({ hue: 2, chroma: 0.5 }, 'ArrowLeft', false)).toEqual({ hue: 354, chroma: 0.5 });
    expect(stepOklchCoordByKey({ hue: 120, chroma: 0.98 }, 'ArrowUp', false)).toEqual({ hue: 120, chroma: 1 });
    expect(stepOklchCoordByKey({ hue: 120, chroma: 0.02 }, 'ArrowDown', false)).toEqual({ hue: 120, chroma: 0 });
    expect(stepOklchCoordByKey({ hue: 120, chroma: 0.5 }, 'ArrowRight', true)).toEqual({ hue: 122, chroma: 0.5 });
  });

  it('updates live CSS variables per color role without altering the other color and resets cleanly', () => {
    applyAppearanceToDom(DEFAULT_APPEARANCE, false);
    const rootStyle = document.documentElement.style;
    expect(rootStyle.getPropertyValue('--hue-a')).toBe(String(DEFAULT_APPEARANCE.primary.hue));
    expect(rootStyle.getPropertyValue('--hue-b')).toBe(String(DEFAULT_APPEARANCE.accentColor.hue));

    // Drag Accent (Color 2) live -> only --hue-b / --chroma-b change
    previewOklchColorToDom('accent', { hue: 145, chroma: 0.85 });
    expect(rootStyle.getPropertyValue('--hue-b')).toBe('145');
    expect(rootStyle.getPropertyValue('--chroma-b')).toBe('0.85');
    expect(rootStyle.getPropertyValue('--hue-a')).toBe(String(DEFAULT_APPEARANCE.primary.hue));

    // Drag Ambiente (Color 1) live -> only --hue-a / --chroma-a change
    previewOklchColorToDom('primary', { hue: 42, chroma: 0.35 });
    expect(rootStyle.getPropertyValue('--hue-a')).toBe('42');
    expect(rootStyle.getPropertyValue('--chroma-a')).toBe('0.35');
    expect(rootStyle.getPropertyValue('--hue-b')).toBe('145');

    // Reset check
    const custom = patchAppearance(DEFAULT_APPEARANCE, {
      primary: { hue: 42, chroma: 0.35 },
      accentColor: { hue: 145, chroma: 0.85 },
    });
    expect(isDefaultColors(custom)).toBe(false);
    expect(isDefaultColors(DEFAULT_APPEARANCE)).toBe(true);
  });

  it('changing typography updates data-font while preserving both custom OKLCH colors', () => {
    const custom = patchAppearance(DEFAULT_APPEARANCE, {
      primary: { hue: 162, chroma: 0.6 },
      accentColor: { hue: 35, chroma: 0.88 },
    });
    const next = patchAppearance(custom, { typography: 'editorial' });
    applyAppearanceToDom(next, false);

    expect(next.primary).toEqual({ hue: 162, chroma: 0.6 });
    expect(next.accentColor).toEqual({ hue: 35, chroma: 0.88 });
    expect(document.documentElement.dataset.font).toBe('editorial');
    expect(document.documentElement.style.getPropertyValue('--hue-a')).toBe('162');
    expect(document.documentElement.style.getPropertyValue('--hue-b')).toBe('35');
  });

  it('migrates safely from old legacy theme/palette and prior style presets via appearanceSettingsSchema', () => {
    // Prior preset-based vault config parses cleanly in Zod schema
    const parsedLegacyStyle = appearanceSettingsSchema.parse({
      mode: 'light',
      style: 'editorial',
      accent: 'terracotta',
      typography: 'editorial',
      readingScale: 'large',
      background: 'paper',
      backgroundMotion: false,
    });
    const migrated = normalizeAppearance(parsedLegacyStyle);
    expect(migrated.mode).toBe('light');
    expect(migrated.primary.hue).toBe(68);
    expect(migrated.accentColor.hue).toBe(40);
    expect(migrated.typography).toBe('editorial');
    expect(migrated.readingScale).toBe('large');

    // Even older vault with only theme + palette hues
    const fromPaletteOnly = normalizeAppearance(null, {
      theme: 'light',
      palette: { preset: 'Musgo', primaryHue: 155, auraHue: 190, intensity: 45 },
    });
    expect(fromPaletteOnly.mode).toBe('light');
    expect(fromPaletteOnly.primary.hue).toBe(155);
    expect(fromPaletteOnly.accentColor.hue).toBe(190);

    // Corrupt localStorage fallback + clean roundtrip
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, '{corrupt');
    expect(readStoredAppearance()).toEqual(DEFAULT_APPEARANCE);

    const saved = patchAppearance(DEFAULT_APPEARANCE, {
      mode: 'system',
      primary: { hue: 190, chroma: 0.4 },
      accentColor: { hue: 320, chroma: 0.8 },
      typography: 'precise',
    });
    writeStoredAppearance(saved);
    const { mode, primary, accentColor } = saved;
    expect(JSON.parse(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)!)).toEqual({mode, primary, accentColor});
    expect(readStoredAppearance()).toEqual({...DEFAULT_APPEARANCE, mode, primary, accentColor});

    const vaultFields = toLegacyVaultFields(saved);
    expect(vaultFields.palette.primaryHue).toBe(190);
    expect(vaultFields.palette.auraHue).toBe(320);
    expect(appearanceSettingsSchema.parse(vaultFields.appearance).primary).toEqual({ hue: 190, chroma: 0.4 });
    expect(resolveIsDark('system', false)).toBe(false);
    expect(resolveIsDark('system', true)).toBe(true);
  });

  it('renders quick AppearanceStudioPanel with strictly 3 clean blocks and zero removed sections or native selects', () => {
    const popoverHtml = renderToStaticMarkup(<AppearanceStudioPanel />);
    expect(popoverHtml).toContain('Claro');
    expect(popoverHtml).toContain('Oscuro');
    expect(popoverHtml).toContain('Sistema');
    expect(popoverHtml).toContain('Acento');
    expect(popoverHtml).toContain('Ambiente');
    expect(popoverHtml).toContain('data-no-swipe="true"');
    expect(popoverHtml).toContain('data-vaul-no-drag');
    expect(popoverHtml).toContain('Fuente');
    expect(popoverHtml).toContain('Limpia');

    // Pruned sections MUST be absent
    expect(popoverHtml).not.toContain('<select');
    expect(popoverHtml).not.toContain('Obsidiana');
    expect(popoverHtml).not.toContain('Estilos');
    expect(popoverHtml).not.toContain('Fondo');
    expect(popoverHtml).not.toContain('Aurora');
    expect(popoverHtml).not.toContain('Bruma');
    expect(popoverHtml).not.toContain('Papel');
    expect(popoverHtml).not.toContain('Puntos');
    expect(popoverHtml).not.toContain('Despejar vista');
    expect(popoverHtml).not.toContain('Sincronización');
    expect(popoverHtml).not.toContain('Tamaño de lectura');

    // Embedded Settings panel keeps reading scale S | M | L
    const settingsHtml = renderToStaticMarkup(<AppearanceStudioPanel embedded />);
    expect(settingsHtml).toContain('Tamaño de lectura');
    expect(settingsHtml).not.toContain('<select');

    // Direct components render cleanly
    const padHtml = renderToStaticMarkup(
      <OklchColorPad
        primary={{ hue: 20, chroma: 0.6 }}
        accentColor={{ hue: 295, chroma: 0.72 }}
        isDark
        idPrefix="t"
        onCommit={vi.fn()}
        onReset={vi.fn()}
      />,
    );
    expect(padHtml).toContain('Restablecer');

    const fontHtml = renderToStaticMarkup(<FontSelectDropdown value="editorial" onChange={vi.fn()} />);
    expect(fontHtml).toContain('Editorial');
    expect(fontHtml).not.toContain('<select');
  });
});
