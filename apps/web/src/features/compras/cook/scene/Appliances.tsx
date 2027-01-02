import { usePaint } from './Paint';
import type { Scene } from './resolveScene';
import { Piece, colors } from './Ingredients';
import { Move, Grip, Steam } from './MotionParts';
import { Finish } from './Stove';

export function Appliance({ scene }: { scene: Scene }) {
  const paint = usePaint();
  const { food, action } = scene;
  if (action === 'blend') return <Move values="0 0;1 0;0 -1;-1 0;0 0" seconds={.42}>
    <path d="M248 48Q301 31 273 82Q265 98 239 100" strokeWidth="12" fill="none" stroke="#88b9be"/>
    <path d="M126 39H256L238 143H158L140 53Z" fill={paint('steel')}/>
    <path d="M153 79Q182 93 242 73L233 133H164Z" fill={colors[food]} stroke="none"/>
    {[0,1,2].map(i => <Move key={i} seconds={1.4} offset={i*.48} values="171 77;208 111;226 95;198 71;171 77">
      <Piece food={food} scale={.45} angle={i*32}/>
    </Move>)}
    <path d="M163 60L173 115M181 89L201 96" stroke="#fff" strokeWidth="5" opacity=".68"/>
    <rect x="135" y="25" width="125" height="18" rx="8" fill="#f09b63"/>
    <path d="M160 134H236Q249 134 251 150L257 183H139L146 147Q149 134 160 134Z" fill="#e96e4c"/>
    <circle cx="199" cy="158" r="14" fill="#ffdf99"/>
    <path d="M199 158L205 150"/>
  </Move>;
  const cold = action === 'chill';
  const air = action === 'airFry';
  return <>
    <rect x="86" y="29" width="228" height="157" rx={air ? 37 : 20} fill={cold ? paint('steel') : air ? paint('jade') : paint('clay')}/>
    <rect x="103" y="75" width="194" height="96" rx="13" fill={cold ? '#d5f0f3' : paint('oven')}/>
    <path d="M117 55H223" stroke="#473b3a" strokeWidth="10"/>
    {[255,281].map(x => <circle cx={x} cy="54" r="9" key={x} fill="#ffeec4"/>)}
    {cold ? [134,200,266].map(x => <g transform={`translate(${x} 99)`} key={x}>
      <Move type="rotate" values="0;60" seconds={3.6}>
        <path d="M0-11V11M-9-6L9 6M9-6L-9 6" stroke="#5799be" strokeWidth="4"/>
      </Move>
    </g>) : <path d="M119 91H281" stroke="#ffc468" strokeWidth="8">
      <animate attributeName="opacity" values=".45;1;.45" dur="2.6s" repeatCount="indefinite"/>
    </path>}
    <path d="M119 144H281L272 157H128Z" fill="#bbbabc"/>
    {[-1,0,1].map(i => <g key={i} transform={`translate(${200+51*i} 136)`}>
      <Move type="scale" values={cold ? '1 1;1 1' : '1 .75;1 1.18;1 .75'} seconds={4}>
        <Piece food={food} scale={.78}/>
      </Move>
    </g>)}
    <Finish scene={scene} y={128}/>
    {air && <rect x="172" y="148" width="56" height="24" rx="11" fill="#50444a"/>}
  </>;
}

export function Plate({ scene }: { scene: Scene }) {
  const paint = usePaint();
  const { action, food, hand } = scene;
  const serving = action === 'serve';
  return <Move seconds={3.6} values={serving ? '-25 0;0 0;0 0;-25 0' : '0 0;0 0'}>
    {serving && <Grip x={298} y={144} hand={hand}/>}
    <ellipse cx="200" cy="151" rx="122" ry="32" fill="#d2ac85"/>
    <ellipse cx="200" cy="141" rx="126" ry="33" fill={paint('china')}/>
    <ellipse cx="200" cy="141" rx="99" ry="22" fill="#b8dec9" stroke="#54968b" strokeWidth="3"/>
    <Piece food={food} x={203} y={115} scale={1.8}/>
    <Finish scene={scene} y={116}/>
    {action === 'plate' && <Move seconds={3.2} values="18 -39;0 0;0 0;18 -39">
      <Grip x={253} y={87} hand={hand}/>
      <Piece food="greens" x={226} y={93} scale={.76}/>
    </Move>}
    {serving && !['fruit', 'greens', 'water', 'milk'].includes(food) && <Steam y={79}/>}
    {action === 'rest' && <>
      <path d="M92 135C100 5 300 5 308 135Q200 177 92 135Z" fill="#a2ccdf" fillOpacity=".52"/>
      <path d="M120 105Q130 77 155 65" stroke="#fff6dd" strokeWidth="8" fill="none"/>
      <ellipse cx="200" cy="37" rx="21" ry="12" fill="#e59b56"/>
      <g transform="translate(291 113)">
        <circle r="32" fill={paint('china')}/>
        <path d="M0 0L-10 -9"/>
        <Move type="rotate" values="0;360" seconds={9}><path d="M0 0V-22"/></Move>
      </g>
    </>}
  </Move>;
}
