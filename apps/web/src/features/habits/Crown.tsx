import { useMemo } from 'react';
import type { useTreePaint } from './TreeFinish';
import { crownDensity, crownMasses, crownOpacity, crownScale, willowVeils } from './treeLeaves';
import type { TreeSkeleton } from './treeGeometry';

type Props = { paint: ReturnType<typeof useTreePaint>; skeleton: TreeSkeleton; count: number; miniature?: boolean };

export function Crown({ paint, skeleton, count, miniature }: Props) {
  const { kind, id, vitality } = paint;
  const { seed } = skeleton;
  const masses = useMemo(() => crownMasses(kind,seed),[kind,seed]);
  const limbs = useMemo(() => skeleton.branches.map(branch => branch.path).join(' '), [skeleton]);
  const veils = useMemo(() => kind === 'willow' ? willowVeils(seed) : [],[kind,seed]);
  const winter = vitality === 'dormant';
  const [shade,body,sun,glint] = paint.canopy;
  const scale = crownScale(count);
  const density = miniature ? 1 : crownDensity(count);
  const coverage = miniature ? 1 : crownOpacity(count) * (winter ? .2 : 1);
  const transform = 'translate(180 184) scale('+scale+') translate(-180 -184)';
  const url = (suffix: string) => 'url(#'+id+suffix+')';

  function cluster({x,y,d,marks,index}: typeof masses[number]) {
    return <g key={index} transform={'translate('+x+' '+y+') scale('+density+')'}>
      <path d={d} fill={url('cloud'+(index%3))}/>
      {!miniature && !winter && marks.map((path,j) => <path key={j} d={path}
        fill={[shade,glint,glint][j]} opacity={[.14,.17,.23][j]}/>)}
    </g>;
  }

  return <g pointerEvents="none" aria-hidden="true">
    <defs>
      <linearGradient id={id+'limb'} gradientUnits="userSpaceOnUse" x1="0" x2="0"
        y1={184-110*scale} y2={kind==='cypress' ? 224 : 187}>
        <stop stopColor={paint.wood} stopOpacity={winter ? .46 : 0}/>
        <stop offset=".58" stopColor={paint.wood} stopOpacity={winter ? .69 : kind === 'cypress' ? 0 : .04}/>
        <stop offset=".89" stopColor={paint.wood} stopOpacity={kind === 'cypress' && !winter ? .34 : .93}/>
        <stop offset="1" stopColor={paint.wood}/>
      </linearGradient>
      {[0,1,2].map(i => <linearGradient key={i} id={id+'cloud'+i} x1=".32" x2=".62" y1="0" y2="1">
        <stop stopColor={i===2 ? glint : sun}/>
        <stop offset=".38" stopColor={i===2 ? sun : body}/>
        <stop offset="1" stopColor={i===2 ? body : shade}/>
      </linearGradient>)}
      <linearGradient id={id+'veil'} x2="0" y2="1">
        <stop stopColor={shade}/><stop offset=".6" stopColor={body}/><stop offset="1" stopColor={sun}/>
      </linearGradient>
    </defs>
    {!winter && <path d={limbs} fill={paint.wood} opacity={miniature ? .74 : .73 - coverage * .54}/>}
    {coverage > 0 && <g className="leaf-cloud" transform={transform} opacity={coverage}>
      {masses.map(cluster)}
      {!winter && veils.map(({x,y,stems,leaves},i) =>
        <g key={x} transform={'translate('+x+' '+y+')'}>
          <g className="willow-veil" style={{animationDelay:-i*1.23+'s'}}>
            <path d={stems} stroke={shade} strokeWidth=".75" opacity=".65" fill="none"/>
            <path d={leaves[0]} fill={url('veil')}/>
            <path d={leaves[1]} fill={i%3 ? sun : glint} opacity=".73"/>
          </g>
        </g>)}
    </g>}
    {winter && skeleton.branches.slice(1).map(b =>
      <g key={b.id} transform={'translate('+b.tipX+' '+b.tipY+') rotate('+b.flexDir*32+')'}>
        <path d="M0 1Q-6 -3 0 -10Q6 -3 0 1" fill={body}/>
      </g>)}
  </g>;
}
