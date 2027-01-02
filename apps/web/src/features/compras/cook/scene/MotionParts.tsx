import { usePaint } from './Paint';
import type { ReactNode } from 'react';
import type { Scene } from './resolveScene';

type MoveProps = { values: string; seconds: number; type?: 'translate' | 'rotate' | 'scale'; offset?: number; children: ReactNode };

export function Move({ children, values, seconds, offset = 0, type = 'translate' }: MoveProps) {
  const points = values.split(';');
  const ease = points.length <= 6 && seconds > .6 && type !== 'rotate';
  return <g>
    <animateTransform calcMode={ease ? 'spline' : 'linear'}
      keySplines={ease ? points.slice(1).map(() => '.36 0 .32 1').join(';') : undefined} attributeName="transform" type={type} values={values} dur={seconds + 's'}
      begin={-offset + 's'} repeatCount="indefinite" />
    {children}
  </g>;
}

// The grip is centered at the origin. The wrist always follows the tool.
export function Grip({ hand, x = 0, y = 0, angle = 0 }: Pick<Scene, 'hand'> & { x?: number; y?: number; angle?: number }) {
  const paint = usePaint();
  if (hand === 'hidden') return null;
  return <g transform={`translate(${x} ${y}) rotate(${angle})`} fill={paint('skin')} strokeWidth="2.5">
    <path d="M13-15L40-23L52 1L23 15Q7 26-10 14Q-24 7-16-6L-7-15Z"/>
    <path d="M24-20L49-30Q55-31 58-24L65-2Q67 5 61 7L36 15Q29 16 27 9L20-12Z" fill={paint('jade')}/>
    <path d="M30-18L38 9M43-22L51 5" stroke="#b7e8ce" strokeWidth="4"/>
    <path d="M15 4Q13 9 7 6L-6 1Q-19 8-22-2C-25-13-8-24 5-20L21-14"/>
    <path d="M-9 4L-6 10M0 5L3 13M10 7L12 13" fill="none" stroke="#bd7052" strokeWidth="2.8"/>
  </g>;
}

export function Steam({ y = 74, slow = false }: { y?: number; slow?: boolean }) {
  return <g stroke="currentColor" strokeWidth="6" fill="none">
    {[-1, 0, 1].map(i => {
      const dur = slow ? 3.6 : 2.5;
      return <Move key={i} seconds={dur} offset={i + 1} values={`0 10; ${i*7} -18; 0 -32`}>
        <path d={`M${200 + i*45} ${y} q10 -9 0 -17 t1 -18`}>
          <animate attributeName="opacity" values="0;.26;.18;0" dur={dur+'s'} begin={-(i+1)+'s'} repeatCount="indefinite"/>
        </path>
      </Move>;
    })}
  </g>;
}

export function Bubbles({ y, quiet = false }: { y: number; quiet?: boolean }) {
  return <g stroke="#fff9eb" fill="#fff9eb" fillOpacity=".24" strokeWidth="2.4">
    {[-65,-33,22,57,-10,42,-50,7,72].slice(0,quiet ? 4 : 9).map((x,i) => {
      const seconds = (quiet ? 2.7 : 1.4) + (i % 3)*.24;
      const offset = i*.57;
      return <Move key={x} seconds={seconds} offset={offset} values={`0 5; 2 0; -2 -5; 1 ${quiet ? -12 : -23}`}>
        <circle cx={200+x} cy={y + i%3*5-4} r={4+i%4}>
          <animate attributeName="opacity" values="0;.88;1;0" dur={seconds+'s'} begin={-offset+'s'} repeatCount="indefinite"/>
          <animate attributeName="r" values={`1;${3+i%5};${6+i%5}`} dur={seconds+'s'} begin={-offset+'s'} repeatCount="indefinite"/>
        </circle>
      </Move>;
    })}
  </g>;
}

export function Board() {
  const paint = usePaint();
  return <>
    <path fill="#ad643f" d="M62 151H338V171Q338 186 318 186H82Q62 186 62 171Z"/>
    <path fill={paint('honey')} d="M65 149L97 108Q101 103 114 103H287Q298 103 303 108L335 149Q344 165 320 165H80Q57 165 65 149Z"/>
    <path d="M91 152Q151 148 195 153T315 153M113 113Q142 116 189 113T290 114M121 128H152M250 138H296" fill="none" stroke="#fff1ae" strokeWidth="2" opacity=".52"/>
    <path d="M97 146L116 119H165M233 148H309M82 175H132M260 175H303" fill="none" stroke="#844f38" opacity=".5"/>
  </>;
}
