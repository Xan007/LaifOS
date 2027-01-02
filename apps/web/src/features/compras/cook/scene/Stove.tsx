import { usePaint } from './Paint';
import type { Scene } from './resolveScene';
import { colors, Piece } from './Ingredients';
import { Grip, Bubbles, Move, Steam } from './MotionParts';

export function Finish({ scene, y }: { scene: Scene; y: number }) {
  if (scene.finish === 'bubbling' || scene.finish === 'foamy') return <Bubbles y={y} quiet={scene.pace === 'gentle'}/>;
  if (scene.finish === 'melted') return <path d={`M144 ${y}q20-12 42-4t34-4t35 5q-1 12-13 9t-14 9t-17-5t-30 0t-37-10Z`}
    fill="#ffe486" stroke="#dca24a" strokeWidth="2">
    <animate attributeName="opacity" values=".48;1;.48" dur="3s" repeatCount="indefinite"/>
  </path>;
  if (scene.finish !== 'golden') return null;
  return <g transform={`translate(200 ${y})`} stroke="#9f4f27" strokeWidth="4">
    <animate attributeName="opacity" values=".3;1;.3" dur="3.6s" repeatCount="indefinite"/>
    <path d="M-12 3l6-8M-2 5l6-8M8 5l6-8"/>
  </g>;
}

export function Pot({ scene }: { scene: Scene }) {
  const paint = usePaint();
  const { action, food, pace, finish } = scene;
  const quiet = action === 'simmer' || pace === 'gentle';
  const lid = action === 'steam' || scene.covered;
  const liquid = ['water','milk','oil','sauce','chocolate','batter'].includes(food);
  return <>
    <Steam slow={quiet} y={lid ? 67 : 84} />
    <g fill={paint('clay')}>
      <path d="M107 105Q51 81 60 113Q63 125 108 130M293 105Q349 81 340 113Q337 125 292 130"/>
      <path d="M94 91L106 163C111 200 289 200 294 163L306 91Z" />
      <path d="M109 157C131 179 269 179 292 158L289 168C271 194 127 194 111 168Z" fill="#b2453e" stroke="none"/>
      <path d="M120 126l4 22m4 9l2 1" stroke="#ffb688" strokeWidth="7"/>
      <ellipse cx="200" cy="94" rx="109" ry="29" fill="#ffe2ad"/>
      <ellipse cx="200" cy="94" rx="97" ry="21" fill={liquid ? colors[food] : '#f5bf65'} strokeWidth="3"/>
      <path d="M123 92Q145 79 185 82M229 108L264 103" fill="none" stroke="#fff6da" strokeWidth="4"/>
    </g>
    {!liquid && [-1,0,1].map(i => <Move key={i} values="0 2;4 -3;0 2" seconds={2.2} offset={i+1}>
      <Piece food={food} x={200+i*49} y={94+i%2*3} angle={i*14} scale={.76}/>
    </Move>)}
    <Finish scene={scene} y={94}/>
    {finish !== 'bubbling' && finish !== 'foamy' && <Bubbles y={94} quiet={quiet}/>}
    {lid && <Move seconds={1.8} values="0 0;0 -3;0 0;0 0">
      <ellipse cx="200" cy="53" rx="24" ry="14" fill="#814a37"/>
      <path d="M91 91C100 43 300 43 309 91C308 119 92 119 91 91Z" fill="#b7dfdf" fillOpacity=".45"/>
      <path d="M122 80Q135 70 162 69" fill="none" stroke="#ffd4a5" strokeWidth="6"/>
    </Move>}
    {[-1,0,1].map(i => <Move type="scale" seconds={1.1} offset={i+1} values="1 1;1 1.018;1 1" key={i}>
      <path transform={`translate(${200+38*i} 188)`} d="M-10 0Q-14-7-3-19Q-1-10 5-9L9-14Q16 4 0 5Q-7 5-10 0Z"
        fill={paint('fire')} strokeWidth="2.8"/>
    </Move>)}
  </>;
}

export function Skillet({ scene }: { scene: Scene }) {
  const paint = usePaint();
  const { food, action, hand } = scene;
  const toss = action === 'flip' || action === 'saute';
  const single = ['egg','fish','bread','meat'].includes(food) || action === 'flip';
  return <>
    {!toss && <Steam y={109}/>}
    <Move seconds={2.4} values={toss ? '0 0;0 0;9 3;-9 -7;0 0;0 0' : '0 0;0 0'}>
      <path d="M259 135L338 84Q355 75 361 89L363 94Q365 103 354 110L261 154Z" fill="#ba7343"/>
      <path d="M286 128L344 94" stroke="#efac64"/>
      <Grip x={311} y={115} hand={hand} angle={-5}/>
      <path d="M52 124Q61 185 170 185Q281 185 290 124" fill={paint('cast')}/>
      <ellipse cx="171" cy="125" rx="119" ry="34" fill="#87979f"/>
      <ellipse cx="171" cy="125" rx="106" ry="25" fill="#384454"/>
      <path d="M78 124Q87 114 111 114M235 137L256 130M102 160Q130 170 154 169" fill="none" stroke="#ffd58b" strokeWidth="3"/>
    </Move>
    {(single ? [0] : [-1,0,1]).map(i => (
      <g key={i} transform={`translate(${171+i*56} ${124+Math.abs(i)*2})`}>
        <Move seconds={2.4} offset={i*.08+.1} values={toss ? '0 0;0 0;7 -4;-1 -57;-8 -76;-11 -57;0 0;0 0;0 0' : '0 0;0 -1;0 0'}>
          <Move type="rotate" seconds={2.4} offset={i*.08+.1} values={toss ? '0;0;0;-72;-178;-279;-360;-360;-360' : '0;0'}>
            <Piece food={food} angle={i*16} scale={single ? 1.55 : .94}/>
            <g transform="translate(-200 0)"><Finish scene={scene} y={0}/></g>
          </Move>
        </Move>
      </g>
    ))}
    {[-1,1].map(i => <Move key={i} seconds={1.4} offset={i+1} values={`0 0;${i*9} -19;${i*12} -26`}>
      <path d={`M${171+i*88} 115l${i*5} -6m7 12l1 -2`} stroke="#ffc15e" strokeWidth="4">
        <animate attributeName="opacity" values="0;1;0" dur="1.4s" begin={-(i+1)+'s'} repeatCount="indefinite"/>
      </path>
    </Move>)}
  </>;
}
