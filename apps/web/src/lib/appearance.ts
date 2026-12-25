import { useSyncExternalStore } from 'react';
import type { AppearanceSettings, PaletteSettings, ThemeMode } from '@laifos/core';
import {
  APPEARANCE_ACCENTS,
  APPEARANCE_BACKGROUNDS,
  APPEARANCE_FONTS,
  APPEARANCE_SCALES,
  APPEARANCE_STYLES,
  DEFAULT_APPEARANCE,
  THEME_META_COLORS,
  type AppearanceConfig,
  type AppearanceMode,
  type AppearanceStyleId,
} from './appearancePresets';

export * from './appearancePresets';

export const APPEARANCE_STORAGE_KEY = 'laifos:appearance:v1';

const STYLE_IDS = new Set<string>(APPEARANCE_STYLES.map((s) => s.id));
const ACCENT_IDS = new Set<string>(APPEARANCE_ACCENTS.map((a) => a.id));
const FONT_IDS = new Set<string>(APPEARANCE_FONTS.map((f) => f.id));
const SCALE_IDS = new Set<string>(APPEARANCE_SCALES.map((s) => s.id));
const BG_IDS = new Set<string>(APPEARANCE_BACKGROUNDS.map((b) => b.id));
const MODE_IDS = new Set<string>(['light', 'dark', 'system']);

function inferLegacyStyle(palette?: Partial<PaletteSettings>): AppearanceStyleId {
  const hue = palette?.primaryHue;
  if (typeof hue !== 'number') return DEFAULT_APPEARANCE.style;
  if (hue >= 120 && hue <= 190) return 'forest';
  if (hue >= 25 && hue <= 75) return 'editorial';
  if (hue >= 210 && hue <= 260) return 'studio';
  return 'obsidian';
}

export function normalizeAppearance(
  raw?: Partial<AppearanceConfig> | null,
  legacy?: { theme?: ThemeMode; palette?: Partial<PaletteSettings> },
): AppearanceConfig {
  const inferredStyle = inferLegacyStyle(legacy?.palette);
  const presetFallback = APPEARANCE_STYLES.find((s) => s.id === inferredStyle) ?? APPEARANCE_STYLES[0];
  const style = raw?.style && STYLE_IDS.has(raw.style) ? raw.style : inferredStyle;
  const matchedPreset = APPEARANCE_STYLES.find((s) => s.id === style) ?? presetFallback;

  const mode: AppearanceMode =
    raw?.mode && MODE_IDS.has(raw.mode)
      ? raw.mode
      : legacy?.theme === 'light' || legacy?.theme === 'dark'
        ? legacy.theme
        : DEFAULT_APPEARANCE.mode;

  return {
    mode,
    style,
    accent: raw?.accent && ACCENT_IDS.has(raw.accent) ? raw.accent : matchedPreset.accent,
    typography: raw?.typography && FONT_IDS.has(raw.typography) ? raw.typography : matchedPreset.typography,
    readingScale:
      raw?.readingScale && SCALE_IDS.has(raw.readingScale) ? raw.readingScale : DEFAULT_APPEARANCE.readingScale,
    background: raw?.background && BG_IDS.has(raw.background) ? raw.background : matchedPreset.background,
    backgroundMotion:
      typeof raw?.backgroundMotion === 'boolean' ? raw.backgroundMotion : DEFAULT_APPEARANCE.backgroundMotion,
  };
}

export function applyStylePreset(current: AppearanceConfig, styleId: AppearanceStyleId): AppearanceConfig {
  const preset = APPEARANCE_STYLES.find((s) => s.id === styleId);
  if (!preset) return current;
  return {
    ...current,
    style: preset.id,
    accent: preset.accent,
    typography: preset.typography,
    background: preset.background,
  };
}

