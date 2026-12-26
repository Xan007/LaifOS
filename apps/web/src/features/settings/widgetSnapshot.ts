import { formatOklchSwatch, type AppearanceConfig } from '../../lib/appearance';

export const captions = {
  morning: 'Nuevo día', pending: '2 por hoy', done: 'Día cumplido', rhythm: 'Buen ritmo',
  rest: 'Hoy descansas', night: 'A descansar', gentle_return: 'Aquí seguimos', workout_live: 'Vuelta 2 de 3',
};
export type Scene = keyof typeof captions;

export function sceneFor(hour: number, count: number, total: number, rest: boolean,
  live: boolean, streak: number, idle: number): Scene {
  if (live) return 'workout_live';
  if (hour >= 22 || hour < 5) return 'night';
  if (rest) return 'rest';
  if (idle >= 3) return 'gentle_return';
  if (streak >= 3 && hour < 16) return 'rhythm';
  if (total && count === total) return 'done';
  return total && hour >= 9 ? 'pending' : 'morning';
}

// OKLab to linear sRGB followed by the sRGB transfer function.
export function toHex(swatch: string) {
  const [L, c, hue] = swatch.slice(6, -1).split(' ').map(Number);
  const a = c * Math.cos(hue * Math.PI / 180), b = c * Math.sin(hue * Math.PI / 180);
  const l = (L + .39633778*a + .21580376*b) ** 3;
  const m = (L - .10556135*a - .06385417*b) ** 3;
  const s = (L - .08948418*a - 1.29148555*b) ** 3;
  return '#' + [4.07674166*l - 3.30771159*m + .23096993*s,
    -1.268438*l + 2.6097574*m - .3413194*s, -.00419609*l - .70341861*m + 1.7076147*s]
    .map(x => x <= .0031308 ? 12.92*x : 1.055*x**(1/2.4)-.055)
    .map(x => Math.round(Math.max(0, Math.min(1,x))*255).toString(16).padStart(2,'0')).join('');
}

export function widgetColors(config: AppearanceConfig, dark: boolean) {
  return {
    primaryHex: toHex(formatOklchSwatch('primary', config.primary, dark)),
    accentHex: toHex(formatOklchSwatch('accent', config.accentColor, dark)),
  };
}
