import type { useTreePaint } from './TreeFinish';
import type { PlacedLeaf, TreeBranchNode } from './treeGeometry';
import { blade, veinPath } from './species';

type Paint = ReturnType<typeof useTreePaint>;

export function BotanicalArt({ paint, trunk }: { paint: Paint; trunk: TreeBranchNode }) {
  const { id, wood } = paint;
  return <g pointerEvents="none" aria-hidden="true">
    <defs>
      <linearGradient id={id}>
        <stop stopColor="color-mix(in oklch, oklch(85% .12 70) 30%, currentColor)" style={{color: wood}}/>
        <stop offset=".48" stopColor={wood}/>
        <stop offset="1" stopColor="color-mix(in oklch, oklch(27% .06 42) 36%, currentColor)" style={{color: wood}}/>
      </linearGradient>
      <radialGradient id={id+'-soil'} cy="0" r=".5" gradientTransform="scale(1 1.85)">
        <stop stopColor={wood} stopOpacity=".19"/>
        <stop offset="1" stopColor={wood} stopOpacity="0"/>
      </radialGradient>
    </defs>
    <path d="M0 261 Q151 223 360 259 V314 H0Z" fill={'url(#'+id+'-soil)'}/>
    {paint.vitality === 'autumn' && trunk.children.slice(0,3).map((node,i) =>
      <g key={node.id} transform={'translate('+node.tipX+' '+node.tipY+')'}>
        <path className="tree-drift" style={{animationDelay: -i*2.7+'s'}} d={blade(paint.kind,i)} fill={paint.full}/>
      </g>)}
    {paint.vitality === 'dormant' && (
      <g opacity=".65">
        {[[132, 249, -68, .48], [156, 253, 52, .44], [202, 251, 74, .5], [228, 248, -46, .42], [178, 255, 18, .4]].map(([x, y, rot, sc], i) => (
          <path key={i} d={blade(paint.kind, i % 3)} fill={paint.full}
            transform={`translate(${x} ${y}) rotate(${rot}) scale(${sc})`} />
        ))}
      </g>
    )}
    {paint.vitality !== 'dormant' && <g><path className="tree-petal" opacity="0" d={blade(paint.kind, 0)} fill={paint.full}/></g>}
  </g>;
}

export function Bud({ paint, trunk }: { paint: Paint; trunk: TreeBranchNode }) {
  return <g transform={'translate('+trunk.tipX+' '+trunk.tipY+')'} pointerEvents="none">
    <path d="M0 1 Q-12 -9 -3 -22 Q8 -10 0 1" fill={paint.full}/>
    <path d="M0 1 Q1 -10 10 -12 Q9 -2 0 1" fill={paint.full}/>
  </g>;
}

export function LeafArt({ paint, leaf }: { paint: Paint; leaf: PlacedLeaf }) {
  const { kind, vitality, sprout } = paint;
  const { variant, x } = leaf.slot;
  const resting = vitality === 'dormant';
  const full = leaf.type === 'full';
  const base = full ? paint.full : paint.minimal;
  const shadow = 'color-mix(in oklab, '+base+' 82%, oklch(20% .02 155))';
  const shape = blade(kind, variant);
  const size = sprout ? .87 : (resting ? .64 : vitality === 'autumn' ? .79 : kind === 'cypress' ? .74 : .84) * paint.density;
  const leafOpacity = resting ? .72 : 1;
  return <g transform={'scale('+size+')'} opacity={leafOpacity}>
    <g className="tree-fan" style={{ animationDelay: -x % 7+'s' }}>
      <g transform={full || leaf.matured ? undefined : 'scale(.72 .82)'}>
        <path d={shape} fill={base} className="tree-leaf-shape"/>
        <path d={veinPath(kind)} fill={shadow} opacity=".75"/>
      </g>
    </g>
  </g>;
}
