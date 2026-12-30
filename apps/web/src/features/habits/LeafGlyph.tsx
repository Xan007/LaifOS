import { blade, type Species } from './species';

export function LeafGlyph({ kind, color, minimal, size = 18 }: {
  kind: Species;
  color: string;
  minimal?: boolean;
  size?: number;
}) {
  return <svg width={size} height={size} viewBox="-17 -30 34 34" aria-hidden="true" className="shrink-0">
    <g transform="rotate(32 0 -13)">
      <path d={blade(kind, 0)} fill={color} transform={minimal ? 'scale(.76 .87)' : undefined}/>
    </g>
  </svg>;
}
