import { useSyncExternalStore } from 'react';
import type { AppearanceSettings, PaletteSettings, ThemeMode } from '@laifos/core';
import { ensureTypographyFont } from '../styles/fonts';
export type AppearanceMode = 'light' | 'dark' | 'system';
export type AppearanceFontId = 'clean' | 'editorial' | 'soft' | 'precise';
export type AppearanceScaleId = 'compact' | 'normal' | 'large';
export type OklchColorRole = 'accent' | 'primary';

export interface OklchColorCoord {
  hue: number;
  chroma: number;
}

export interface AppearanceConfig {
  mode: AppearanceMode;
  /** Color 1: Ambiente (tints matte surfaces, ink, and ambient atmosphere) */
  primary: OklchColorCoord;
  /** Color 2: Acento (interactive actions, focus rings, selection, and harmony) */
  accentColor: OklchColorCoord;
  typography: AppearanceFontId;
  readingScale: AppearanceScaleId;
}

export const APPEARANCE_STORAGE_KEY = 'laifos:appearance:v1';

export const APPEARANCE_FONTS: readonly { id: AppearanceFontId; label: string; sampleFamily: string }[] = [
  { id: 'clean', label: 'Limpia', sampleFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif' },
  { id: 'editorial', label: 'Editorial', sampleFamily: '"Newsreader", ui-serif, Georgia, serif' },
  { id: 'soft', label: 'Suave', sampleFamily: '"DM Sans", ui-sans-serif, system-ui, sans-serif' },
  { id: 'precise', label: 'Precisa', sampleFamily: '"JetBrains Mono", ui-monospace, monospace' },
] as const;

export const APPEARANCE_SCALES: readonly { id: AppearanceScaleId; short: string; label: string }[] = [
  { id: 'compact', short: 'S', label: 'Compacto' },
  { id: 'normal', short: 'M', label: 'Normal' },
  { id: 'large', short: 'L', label: 'Amplio' },
] as const;

export const DEFAULT_APPEARANCE: AppearanceConfig = {
  mode: 'dark',
  primary: { hue: 255, chroma: 0.52 },
  accentColor: { hue: 295, chroma: 0.72 },
  typography: 'clean',
  readingScale: 'normal',
};

const MODE_IDS = new Set<string>(['light', 'dark', 'system']);
const FONT_IDS = new Set<string>(APPEARANCE_FONTS.map((f) => f.id));
const SCALE_IDS = new Set<string>(APPEARANCE_SCALES.map((s) => s.id));

const LEGACY_STYLES: Record<string, { primary: OklchColorCoord; accentColor: OklchColorCoord }> = {
  obsidian: { primary: { hue: 265, chroma: 0.42 }, accentColor: { hue: 340, chroma: 0.72 } },
  editorial: { primary: { hue: 68, chroma: 0.62 }, accentColor: { hue: 40, chroma: 0.82 } },
  forest: { primary: { hue: 158, chroma: 0.72 }, accentColor: { hue: 154, chroma: 0.74 } },
  coffee: { primary: { hue: 50, chroma: 0.68 }, accentColor: { hue: 64, chroma: 0.72 } },
  studio: { primary: { hue: 252, chroma: 0.58 }, accentColor: { hue: 262, chroma: 0.84 } },
};

const LEGACY_ACCENTS: Record<string, number> = {
  mauve: 340, terracotta: 40, sage: 154, caramel: 64, indigo: 262, amber: 82, slate: 224,
};

export function clampCoord(coord: OklchColorCoord): OklchColorCoord {
  const hue = Number.isFinite(coord.hue) ? ((coord.hue % 360) + 360) % 360 : 0;
  const chroma = Number.isFinite(coord.chroma) ? Math.min(1, Math.max(0, coord.chroma)) : 0.5;
  return { hue: Math.round(hue), chroma: Math.round(chroma * 100) / 100 };
}

export function isDefaultColors(config: Pick<AppearanceConfig, 'primary' | 'accentColor'>): boolean {
  return (
    config.primary.hue === DEFAULT_APPEARANCE.primary.hue &&
    Math.abs(config.primary.chroma - DEFAULT_APPEARANCE.primary.chroma) < 0.015 &&
    config.accentColor.hue === DEFAULT_APPEARANCE.accentColor.hue &&
    Math.abs(config.accentColor.chroma - DEFAULT_APPEARANCE.accentColor.chroma) < 0.015
  );
}

export function formatOklchSwatch(role: OklchColorRole, coord: OklchColorCoord, isDark: boolean): string {
  const c = clampCoord(coord);
  const l = role === 'accent' ? (isDark ? 0.75 : 0.48) : isDark ? 0.34 : 0.86;
  const ch = (role === 'accent' ? (isDark ? 0.14 : 0.155) : isDark ? 0.085 : 0.068) * c.chroma;
  return `oklch(${l} ${ch.toFixed(4)} ${c.hue})`;
}

type LegacyRawAppearance = Partial<AppearanceConfig> & { style?: string; accent?: string };

export function normalizeAppearance(
  raw?: LegacyRawAppearance | null,
  legacy?: { theme?: ThemeMode; palette?: Partial<PaletteSettings> },
): AppearanceConfig {
  const styleFallback = raw?.style ? LEGACY_STYLES[raw.style] : undefined;
  const legacyAccentHue = raw?.accent ? LEGACY_ACCENTS[raw.accent] : undefined;

  const primaryRaw: OklchColorCoord = raw?.primary
    ? raw.primary
    : styleFallback
      ? styleFallback.primary
      : typeof legacy?.palette?.primaryHue === 'number'
        ? {
            hue: legacy.palette.primaryHue,
            chroma:
              typeof legacy.palette.intensity === 'number'
                ? Math.min(1, Math.max(0, legacy.palette.intensity / 75))
                : DEFAULT_APPEARANCE.primary.chroma,
          }
        : DEFAULT_APPEARANCE.primary;

  const accentRaw: OklchColorCoord = raw?.accentColor
    ? raw.accentColor
    : typeof legacyAccentHue === 'number'
      ? { hue: legacyAccentHue, chroma: 0.76 }
      : styleFallback
        ? styleFallback.accentColor
        : typeof legacy?.palette?.auraHue === 'number'
          ? { hue: legacy.palette.auraHue, chroma: DEFAULT_APPEARANCE.accentColor.chroma }
          : DEFAULT_APPEARANCE.accentColor;

  const mode: AppearanceMode =
    raw?.mode && MODE_IDS.has(raw.mode)
      ? raw.mode
      : legacy?.theme === 'light' || legacy?.theme === 'dark'
        ? legacy.theme
        : DEFAULT_APPEARANCE.mode;

  return {
    mode,
    primary: clampCoord(primaryRaw),
    accentColor: clampCoord(accentRaw),
    typography: raw?.typography && FONT_IDS.has(raw.typography) ? raw.typography : DEFAULT_APPEARANCE.typography,
    readingScale:
      raw?.readingScale && SCALE_IDS.has(raw.readingScale) ? raw.readingScale : DEFAULT_APPEARANCE.readingScale,
  };
}

export const patchAppearance = (current: AppearanceConfig, patch: Partial<AppearanceConfig>): AppearanceConfig =>
  normalizeAppearance({ ...current, ...patch });

export function resolveIsDark(mode: AppearanceMode, systemPrefersDark?: boolean): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof systemPrefersDark === 'boolean') return systemPrefersDark;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return true;
}

