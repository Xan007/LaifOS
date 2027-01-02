import type { CookFinish } from '@laifos/core';

/** Shared timing for fromFinish -> toFinish transitions with a brief hold at the finished state. */
export const FINISH_KEY_TIMES = '0;0.74;0.92;1';
export const FINISH_SPLINES = '.36 0 .32 1; 0 0 1 1; .42 0 .58 1';

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const value = parseInt(full, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
}

/** Linear RGB mix between two #RRGGBB colors. */
export function mixHex(a: string, b: string, t: number): string {
  const ratio = Math.max(0, Math.min(1, t));
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  return toHex(ar + (br - ar) * ratio, ag + (bg - ag) * ratio, ab + (bb - ab) * ratio);
}

/** Derives highlight, shadow, and accent tones from a base color (or explicit tint) to keep hand-drawn depth. */
export function tintPalette(baseHex: string, tint?: string) {
  const base = tint ?? baseHex;
  return {
    base,
    light: mixHex(base, '#fff9eb', 0.48),
    dark: mixHex(base, '#573748', 0.38),
    accent: mixHex(base, '#573748', 0.22),
  };
}

/** Maps a food base color toward its cooked/finished visual cue. */
export function finishFoodColor(baseColor: string, finish: CookFinish): string {
  switch (finish) {
    case 'golden': return mixHex(baseColor, '#d87d32', 0.52);
    case 'melted': return mixHex(baseColor, '#ffe99a', 0.32);
    case 'foamy': return mixHex(baseColor, '#fff8e8', 0.46);
    case 'bubbling': return mixHex(baseColor, '#e86f44', 0.14);
    default: return baseColor;
  }
}
