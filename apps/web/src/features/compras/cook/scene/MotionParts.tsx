import { usePaint } from './Paint';
import type { ReactNode } from 'react';
import type { Food, Scene } from './resolveScene';
import { Piece } from './Ingredients';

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
    {[-1, 0, 1].map((i) => {
      const dur = slow ? 3.6 : 2.5;
      return <Move key={i} seconds={dur} offset={i + 1} values={`0 10; ${i * 7} -18; 0 -32`}>
        <path d={`M${200 + i * 45} ${y} q10 -9 0 -17 t1 -18`}>
          <animate attributeName="opacity" values="0;.26;.18;0" dur={dur + 's'} begin={-(i + 1) + 's'} repeatCount="indefinite"/>
        </path>
      </Move>;
    })}
  </g>;
}

export function HeatWaves({ y = 132, spread = 46, color = '#ffc266' }: { y?: number; spread?: number; color?: string }) {
  return <g stroke={color} strokeWidth="4.2" fill="none">
    {[-1, 0, 1].map((i) => {
      const dur = 2.2 + Math.abs(i) * 0.25;
      const offset = (i + 1) * 0.6;
      return <Move key={i} seconds={dur} offset={offset} values="0 8; 0 -6; 0 -22">
        <path d={`M${200 + i * spread} ${y} q8 -8 0 -16 t0 -16`}>
          <animate attributeName="opacity" values="0;.8;.38;0" dur={dur + 's'} begin={-offset + 's'} repeatCount="indefinite"/>
        </path>
      </Move>;
    })}
  </g>;
}

export function Bubbles({ y, quiet = false }: { y: number; quiet?: boolean }) {
  return <g stroke="#fff9eb" fill="#fff9eb" fillOpacity=".24" strokeWidth="2.4">
    {[-65, -33, 22, 57, -10, 42, -50, 7, 72].slice(0, quiet ? 4 : 9).map((x, i) => {
      const seconds = (quiet ? 2.7 : 1.4) + (i % 3) * .24;
      const offset = i * .57;
      return <Move key={x} seconds={seconds} offset={offset} values={`0 5; 2 0; -2 -5; 1 ${quiet ? -12 : -23}`}>
        <circle cx={200 + x} cy={y + i % 3 * 5 - 4} r={4 + i % 4}>
          <animate attributeName="opacity" values="0;.88;1;0" dur={seconds + 's'} begin={-offset + 's'} repeatCount="indefinite"/>
          <animate attributeName="r" values={`1;${3 + i % 5};${6 + i % 5}`} dur={seconds + 's'} begin={-offset + 's'} repeatCount="indefinite"/>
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

export function BakingTray({ yOffset = 0 }: { yOffset?: number }) {
  const paint = usePaint();
  return <g transform={`translate(0 ${yOffset})`}>
    <path fill="#7a8c99" d="M56 151H344V167Q344 182 325 182H75Q56 182 56 167Z"/>
    <path fill={paint('tray')} d="M57 148L89 107Q95 101 108 101H292Q305 101 311 107L343 148Q350 162 327 162H73Q50 162 57 148Z"/>
    <path fill="#fff7e4" d="M84 146L108 112Q112 108 122 108H278Q288 108 292 112L316 146Q318 153 305 153H95Q82 153 84 146Z" stroke="#d5b892" strokeWidth="1.6"/>
    <path d="M108 112L120 120M292 112L280 120" stroke="#e4cfa9" strokeWidth="1.6" fill="none"/>
    <path d="M92 154H308" stroke="#fff9eb" strokeWidth="2" opacity=".55" fill="none"/>
  </g>;
}

export function MasonJar({ food, tint, cold = false, rest = false, scene }: {
  food?: Food; tint?: string; cold?: boolean; rest?: boolean; scene: Scene;
}) {
  const paint = usePaint();
  return <g>
    <rect x="148" y="42" width="104" height="19" rx="7" fill={paint('honey')}/>
    <path d="M156 61H244L256 80V162Q256 180 236 180H164Q144 180 144 162V80Z" fill={paint('glass')} fillOpacity=".78"/>
    <path d="M155 61H245" stroke="#ffffff" strokeOpacity=".6" strokeWidth="3"/>
    {food && <g transform="translate(200 132)">
      <Piece food={food} tint={tint} fromFinish={scene.fromFinish} toFinish={scene.toFinish} seconds={scene.seconds} scale={1.15}/>
    </g>}
    <path d="M161 92V156M169 86L173 96" stroke="#fffef5" strokeWidth="5.5" opacity=".55" fill="none"/>
    <path d="M154 67H246M154 73H246" stroke="#8aa8b5" strokeWidth="1.8" opacity=".65" fill="none"/>
    {cold && [171, 229].map((cx) => <g key={cx} transform={`translate(${cx} 102)`}>
      <Move type="rotate" values="0;60" seconds={3.6}>
        <path d="M0-9V9M-8-5L8 5M8-5L-8 5" stroke="#4f93bc" strokeWidth="3.2"/>
      </Move>
    </g>)}
    {rest && <g transform="translate(292 122)">
      <circle r="29" fill={paint('china')}/>
      <path d="M0 0L-9 -8"/>
      <Move type="rotate" values="0;360" seconds={9}><path d="M0 0V-19"/></Move>
    </g>}
  </g>;
}