export function patchAppearance(current: AppearanceConfig, patch: Partial<AppearanceConfig>): AppearanceConfig {
  return normalizeAppearance({ ...current, ...patch });
}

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
  const style = APPEARANCE_STYLES.find((s) => s.id === config.style) ?? APPEARANCE_STYLES[0];
  const accent = APPEARANCE_ACCENTS.find((a) => a.id === config.accent) ?? APPEARANCE_ACCENTS[0];
  return {
    theme: resolveIsDark(config.mode) ? 'dark' : 'light',
    palette: {
      preset: config.style,
      primaryHue: style.hueA,
      auraHue: accent.hueB,
      intensity: config.background === 'matte' ? 0 : 42,
    },
    appearance: { ...config },
  };
}

export function readStoredAppearance(): AppearanceConfig {
  if (typeof window === 'undefined') return DEFAULT_APPEARANCE;
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return DEFAULT_APPEARANCE;
    return normalizeAppearance(JSON.parse(raw) as Partial<AppearanceConfig>);
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function writeStoredAppearance(config: AppearanceConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Storage quota or private browsing
  }
}

let transitionTimer: number | undefined;

export function applyAppearanceToDom(config: AppearanceConfig, animate = false): boolean {
  const isDark = resolveIsDark(config.mode);
  if (typeof document === 'undefined') return isDark;

  const root = document.documentElement;
  const style = APPEARANCE_STYLES.find((s) => s.id === config.style) ?? APPEARANCE_STYLES[0];
  const accent = APPEARANCE_ACCENTS.find((a) => a.id === config.accent) ?? APPEARANCE_ACCENTS[0];

  if (animate && typeof window !== 'undefined') {
    root.classList.add('appearance-transitioning');
    window.clearTimeout(transitionTimer);
    transitionTimer = window.setTimeout(() => root.classList.remove('appearance-transitioning'), 200);
  }

  root.classList.toggle('dark', isDark);
  root.dataset.style = config.style;
  root.dataset.accent = config.accent;
  root.dataset.font = config.typography;
  root.dataset.scale = config.readingScale;
  root.dataset.bg = config.background;
  root.style.setProperty('--hue-a', String(style.hueA));
  root.style.setProperty('--hue-b', String(accent.hueB));
  root.style.setProperty('--grad-intensity', config.background === 'matte' ? '0' : '0.42');

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_META_COLORS[config.style][isDark ? 'dark' : 'light']);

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
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    mql.addEventListener?.('change', () => {
      if (currentState.mode === 'system') {
        currentIsDark = applyAppearanceToDom(currentState, true);
        notify();
      }
    });
  }
}

export function getAppearanceSnapshot(): AppearanceConfig {
  return currentState;
}

export function getResolvedDarkSnapshot(): boolean {
  return currentIsDark;
}

export function setAppearanceConfig(next: AppearanceConfig, animate = true): void {
  const normalized = normalizeAppearance(next);
  currentState = normalized;
  writeStoredAppearance(normalized);
  currentIsDark = applyAppearanceToDom(normalized, animate);
  notify();
}

export function updateAppearance(patch: Partial<AppearanceConfig>): AppearanceConfig {
  const next = patchAppearance(currentState, patch);
  setAppearanceConfig(next, true);
  return next;
}

export function selectAppearanceStyle(styleId: AppearanceStyleId): AppearanceConfig {
  const next = applyStylePreset(currentState, styleId);
  setAppearanceConfig(next, true);
  return next;
}

export function hydrateAppearanceFromVault(
  appearance?: Partial<AppearanceSettings>,
  legacy?: { theme?: ThemeMode; palette?: Partial<PaletteSettings> },
): void {
  if (!appearance && !legacy?.theme && !legacy?.palette) return;
  const next = normalizeAppearance(appearance ?? null, legacy);
  const same =
    next.mode === currentState.mode &&
    next.style === currentState.style &&
    next.accent === currentState.accent &&
    next.typography === currentState.typography &&
    next.readingScale === currentState.readingScale &&
    next.background === currentState.background &&
    next.backgroundMotion === currentState.backgroundMotion;
  if (same) return;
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
  return { config, isDark, update: updateAppearance, selectStyle: selectAppearanceStyle, setConfig: setAppearanceConfig };
}
