export type AppearanceMode = 'light' | 'dark' | 'system';
export type AppearanceStyleId = 'obsidian' | 'editorial' | 'forest' | 'coffee' | 'studio';
export type AppearanceAccentId = 'mauve' | 'terracotta' | 'sage' | 'caramel' | 'indigo' | 'amber' | 'slate';
export type AppearanceFontId = 'clean' | 'editorial' | 'soft' | 'precise';
export type AppearanceScaleId = 'compact' | 'normal' | 'large';
export type AppearanceBackgroundId = 'matte' | 'aurora' | 'mist' | 'paper' | 'dots';

export interface AppearanceConfig {
  mode: AppearanceMode;
  style: AppearanceStyleId;
  accent: AppearanceAccentId;
  typography: AppearanceFontId;
  readingScale: AppearanceScaleId;
  background: AppearanceBackgroundId;
  backgroundMotion: boolean;
}

export interface AppearanceStylePreset {
  id: AppearanceStyleId;
  label: string;
  accent: AppearanceAccentId;
  typography: AppearanceFontId;
  background: AppearanceBackgroundId;
  hueA: number;
  previewDark: { bg: string; surface: string; ink: string; accent: string };
  previewLight: { bg: string; surface: string; ink: string; accent: string };
  fontPreview: string;
}

export interface AppearanceAccentSpec {
  id: AppearanceAccentId;
  label: string;
  hueB: number;
  swatchDark: string;
  swatchLight: string;
}

export const APPEARANCE_STYLES: readonly AppearanceStylePreset[] = [
  {
    id: 'obsidian',
    label: 'Obsidiana',
    accent: 'mauve',
    typography: 'clean',
    background: 'mist',
    hueA: 265,
    previewDark: { bg: 'oklch(0.145 0.008 265)', surface: 'oklch(0.19 0.01 265)', ink: 'oklch(0.93 0.008 265)', accent: 'oklch(0.75 0.095 340)' },
    previewLight: { bg: 'oklch(0.968 0.006 85)', surface: 'oklch(0.925 0.01 85)', ink: 'oklch(0.2 0.012 265)', accent: 'oklch(0.47 0.11 340)' },
    fontPreview: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'editorial',
    label: 'Editorial',
    accent: 'terracotta',
    typography: 'editorial',
    background: 'paper',
    hueA: 68,
    previewDark: { bg: 'oklch(0.152 0.012 62)', surface: 'oklch(0.2 0.015 62)', ink: 'oklch(0.93 0.012 72)', accent: 'oklch(0.74 0.115 44)' },
    previewLight: { bg: 'oklch(0.958 0.018 82)', surface: 'oklch(0.916 0.022 82)', ink: 'oklch(0.21 0.02 62)', accent: 'oklch(0.49 0.13 38)' },
    fontPreview: '"Newsreader", ui-serif, Georgia, serif',
  },
  {
    id: 'forest',
    label: 'Bosque',
    accent: 'sage',
    typography: 'soft',
    background: 'aurora',
    hueA: 158,
    previewDark: { bg: 'oklch(0.146 0.018 158)', surface: 'oklch(0.194 0.022 158)', ink: 'oklch(0.93 0.012 152)', accent: 'oklch(0.76 0.1 154)' },
    previewLight: { bg: 'oklch(0.956 0.014 148)', surface: 'oklch(0.914 0.018 148)', ink: 'oklch(0.2 0.02 158)', accent: 'oklch(0.45 0.105 154)' },
    fontPreview: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'coffee',
    label: 'Café',
    accent: 'caramel',
    typography: 'editorial',
    background: 'paper',
    hueA: 50,
    previewDark: { bg: 'oklch(0.15 0.016 48)', surface: 'oklch(0.2 0.02 48)', ink: 'oklch(0.93 0.014 66)', accent: 'oklch(0.77 0.095 66)' },
    previewLight: { bg: 'oklch(0.952 0.02 72)', surface: 'oklch(0.908 0.024 72)', ink: 'oklch(0.21 0.022 48)', accent: 'oklch(0.48 0.105 58)' },
    fontPreview: '"Newsreader", ui-serif, Georgia, serif',
  },
  {
    id: 'studio',
    label: 'Estudio',
    accent: 'indigo',
    typography: 'precise',
    background: 'dots',
    hueA: 252,
    previewDark: { bg: 'oklch(0.145 0.014 252)', surface: 'oklch(0.194 0.018 252)', ink: 'oklch(0.93 0.01 252)', accent: 'oklch(0.74 0.115 262)' },
    previewLight: { bg: 'oklch(0.964 0.008 242)', surface: 'oklch(0.924 0.012 242)', ink: 'oklch(0.2 0.016 252)', accent: 'oklch(0.46 0.135 262)' },
    fontPreview: '"JetBrains Mono", ui-monospace, monospace',
  },
] as const;

export const APPEARANCE_ACCENTS: readonly AppearanceAccentSpec[] = [
  { id: 'mauve', label: 'Malva', hueB: 340, swatchDark: 'oklch(0.75 0.095 340)', swatchLight: 'oklch(0.47 0.11 340)' },
  { id: 'terracotta', label: 'Terracota', hueB: 40, swatchDark: 'oklch(0.74 0.115 44)', swatchLight: 'oklch(0.49 0.13 38)' },
  { id: 'sage', label: 'Salvia', hueB: 154, swatchDark: 'oklch(0.76 0.1 154)', swatchLight: 'oklch(0.45 0.105 154)' },
  { id: 'caramel', label: 'Caramelo', hueB: 64, swatchDark: 'oklch(0.77 0.095 66)', swatchLight: 'oklch(0.48 0.105 58)' },
  { id: 'indigo', label: 'Índigo', hueB: 262, swatchDark: 'oklch(0.74 0.115 262)', swatchLight: 'oklch(0.46 0.135 262)' },
  { id: 'amber', label: 'Ámbar', hueB: 82, swatchDark: 'oklch(0.79 0.11 82)', swatchLight: 'oklch(0.5 0.12 76)' },
  { id: 'slate', label: 'Pizarra', hueB: 224, swatchDark: 'oklch(0.74 0.055 224)', swatchLight: 'oklch(0.44 0.065 224)' },
] as const;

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

export const APPEARANCE_BACKGROUNDS: readonly { id: AppearanceBackgroundId; label: string; animated: boolean }[] = [
  { id: 'matte', label: 'Mate', animated: false },
  { id: 'aurora', label: 'Aurora', animated: true },
  { id: 'mist', label: 'Bruma', animated: true },
  { id: 'paper', label: 'Papel', animated: false },
  { id: 'dots', label: 'Puntos', animated: false },
] as const;

export const THEME_META_COLORS: Record<AppearanceStyleId, { dark: string; light: string }> = {
  obsidian: { dark: '#17171c', light: '#f6f5f2' },
  editorial: { dark: '#1c1916', light: '#f5f0e6' },
  forest: { dark: '#151d19', light: '#eff4ef' },
  coffee: { dark: '#1d1814', light: '#f4ece1' },
  studio: { dark: '#161922', light: '#f2f5f9' },
};

export const DEFAULT_APPEARANCE: AppearanceConfig = {
  mode: 'dark',
  style: 'obsidian',
  accent: 'mauve',
  typography: 'clean',
  readingScale: 'normal',
  background: 'mist',
  backgroundMotion: true,
};
