import type { CookFinish } from '@laifos/core';
import type { Food } from './resolveScene';
import { FINISH_KEY_TIMES, FINISH_SPLINES, finishFoodColor, tintPalette } from './colorMix';

export const colors: Record<Food, string> = {
  water: '#87cee0', milk: '#fff4d4', sauce: '#ea7650', oil: '#ffd462', greens: '#83bd60',
  tomato: '#fa6547', carrot: '#ff953d', onion: '#dda2c9', potato: '#eeb467', mushroom: '#d79159',
  chicken: '#f4b169', fish: '#fb9470', meat: '#be624c', egg: '#fff9e0', beans: '#bc5c49',
  rice: '#fff3cd', pasta: '#ffd163', dough: '#ffdda0', bread: '#dc8b43', cheese: '#ffce50',
  fruit: '#f5656c', chocolate: '#885143', batter: '#ffe49b',
  powder: '#fff6e4', butter: '#ffe57f', spices: '#b66941', pastry: '#f6d8a6',
};

interface PieceProps {
  food: Food;
  tint?: string;
  fromFinish?: CookFinish;
  toFinish?: CookFinish;
  seconds?: number;
  x?: number;
  y?: number;
  scale?: number;
  angle?: number;
}

export function Piece({
  food, tint, fromFinish, toFinish, seconds = 4, x = 0, y = 0, scale = 1, angle = 0,
}: PieceProps) {
  const baseColor = tint ?? colors[food];
  const transitions = Boolean(fromFinish && toFinish && fromFinish !== toFinish);
  const startFill = fromFinish ? finishFoodColor(baseColor, fromFinish) : baseColor;
  const endFill = toFinish ? finishFoodColor(baseColor, toFinish) : startFill;
  const dur = `${seconds}s`;
  const melting = transitions && toFinish === 'melted' && ['butter', 'cheese', 'chocolate'].includes(food);
  const foaming = transitions && toFinish === 'foamy';
  const colorShift = transitions && food !== 'pasta';
  const p = tintPalette(colors[food], tint);

  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`} fill={startFill} strokeWidth="2.1">
      {colorShift && (
        <animate data-shot-dur="" attributeName="fill" values={`${startFill};${endFill};${endFill};${startFill}`}
          keyTimes={FINISH_KEY_TIMES} calcMode="spline" keySplines={FINISH_SPLINES} dur={dur} repeatCount="indefinite"/>
      )}
      <g>
        {melting && (
          <animateTransform data-shot-dur="" attributeName="transform" type="scale"
            values="1 1;1.24 .66;1.24 .66;1 1" keyTimes={FINISH_KEY_TIMES} calcMode="spline"
            keySplines={FINISH_SPLINES} dur={dur} repeatCount="indefinite"/>
        )}
        {foaming && (
          <animateTransform data-shot-dur="" attributeName="transform" type="scale"
            values="1 1;1.07 1.1;1.07 1.1;1 1" keyTimes={FINISH_KEY_TIMES} calcMode="spline"
            keySplines={FINISH_SPLINES} dur={dur} repeatCount="indefinite"/>
        )}
        {shape(food, p, tint, transitions, startFill, endFill, dur)}
      </g>
    </g>
  );
}

function shape(
  food: Food,
  p: ReturnType<typeof tintPalette>,
  tint: string | undefined,
  transitions: boolean,
  startFill: string,
  endFill: string,
  dur: string,
) {
  switch (food) {
    case 'powder': return <>
      <path d="M-26 14Q-21-5-4-12Q4-15 11-10Q24-2 27 14Q0 21-26 14Z"/>
      <path d="M-19 11Q-4 17 20 11Q14 19-6 17Q-18 16-19 11" fill={p.dark} opacity=".22" stroke="none"/>
      <path d="M-13 0Q-5-9 6-5" fill="none" stroke={p.light} strokeWidth="3.8"/>
      <g fill={p.base} strokeWidth="1.2">
        <circle cx="-18" cy="-8" r="2.2"/><circle cx="-7" cy="-18" r="1.9"/>
        <circle cx="9" cy="-16" r="2.3"/><circle cx="19" cy="-5" r="1.8"/>
      </g>
    </>;
    case 'butter': return <>
      <path d="M-21-4L-2-14L22-5L22 10L2 19L-21 10Z"/>
      <path d="M-21-4L2 5L22-5L2-14Z" fill={tint ? p.light : '#fff6bf'} stroke="none"/>
      <path d="M2 5L22-5L22 10L2 19Z" fill={tint ? p.dark : '#e2ae3d'} opacity=".42" stroke="none"/>
      <path d="M-21-4L2 5L22-5M2 5V19" fill="none" strokeWidth="1.9"/>
      <path d="M-12-5L-2-10" stroke="#fffef0" strokeWidth="3.2" fill="none"/>
    </>;
    case 'spices': return <>
      <path d="M-22 13Q-15-6 0-10Q16-6 22 13Q0 19-22 13Z"/>
      <path d="M-11-1Q-2-7 8-2" fill="none" stroke={p.light} strokeWidth="3"/>
      <g fill={p.dark} strokeWidth="1.2">
        <ellipse cx="-11" cy="5" rx="3.4" ry="2.2" transform="rotate(-24 -11 5)"/>
        <ellipse cx="9" cy="6" rx="3.2" ry="2" transform="rotate(28 9 6)"/>
        <circle cx="0" cy="-2" r="2.4"/>
      </g>
      <path d="M12-10Q19-18 24-13Q18-6 12-10Z" fill={tint ? p.accent : '#7ba860'} strokeWidth="1.4"/>
    </>;
    case 'pastry': return <>
      <path d="M-23 7C-25-13-11-18 1-17C14-18 26-10 23 7C21 17-20 18-23 7Z"/>
      <path d="M-20 5Q0 14 21 5Q18 15-4 15Q-18 14-20 5" fill={tint ? p.dark : '#a66238'} opacity=".26" stroke="none"/>
      <path d="M-12-9Q-3-13 6-10" stroke={p.light} strokeWidth="3.8" fill="none"/>
      <g fill={p.dark} opacity=".45" stroke="none">
        <circle cx="-8" cy="1" r="1.8"/><circle cx="3" cy="-2" r="1.6"/><circle cx="9" cy="3" r="1.7"/>
      </g>
    </>;
    case 'greens': return <>
      <path d="M-17 16C-37 4-25-8-17-7C-24-27 0-27 3-18C11-31 31-20 24-8Q38 10 4 16Z" />
      <path d="M-21 21L15-12M-4 5l-3-16M-4 5l19-1" stroke={tint ? p.dark : '#41784b'} fill="none"/>
    </>;
    case 'fruit': return <>
      <path d="M-21-8C-20-24 20-24 21-8C22 4 8 21 0 22Q-19 12-21-8Z"/>
      <path d="M-18-18L-5-18L3-25L5-18L18-17L7-13L1-7L-4-13Z" fill="#7fb74c"/>
      <path d="M-11-5l1 2M0 1v2M10-6l-1 2M-5 8l1 2M7 7l-1 2" stroke="#fff0a1" strokeWidth="3"/>
    </>;
    case 'tomato': return <>
      <path d="M0-16C27-27 35 16 6 20C-25 26-37-20 0-16Z"/>
      <path d="M-14-18L-2-15L2-25L6-16L17-17L7-10L0-6L-4-12Z" fill="#87c068"/>
      <path d="M-15-5q-4 4-2 9" fill="none" stroke={tint ? p.light : '#ffd1a5'} strokeWidth="5"/>
    </>;
    case 'carrot': return <>
      <path d="M13-9Q25-27 28-15L22-7Q39-13 35-3L24 1Q36 10 23 12L12 7" fill="#95c564"/>
      <path d="M-29 2Q-35-3 8-14C25-17 24 17 9 14Q-20 11-29 2Z"/>
      <path d="M6-12l-1 7M-7 10v-5M-16-4l1 4" stroke={tint ? p.dark : '#b35723'}/>
    </>;
    case 'egg': return <>
      <path d="M-27-7Q-16-23 4-17C30-23 38 7 19 13C-5 28-35 16-27-7Z" />
      <ellipse rx="12" ry="10" fill="#ffb52d"/><circle cx="-4" cy="-3" r="3" fill="#fff3b7" stroke="none"/>
    </>;
    case 'fish': return <>
      <path d="M-29 9L-23-10Q-1-24 25-6L30 8Q12 22-29 9Z"/>
      <path d="M-17-9q10 4 10 17M0-12Q9-4 8 11M16-8l4 15" stroke={tint ? p.light : '#ffe7cb'} strokeWidth="4" fill="none"/>
    </>;
    case 'onion': return <>
      <path d="M0-23C4-13 24-15 23 4C22 28-26 25-23 3Q-21-10-5-14Z"/>
      <path d="M-4-11Q-20 5-5 15M4-11Q17 3 6 15" stroke={tint ? p.light : '#fae3f1'} fill="none"/>
    </>;
    case 'mushroom': return <>
      <path d="M-7-7L-11 15Q0 23 10 15L6-7" fill="#fff2d0"/>
      <path d="M-24 0C-24-30 23-30 24 0Q10 10-24 0Z"/>
      <path d="M-13-9l5-4" stroke={tint ? p.light : '#ffe4bf'} strokeWidth="5"/>
    </>;
    case 'bread': case 'dough': return <>
      <path d="M-30 8C-33-18-12-23 8-19C25-16 36 5 26 13Q-18 25-30 8Z"/>
      <path d="M-29 4Q-10 17 29 4Q29 19-6 17Q-28 16-29 4" fill={tint ? p.dark : '#9a4626'} opacity=".3" stroke="none"/>
      <path d="M-15-13l6 10M-2-16l7 11M12-13l6 9" stroke={tint ? p.light : '#fff0bf'} strokeWidth="5"/>
    </>;
    case 'cheese': return <>
      <path d="M-26 12V-4L20-18L26 12Z"/><path d="M-24-3L25 0" />
      <g fill={tint ? p.dark : '#df8a31'} stroke="none"><circle cx="-9" cy="5" r="4"/><circle cx="13" cy="-6" r="4"/></g>
    </>;
    case 'pasta': return <g fill="none">
      {[0, 8, 16, 24].map((i) => <g key={i} transform={`translate(0 ${i - 12})`}>
        <path d="M-26 3Q-14-9 0 0T26-2" strokeWidth="10"/>
        <path d="M-26 3Q-14-9 0 0T26-2" stroke={startFill} strokeWidth="6">
          {transitions && (
            <animate data-shot-dur="" attributeName="stroke" values={`${startFill};${endFill};${endFill};${startFill}`}
              keyTimes={FINISH_KEY_TIMES} calcMode="spline" keySplines={FINISH_SPLINES} dur={dur} repeatCount="indefinite"/>
          )}
        </path>
      </g>)}
    </g>;
    case 'beans': case 'rice': return <>{[[-14, 1], [0, -10], [12, 3], [-1, 10]].map(([px, py]) =>
      <ellipse key={px} cx={px} cy={py} rx="10" ry={food === 'beans' ? 7 : 4} transform={`rotate(-28 ${px} ${py})`}/>)}</>;
    case 'water': case 'oil': case 'milk': case 'batter': case 'sauce':
      return <><path d="M0-22C-6-9-22 3-10 15C-2 24 18 16 13 1Z"/><path d="M-7 2v5" stroke="#fff" /></>;
    default: return <>
      <path d="M-21-9Q-13-21 14-15Q26-10 22 8Q16 20-16 14Q-28 11-21-9Z"/>
      <path d="M-15-6Q-11-11-3-10" stroke={tint ? p.light : '#ffedba'} strokeWidth="4" fill="none"/>
      <path d="M-13 8Q7 13 16 5" stroke={tint ? p.dark : '#784129'} opacity=".45" fill="none"/>
    </>;
  }
}
