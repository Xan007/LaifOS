import type { Scene } from './resolveScene';
import { createContext, useContext, useId, type ReactNode } from 'react';

const palette = {
  clay: ['#ffb990', '#ee7560', '#b44150'],
  jade: ['#ace4cf', '#53b2a6', '#346977'],
  steel: ['#dce7ea', '#91baca', '#587595'],
  cast: ['#7987a8', '#475673', '#2e314f'],
  honey: ['#ffe1a6', '#f2bc77', '#d98958'],
  skin: ['#ffe3bc', '#ffbf92', '#e4836d'],
  china: ['#ffffeb', '#fff0cb', '#e9b399'],
  fire: ['#fff399', '#ffb839', '#f56646'],
  oven: ['#ffcf77', '#be5641', '#48273b'],
  glass: ['#eef8fa', '#cde5ea', '#9fc1cb'],
  tray: ['#e8ecee', '#c5d1d8', '#8a9ba8'],
};
type Paint = keyof typeof palette;
const PaintId = createContext('');

export function usePaint() {
  const id = useContext(PaintId);
  return (name: Paint) => 'url(#' + id + name + ')';
}

export function PaintBox({ children }: { children: ReactNode }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return <PaintId.Provider value={id}>
    <defs>
      {Object.entries(palette).map(([name, [light, mid, dark]]) =>
        <radialGradient key={name} id={id + name} cx={name === 'oven' ? '.5' : '.26'} cy=".16" r=".88">
          <stop stopColor={light}/><stop offset=".54" stopColor={mid}/><stop offset="1" stopColor={dark}/>
        </radialGradient>)}
      <pattern id={id + 'cloth'} width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(-9) skewX(24) scale(1 .64)">
        <rect width="26" height="26" fill="#ffe7ca"/>
        <path d="M0 6.5H26M6.5 0V26" stroke="#d86959" strokeOpacity=".38" strokeWidth="13"/>
        <path d="M0 19H26M19 0V26" stroke="#bc4947" strokeOpacity=".26" strokeWidth="1"/>
      </pattern>
    </defs>
    {children}
  </PaintId.Provider>;
}

export function Table({ action, vessel }: Pick<Scene, 'action' | 'vessel'>) {
  const id = useContext(PaintId);
  const paint = usePaint();
  const pan = ['sear', 'saute', 'flip'].includes(action);
  const stovetop = (vessel === 'pan' || vessel === 'pot') && ['pour', 'mix', 'season', 'whisk'].includes(action);
  if (pan || stovetop || ['boil', 'simmer', 'steam'].includes(action)) {
    return <g transform={pan ? 'translate(-29 0)' : undefined}>
      <ellipse cx="200" cy="198" rx="151" ry="11" fill="#632f36" opacity=".22" stroke="none"/>
      <rect x="58" y="170" width="284" height="32" rx="15" fill={paint('steel')}/>
      <rect x="67" y="165" width="266" height="20" rx="10" fill={paint('cast')}/>
      <ellipse cx="200" cy="181" rx="87" ry="10" fill="#ff805a" stroke="#ffd57d"/>
      <circle cx="311" cy="192" r="6" fill="#fff3be"/>
      <path d="M311 192l3 -4" strokeWidth="2"/>
    </g>;
  }
  const applianceShadow =
    action === 'preheat' ||
    action === 'airFry' ||
    action === 'blend' ||
    (action === 'bake' && vessel !== 'tray') ||
    (action === 'chill' && vessel !== 'jar');
  if (applianceShadow) return <g stroke="none">
    <ellipse cx="200" cy="182" rx="143" ry="15" fill="#ad7b68" opacity=".27"/>
    <ellipse cx="200" cy="184" rx="111" ry="8" fill="#65374f" opacity=".25"/>
  </g>;
  return <g stroke="none">
    <path d="M22 163Q39 128 186 136T376 163Q390 200 239 204T22 163" fill="#b98767" opacity=".14"/>
    <g transform="translate(0 4)">
      <path d="M41 152L279 113Q289 111 297 118L361 165Q368 172 355 174L109 201Q99 202 90 195L39 162Q31 155 41 152" fill="#ac5a4c"/>
    </g>
    <path d="M41 152L279 113Q289 111 297 118L361 165Q368 172 355 174L109 201Q99 202 90 195L39 162Q31 155 41 152" fill={'url(#' + id + 'cloth)'}/>
    <ellipse cx="201" cy="175" rx="124" ry="17" fill="#663341" opacity=".26"/>
    <ellipse cx="201" cy="178" rx="89" ry="11" fill="#552239" opacity=".2"/>
    <g transform="translate(64 168) rotate(-24)">
      <path d="M-20 3Q-3-8 22 4Q1 18-20 3" fill="#497965"/>
      <path d="M-20 2Q-5-14 22 4L-3 3Z" fill="#97b95f"/>
      <path d="M-20 2Q-22-20-35-17Q-34-1-20 2" fill="#7ba860"/>
    </g>
    <g fill="#cc8253"><circle cx="319" cy="171" r="3"/><circle cx="331" cy="164" r="2"/><circle cx="325" cy="160" r="1.5"/></g>
  </g>;
}