export function toLegacyVaultFields(config: AppearanceConfig): {
  theme: ThemeMode;
  palette: PaletteSettings;
  appearance: AppearanceSettings;
} {
  return {
    theme: resolveIsDark(config.mode) ? 'dark' : 'light',
    palette: {
      preset: 'custom',
      primaryHue: config.primary.hue,
      auraHue: config.accentColor.hue,
      intensity: Math.round(config.primary.chroma * 75),
    },
    appearance: {
      mode: config.mode,
      primary: config.primary,
      accentColor: config.accentColor,
      typography: config.typography,
      readingScale: config.readingScale,
    },
  };
}

export function readStoredAppearance(): AppearanceConfig {
  if (typeof window === 'undefined') return DEFAULT_APPEARANCE;
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    return raw ? normalizeAppearance(JSON.parse(raw) as LegacyRawAppearance) : DEFAULT_APPEARANCE;
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function writeStoredAppearance(config: AppearanceConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify({
      mode: config.mode, primary: config.primary, accentColor: config.accentColor,
    }));
  } catch {
    // Storage quota or private browsing
  }
}

export function setColorDraggingDom(dragging: boolean): void {
  if (typeof document === 'undefined') return;
  if (dragging) document.documentElement.dataset.colorDragging = 'true';
  else delete document.documentElement.dataset.colorDragging;
}

