import { usePaint } from './Paint';
import type { Scene } from './resolveScene';
import { colors, Piece } from './Ingredients';
import { BakingTray, Board, Grip, Move } from './MotionParts';
import { FinishOverlay } from './FinishOverlay';
import { tintPalette } from './colorMix';

function Spoon({ scene }: { scene: Scene }) {
  const whisk = scene.action === 'whisk';
  return <Move seconds={whisk ? 1.12 : 2.4} values="-30 5;-19 -4;3 -7;28 -3;34 3;20 10;0 12;-20 10;-30 5">
    <Move type="rotate" seconds={whisk ? 1.12 : 2.4} values="-6 200 120;5 200 120;-6 200 120">
      {whisk ? <g transform="translate(220 90) rotate(38)" stroke="#59636c">
        <ellipse cy="23" rx="22" ry="34" fill="none"/>
        <ellipse cy="23" rx="10" ry="34" fill="none"/>
        <rect x="-8" y="-62" width="16" height="57" rx="8" fill="#e58a52" stroke="#372c32"/>
      </g> : <>
        <path d="M189 117L254 38Q263 28 270 40L209 127Z" fill="#c77842"/>
        <ellipse cx="197" cy="118" rx="17" ry="24" transform="rotate(42 197 118)" fill="#e7a669"/>
      </>}
      <Grip x={249} y={56} hand={scene.hand}/>
    </Move>
  </Move>;
}

function Pour({ scene }: { scene: Scene }) {
  const food = scene.food ?? 'milk';
  const foodColor = scene.tint ?? colors[food];
  const liquid = ['water', 'oil', 'milk', 'sauce', 'batter', 'chocolate'].includes(food);
  return <>
    {liquid ? <path d="M212 64Q191 65 191 122" fill="none" stroke={foodColor}>
      <animate attributeName="stroke-width" values="1;14;12;1;1" dur="2.8s" repeatCount="indefinite"/>
    </path> : [0, 1, 2].map((i) => <Move key={i} seconds={1.6} offset={i * .49} values="215 56;195 71;181 97;176 135">
      <Piece food={food} tint={scene.tint} scale={.46} angle={i * 30}/>
    </Move>)}
    <Move type="rotate" seconds={2.8} values="0 209 61;-8 209 61;-6 209 61;0 209 61;0 209 61">
      <path d="M207 59L232 23L289 52L259 101Q225 90 222 64Z" fill="#ffedce"/>
      <path d="M222 63L247 77" stroke="#dd734e" strokeWidth="7"/>
      <Grip x={272} y={72} hand={scene.hand}/>
    </Move>
  </>;
}

export function Sprinkle({ scene }: { scene: Scene }) {
  const grain = scene.tint ?? '#fff4c5';
  return <Move seconds={3.2} values="-34 0;33 -3;-34 0">
    {[0, 1, 2, 3, 4].map((i) => <Move key={i} seconds={1.4} offset={i * .29} values={`0 0;${i * 3 - 8} 20;${i * 7 - 16} 64`}>
      <circle cx="195" cy="63" r="3" strokeWidth="1.4" fill={i % 2 ? grain : '#8ab662'}/>
    </Move>)}
    <g transform="translate(203 48) rotate(13)">
      <rect x="-17" y="-28" width="35" height="43" fill="#fffbeb" rx="10"/>
      <rect x="-18" y="5" width="37" height="13" rx="5" fill="#de7651"/>
      <Grip hand={scene.hand} x={13} y={-1}/>
    </g>
  </Move>;
}

function Sifter({ scene }: { scene: Scene }) {
  const paint = usePaint();
  const food = scene.food ?? 'powder';
  const foodColor = scene.tint ?? colors[food];
  const p = tintPalette(colors[food], scene.tint);
  return <>
    <Move seconds={1.4} values="-10 0;10 0;-10 0">
      <g transform="translate(200 62)">
        <path d="M44 -4H86" stroke="#c77842" strokeWidth="10"/>
        <path d="M-46 -6H46L34 18Q0 28-34 18Z" fill={paint('steel')}/>
        <ellipse cx="0" cy="-6" rx="46" ry="12" fill="#e6eff2"/>
        <ellipse cx="0" cy="-5" rx="37" ry="8" fill={foodColor} stroke={p.dark} strokeWidth="1.5"/>
        <path d="M-24 10H24M-14 16H14M0 4V20" stroke="#627785" strokeWidth="1.4" opacity=".65"/>
        <Grip x={72} y={-4} hand={scene.hand} angle={-6}/>
      </g>
    </Move>
    {[-24, -14, -5, 5, 14, 24].map((dx, i) => (
      <Move key={dx} seconds={1.15} offset={i * 0.19} values={`${dx} 0;${dx + (i % 2 ? 3 : -3)} 24;${dx} 48`}>
        <circle cx={200} cy={84} r={2.6 + (i % 2) * 0.8} fill={foodColor} stroke={p.dark} strokeWidth="1">
          <animate attributeName="opacity" values="0;1;.85;0" dur="1.15s" begin={-(i * 0.19) + 's'} repeatCount="indefinite"/>
        </circle>
      </Move>
    ))}
  </>;
}

