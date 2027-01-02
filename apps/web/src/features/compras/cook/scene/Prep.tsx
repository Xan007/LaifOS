import { usePaint } from './Paint';
import type { Scene } from './resolveScene';
import { colors, Piece } from './Ingredients';
import { Board, Grip, Move } from './MotionParts';

export function Prep({ scene }: { scene: Scene }) {
  const paint = usePaint();
  const { action, food, hand } = scene;
  const dough = action === 'roll' || action === 'knead';
  return <>
    <Board/>
    {dough ? <>
      <g transform="translate(197 133)">
        <Move type="scale" values="1 1;1.24 .68;1 1" seconds={2.2}>
          <Piece food={food} scale={2.2}/>
        </Move>
      </g>
      {action === 'roll' ? <Move seconds={2.2} values="0 -16;0 22;0 -16">
        <rect x="81" y="102" width="238" height="17" rx="8" fill="#b96740"/>
        <rect x="126" y="85" width="148" height="49" rx="16" fill={paint('honey')}/>
        <path d="M140 95H251" stroke="#ffce88" strokeWidth="6"/>
        <Grip x={297} y={110} hand={hand} angle={-25}/>
        <g transform="translate(400 0) scale(-1 1)"><Grip x={297} y={110} hand={hand} angle={-25}/></g>
      </Move> : <Move seconds={2.2} values="0 0;-14 32;0 0">
        <g transform="translate(208 73) scale(1.48)"><Grip hand={hand} angle={-17}/></g>
      </Move>}
    </> : action === 'grate' ? <>
      <path d="M132 127L173 45L230 45L264 127Z" fill={paint('steel')}/>
      <path d="M198 127L223 45L264 127Z" fill="#81959e"/>
      <rect x="165" y="34" width="70" height="20" rx="9" fill="#4ba597"/>
      {[0,1,2,3].map(n => <path key={n} d={`M${175-6*n} ${65+n*16}h6m9 0h6`} stroke="#627785"/>)}
      <Move seconds={1.45} values="0 0;23 53;23 53;0 0"><Piece x={242} y={61} food={food} scale={1.2}/><Grip x={268} y={55} hand={hand}/></Move>
      {Array.from({length:12},(_,i) => <path key={i} d={`M${135+i*9} ${142-9*(i%3)}l15 4`} stroke={colors[food]} strokeWidth="6"/>)}
    </> : <>
      <Piece x={163} y={109} scale={1.85} food={food} angle={-6}/>
      {action === 'peel' ? <>
        <path d="M180 114Q198 161 221 138T267 141" stroke={colors[food]} strokeWidth="9" fill="none"/>
        <Move seconds={2.2} values="0 0;26 29;40 28;18 -10;0 0">
          <path d="M143 87L177 67L220 61L226 77L185 83Z" fill="#b4d4d7"/>
          <path d="M145 82L155 99L175 91L165 74Z" fill="#e1eff1"/>
          <path d="M189 75L245 60" stroke="#518b7f" strokeWidth="13"/>
          <Grip hand={hand} x={228} y={64}/>
        </Move>
      </> : <>
        {[0,1,2].map(i => <Move key={i} seconds={1.6} offset={-i*.07} values="0 0;0 0;12 -4;16 2;0 0">
          <ellipse cx={222+i*23} cy={117+i*6} rx="10" ry={22-i*2} transform={`rotate(${i*18+12} ${222+i*23} ${117+i*6})`} fill={colors[food]}/>
        </Move>)}
        <Move seconds={1.6} values="0 -14;0 -18;0 27;0 27;0 5;0 -14">
          <path d="M124 90L224 59L235 98Q153 116 124 90Z" fill={paint('steel')}/>
          <path d="M147 93Q181 101 224 91" stroke="#fff8e4" strokeWidth="5" fill="none"/>
          <path d="M222 56L295 36Q309 44 299 56L228 77Z" fill="#527d76"/>
          <Grip hand={hand} x={267} y={53}/>
        </Move>
      </>}
    </>}
  </>;
}
