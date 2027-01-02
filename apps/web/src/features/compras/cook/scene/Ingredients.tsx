import type { Food } from './resolveScene';

export const colors: Record<Food, string> = {
  water: '#87cee0', milk: '#fff4d4', sauce: '#ea7650', oil: '#ffd462', greens: '#83bd60',
  tomato: '#fa6547', carrot: '#ff953d', onion: '#dda2c9', potato: '#eeb467', mushroom: '#d79159',
  chicken: '#f4b169', fish: '#fb9470', meat: '#be624c', egg: '#fff9e0', beans: '#bc5c49',
  rice: '#fff3cd', pasta: '#ffd163', dough: '#ffdda0', bread: '#dc8b43', cheese: '#ffce50',
  fruit: '#f5656c', chocolate: '#885143', batter: '#ffe49b',
};

export function Piece({ food, x = 0, y = 0, scale = 1, angle = 0 }: {
  food: Food; x?: number; y?: number; scale?: number; angle?: number;
}) {
  const color = colors[food];
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`} fill={color} strokeWidth="2.1">
      {shape(food)}
    </g>
  );
}

function shape(food: Food) {
  switch (food) {
    case 'greens': return <>
      <path d="M-17 16C-37 4-25-8-17-7C-24-27 0-27 3-18C11-31 31-20 24-8Q38 10 4 16Z" />
      <path d="M-21 21L15-12M-4 5l-3-16M-4 5l19-1" stroke="#41784b" fill="none"/>
    </>;
    case 'fruit': return <>
      <path d="M-21-8C-20-24 20-24 21-8C22 4 8 21 0 22Q-19 12-21-8Z"/>
      <path d="M-18-18L-5-18L3-25L5-18L18-17L7-13L1-7L-4-13Z" fill="#7fb74c"/>
      <path d="M-11-5l1 2M0 1v2M10-6l-1 2M-5 8l1 2M7 7l-1 2" stroke="#fff0a1" strokeWidth="3"/>
    </>;
    case 'tomato': return <>
      <path d="M0-16C27-27 35 16 6 20C-25 26-37-20 0-16Z"/>
      <path d="M-14-18L-2-15L2-25L6-16L17-17L7-10L0-6L-4-12Z" fill="#87c068"/>
      <path d="M-15-5q-4 4-2 9" fill="none" stroke="#ffd1a5" strokeWidth="5"/>
    </>;
    case 'carrot': return <>
      <path d="M13-9Q25-27 28-15L22-7Q39-13 35-3L24 1Q36 10 23 12L12 7" fill="#95c564"/>
      <path d="M-29 2Q-35-3 8-14C25-17 24 17 9 14Q-20 11-29 2Z"/>
      <path d="M6-12l-1 7M-7 10v-5M-16-4l1 4" stroke="#b35723"/>
    </>;
    case 'egg': return <>
      <path d="M-27-7Q-16-23 4-17C30-23 38 7 19 13C-5 28-35 16-27-7Z" />
      <ellipse rx="12" ry="10" fill="#ffb52d"/><circle cx="-4" cy="-3" r="3" fill="#fff3b7" stroke="none"/>
    </>;
    case 'fish': return <>
      <path d="M-29 9L-23-10Q-1-24 25-6L30 8Q12 22-29 9Z"/>
      <path d="M-17-9q10 4 10 17M0-12Q9-4 8 11M16-8l4 15" stroke="#ffe7cb" strokeWidth="4" fill="none"/>
    </>;
    case 'onion': return <>
      <path d="M0-23C4-13 24-15 23 4C22 28-26 25-23 3Q-21-10-5-14Z"/>
      <path d="M-4-11Q-20 5-5 15M4-11Q17 3 6 15" stroke="#fae3f1" fill="none"/>
    </>;
    case 'mushroom': return <>
      <path d="M-7-7L-11 15Q0 23 10 15L6-7" fill="#fff2d0"/>
      <path d="M-24 0C-24-30 23-30 24 0Q10 10-24 0Z"/>
      <path d="M-13-9l5-4" stroke="#ffe4bf" strokeWidth="5"/>
    </>;
    case 'bread': case 'dough': return <>
      <path d="M-30 8C-33-18-12-23 8-19C25-16 36 5 26 13Q-18 25-30 8Z"/>
      <path d="M-29 4Q-10 17 29 4Q29 19-6 17Q-28 16-29 4" fill="#9a4626" opacity=".3" stroke="none"/>
      <path d="M-15-13l6 10M-2-16l7 11M12-13l6 9" stroke="#fff0bf" strokeWidth="5"/>
    </>;
    case 'cheese': return <>
      <path d="M-26 12V-4L20-18L26 12Z"/><path d="M-24-3L25 0" />
      <g fill="#df8a31" stroke="none"><circle cx="-9" cy="5" r="4"/><circle cx="13" cy="-6" r="4"/></g>
    </>;
    case 'pasta': return <g fill="none">
      {[0,8,16,24].map(i => <g key={i} transform={`translate(0 ${i-12})`}>
        <path d="M-26 3Q-14-9 0 0T26-2" strokeWidth="10"/>
        <path d="M-26 3Q-14-9 0 0T26-2" stroke={colors.pasta} strokeWidth="6"/>
      </g>)}
    </g>;
    case 'beans': case 'rice': return <>{[[-14,1],[0,-10],[12,3],[-1,10]].map(([x,y]) =>
      <ellipse key={x} cx={x} cy={y} rx="10" ry={food === 'beans' ? 7 : 4} transform={`rotate(-28 ${x} ${y})`}/>)}</>;
    case 'water': case 'oil': case 'milk': case 'batter': case 'sauce':
      return <><path d="M0-22C-6-9-22 3-10 15C-2 24 18 16 13 1Z"/><path d="M-7 2v5" stroke="#fff" /></>;
    default: return <>
      <path d="M-21-9Q-13-21 14-15Q26-10 22 8Q16 20-16 14Q-28 11-21-9Z"/>
      <path d="M-15-6Q-11-11-3-10" stroke="#ffedba" strokeWidth="4" fill="none"/>
      <path d="M-13 8Q7 13 16 5" stroke="#784129" opacity=".45" fill="none"/>
    </>;
  }
}