export function Bowl({ scene }: { scene: Scene }) {
  const paint = usePaint();
  const { action, tint, vessel, fromFinish, toFinish, seconds } = scene;
  const food = scene.food ?? (action === 'sift' ? 'powder' : 'batter');
  const foodColor = tint ?? colors[food];

  if (action === 'sift' && vessel === 'tray') {
    return <>
      <BakingTray/>
      <Piece food={food} tint={tint} x={200} y={132} scale={1.25}/>
      <Sifter scene={scene}/>
    </>;
  }
  if (action === 'sift' && scene.surface === 'board' && vessel !== 'bowl') {
    return <>
      <Board/>
      <Piece food={food} tint={tint} x={200} y={132} scale={1.25}/>
      <Sifter scene={scene}/>
    </>;
  }

  const wet = action === 'rinse' || action === 'drain';
  const pan = !wet && vessel === 'pan';
  const pot = !wet && vessel === 'pot';
  const stirring = action === 'mix' || action === 'whisk';
  const liquid = ['water', 'oil', 'milk', 'sauce', 'batter', 'chocolate'].includes(food);
  const dryPile = food === 'powder' || food === 'spices';
  return <>
    {pan && <path d="M279 138L358 92Q378 90 377 112L292 156Z" fill="#ba7343"/>}
    {pot && <path d="M104 115Q54 98 60 128L111 144M296 115Q346 98 340 128L289 144" fill={paint('clay')}/>}
    <path d="M89 117Q102 175 158 184H242Q298 175 311 117" fill={wet ? paint('steel') : pot ? paint('clay') : pan ? paint('cast') : paint('jade')}/>
    {pot && <path d="M89 117L97 169Q200 211 303 169L311 117Z" fill={paint('clay')}/>}
    <ellipse cx="200" cy="115" rx="111" ry="27" fill={paint('china')}/>
    <ellipse cx="200" cy="117" rx="95" ry="19" fill={liquid || dryPile ? foodColor : wet ? '#92d1e3' : '#f0c679'} strokeWidth="2.6"/>
    {!liquid && (dryPile
      ? <Piece food={food} tint={tint} x={200} y={113} scale={1.15}/>
      : [-1, 0, 1].map((i) => <Move seconds={2.4} offset={i + 1} key={i}
        values={stirring ? '0 0;9 -5;0 0;-9 4;0 0' : '0 0;0 0'}>
        <Piece food={food} tint={tint} fromFinish={fromFinish} toFinish={toFinish} seconds={seconds}
          x={200 + i * 50} y={109 + i * 4} angle={-i * 22} scale={.87}/>
      </Move>))}
    {stirring && (liquid || dryPile) && <Move seconds={2.4} values="-10 0;10 -2;-10 0">
      <path d="M136 113q30-11 72-6m11 19q36 1 48-7" fill="none" stroke="#da9850" strokeWidth="3" opacity=".68"/>
    </Move>}
    {stirring && <Spoon scene={scene}/>}
    {action === 'pour' && <Pour scene={scene}/>}
    {action === 'season' && <Sprinkle scene={scene}/>}
    {action === 'sift' && <Sifter scene={scene}/>}
    {action === 'rinse' && <>
      <path d="M110 67V55Q110 21 150 21H174Q207 21 207 51H184Q184 40 170 40H150Q131 40 131 57V67Z" fill="#9ab4c4"/>
      {[186, 195, 204].map((x) => <path key={x} d={`M${x} 55v55`} stroke="#84c8ec" strokeWidth="6" strokeDasharray="10 9">
        <animate attributeName="stroke-dashoffset" values="19;0" dur=".6s" repeatCount="indefinite"/>
      </path>)}
    </>}
    <FinishOverlay scene={scene} y={117}/>
    <path d="M94 123Q199 156 306 123Q278 179 236 181H164Q122 177 94 123Z"
      fill={wet ? paint('steel') : pot ? paint('clay') : pan ? paint('cast') : paint('jade')} stroke="none"/>
    <path d="M91 120Q201 161 309 120" fill="none"/>
    {wet ? <>
      {[148, 174, 200, 226, 252].map((x) => <circle key={x} cx={x} cy="155" r="4" fill="#3d5868" stroke="none"/>)}
      {action === 'drain' && [-1, 0, 1].map((i) => <Move key={i} seconds={1.45} offset={i + 1} values="0 0;0 12;0 37">
        <g><animate attributeName="opacity" values="0;1;0" dur="1.45s" begin={-(i + 1) + 's'} repeatCount="indefinite"/>
          <Piece food="water" x={200 + i * 40} y={165} scale={.32}/></g>
      </Move>)}
    </> : <path d="M127 145Q135 156 150 161M158 164l2 1" stroke={pot || pan ? '#ffca84' : '#bcf2cd'} strokeWidth="6" fill="none"/>}
  </>;
}