export function previewOklchColorToDom(role: OklchColorRole, coord: OklchColorCoord): void {
  if (typeof document === 'undefined') return;
  const c = clampCoord(coord);
  const root = document.documentElement;
  root.style.setProperty(role === 'primary' ? '--hue-a' : '--hue-b', String(c.hue));
  root.style.setProperty(role === 'primary' ? '--chroma-a' : '--chroma-b', String(c.chroma));
}

let transitionTimer: number | undefined;

export function applyAppearanceToDom(config: AppearanceConfig, animate = false): boolean {
  const isDark = resolveIsDark(config.mode);
  if (typeof document === 'undefined') return isDark;
  const root = document.documentElement;
  if (animate && typeof window !== 'undefined') {
    root.classList.add('appearance-transitioning');
    window.clearTimeout(transitionTimer);
    transitionTimer = window.setTimeout(() => root.classList.remove('appearance-transitioning'), 180);
  }
  root.classList.toggle('dark', isDark);
  root.dataset.font = config.typography;
  ensureTypographyFont(config.typography);
  root.dataset.scale = config.readingScale;
  root.style.setProperty('--hue-a', String(config.primary.hue));
  root.style.setProperty('--chroma-a', String(config.primary.chroma));
  root.style.setProperty('--hue-b', String(config.accentColor.hue));
  root.style.setProperty('--chroma-b', String(config.accentColor.chroma));
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDark ? '#17181d' : '#f5f4f0');
  return isDark;
}

type Listener = () => void;
let currentState: AppearanceConfig = readStoredAppearance();
let currentIsDark: boolean = resolveIsDark(currentState.mode);
const listeners = new Set<Listener>();
let initialized = false;
const notify = () => listeners.forEach((fn) => fn());

export function initAppearance(): void {
  if (initialized) return;
  initialized = true;
  currentState = readStoredAppearance();
  currentIsDark = applyAppearanceToDom(currentState, false);
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
      if (currentState.mode === 'system') {
        currentIsDark = applyAppearanceToDom(currentState, true);
        notify();
      }
    });
  }
}

export const getAppearanceSnapshot = (): AppearanceConfig => currentState;
export const getResolvedDarkSnapshot = (): boolean => currentIsDark;

export function setAppearanceConfig(next: AppearanceConfig, animate = true): void {
  currentState = normalizeAppearance(next);
  writeStoredAppearance(currentState);
  currentIsDark = applyAppearanceToDom(currentState, animate);
  notify();
}

export function updateAppearance(patch: Partial<AppearanceConfig>, animate = true): AppearanceConfig {
  const next = patchAppearance(currentState, patch);
  setAppearanceConfig(next, animate);
  return next;
}

export function hydrateAppearanceFromVault(
  appearance?: Partial<AppearanceSettings>,
  legacy?: { theme?: ThemeMode; palette?: Partial<PaletteSettings> },
): void {
  if (!appearance && !legacy?.theme && !legacy?.palette) return;
  const next = normalizeAppearance(appearance ?? null, legacy);
  if (
    next.mode === currentState.mode &&
    next.primary.hue === currentState.primary.hue &&
    next.primary.chroma === currentState.primary.chroma &&
    next.accentColor.hue === currentState.accentColor.hue &&
    next.accentColor.chroma === currentState.accentColor.chroma &&
    next.typography === currentState.typography &&
    next.readingScale === currentState.readingScale
  ) {
    return;
  }
  currentState = next;
  writeStoredAppearance(next);
  currentIsDark = applyAppearanceToDom(next, false);
  notify();
}

const subscribe = (listener: Listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useAppearance() {
  const config = useSyncExternalStore(subscribe, getAppearanceSnapshot, () => DEFAULT_APPEARANCE);
  const isDark = useSyncExternalStore(subscribe, getResolvedDarkSnapshot, () => true);
  return { config, isDark, update: updateAppearance, setConfig: setAppearanceConfig };
}
