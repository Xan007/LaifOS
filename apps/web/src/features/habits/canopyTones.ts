import type { TreeVitality } from './leaves';
import type { Species } from './species';

// Keep the canopy in the selected hue family. Species determine depth and texture.
export function canopyTones(kind: Species, hue: number, vitality: TreeVitality) {
  const flowering = kind === 'cherry';
  const depth = flowering ? .105 : kind === 'cypress' ? -.075 : kind === 'olive' ? .035 : 0;
  const chroma = kind === 'olive' ? .68 : flowering ? .85 : 1;
  const season = vitality === 'dormant' ? .27 : vitality === 'autumn' ? .72 : 1;
  const tone = (l: number, c: number, shift: number) =>
    `oklch(${Math.min(.95, l + depth)} ${c * chroma * season} ${hue + shift})`;
  return [
    tone(.39, .071, 12),
    tone(.51, .102, 0),
    tone(.69, .114, -9),
    tone(.85, .09, -16),
  ] as const;
}
