import { useState } from 'react';
import artJson from '../../../../mobile/android/app/src/main/res/raw/widget_art.json?raw';
import { useAppearance } from '../../lib/appearance';
import { captions, widgetColors, type Scene } from './widgetSnapshot';

type Stroke = [string, string, number, string?];
const art = JSON.parse(artJson) as Record<string, Array<Stroke | string>>;
const cream = '#fff6df', ink = '#292833';

function Preview({ scene, wide, training, discrete }: {
  scene: Scene; wide: boolean; training: boolean; discrete: boolean;
}) {
  const { config, isDark } = useAppearance();
  const { primaryHex, accentHex } = widgetColors(config, isDark);
  const live = scene === 'workout_live', rest = scene === 'rest';
  const pose = training && !rest ? 'workout_live' : scene;
  const dark = isDark || pose === 'night';
  const palette: Record<string,string> = { ink, cream, accent: accentHex, leaf:'#96dba3', sun:'#ffda80', rose:'#f7aa93' };
  const paths = (key: string): React.ReactNode => art[key].map((entry,i) => {
    if (typeof entry === 'string') return <g key={i}>{paths(entry)}</g>;
    const [d,fill,width,line = 'ink'] = entry;
    return <path key={i} d={d} fill={palette[fill] ?? 'none'} stroke={width ? palette[line] : 'none'} strokeWidth={width}/>;
  });
  const title = training && !live ? rest ? 'Día suave' : discrete ? 'Entreno' : 'Empuje' : captions[scene];
  const count = scene === 'done' ? 3 : live ? 2 : 1;
  const chip = training ? live ? 'En curso' : rest ? 'Abrir' : '▶ Empezar' : count + '/3';
  const x = wide ? training ? 84 : 224 : 72;
  const cx = wide ? x : training ? 53 : 34, cy = wide ? 100 : 20;
  const half = training ? 45 : 26;
  return <svg role="img" aria-label={title + ', ' + chip} viewBox={wide ? '0 0 304 144' : '0 0 144 144'}
    style={{width:'100%', borderRadius:'20px', background:'linear-gradient(120deg,' +
      (pose === 'night' ? '#242749' : primaryHex) + ',' + accentHex + ')'}}
    textAnchor="middle" fontFamily="sans-serif" fontWeight="bold" strokeLinejoin="round" strokeLinecap="round">
    <g transform={training && wide ? 'translate(160)' : undefined}>
      <circle cx="70" cy="88" r="83" fill={pose === 'morning' ? '#ffdb8055' : '#ffffff26'}/>
      {paths('body')}{paths(pose)}
    </g>
    <rect x={wide ? x-76 : 6} y={wide ? 29 : 106} width={wide ? 152 : 132}
      height={wide ? 50 : 32} rx="25" fill={dark ? ink : cream}/>
    <text x={x} y={wide ? 61 : 128} fontSize={wide ? 19 : 15} fill={dark ? cream : ink}>{title}</text>
    <rect x={cx-half} y={cy-12} width={half*2} height="24" rx="12" fill={cream}/>
    <text x={cx} y={cy+4} fontSize="12" fill={ink}>{chip}</text>
    {wide && (training ? [...'ETPC'].map((label,i) => <g key={label} fill={rest && !dark ? cream : ink}>
      <rect x={192+i*22} y={124-[2,1,3,0][i]*6} width="12" height={3+[2,1,3,0][i]*6} rx="3"/>
      <text x={198+i*22} y="139" fontSize="10">{label}</text>
    </g>) : [0,1,2].map(i => <circle key={i} cx={213+i*11} cy="125" r="3.5" fill={i<count ? cream : ink}/>))}
  </svg>;
}

export function WidgetGallery({discrete}: {discrete: boolean}) {
  const [scene, select] = useState<Scene>('morning');
  return <>
    <div className="flex flex-wrap gap-1">
      {(Object.keys(captions) as Scene[]).map(key => <button key={key} type="button" aria-pressed={key === scene}
        className="min-h-11 cursor-pointer rounded-full px-3 text-sm aria-pressed:bg-[var(--bg-inset)]"
        onClick={() => select(key)}>{captions[key]}</button>)}
    </div>
    <div className="grid max-w-[480px] items-center gap-3" style={{gridTemplateColumns:'144fr 304fr'}}>
      {[false,true].map(training => <div key={String(training)} className="contents">
        <Preview {...{scene, training, discrete}} wide={false}/>
        <Preview {...{scene, training, discrete}} wide/>
      </div>)}
    </div>
  </>;
}
