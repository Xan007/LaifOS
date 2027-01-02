import type { CSSProperties } from 'react';
import { blade } from './species';
import type { useTreePaint } from './TreeFinish';
import type { PlacedLeaf } from './treeGeometry';

type Paint = ReturnType<typeof useTreePaint>;

interface Props {
  paint: Paint;
  leaf: PlacedLeaf;
  reduce: boolean;
}

const EMBER_FLECKS = [
  { cx: -3, cy: -12, r: 1.35, fx: '-7px', fy: '-22px', delay: '120ms', ember: true },
  { cx: 4, cy: -16, r: 1.15, fx: '8px', fy: '-26px', delay: '220ms', ember: true },
  { cx: -1, cy: -8, r: 1.05, fx: '-4px', fy: '-18px', delay: '320ms', ember: false },
  { cx: 2, cy: -19, r: 0.95, fx: '5px', fy: '-28px', delay: '410ms', ember: false },
] as const;

export function TreeBurnEffect({ paint, leaf, reduce }: Props) {
  const { kind, vitality, sprout } = paint;
  const shape = blade(kind, leaf.slot.variant);
  const full = leaf.type === 'full';
  const baseColor = full ? paint.full : paint.minimal;
  const resting = vitality === 'dormant';
  const size =
    (sprout ? 0.87 : resting ? 0.64 : vitality === 'autumn' ? 0.79 : kind === 'cypress' ? 0.74 : 0.84) *
    paint.density;

  if (reduce) {
    return (
      <g transform={`scale(${size})`} pointerEvents="none" aria-hidden="true">
        <g transform={full || leaf.matured ? undefined : 'scale(.72 .82)'}>
          <path d={shape} fill={baseColor} className="tree-burn-reduced" />
        </g>
      </g>
    );
  }

  return (
    <g transform={`scale(${size})`} pointerEvents="none" aria-hidden="true">
      <g transform={full || leaf.matured ? undefined : 'scale(.72 .82)'}>
        {/* Original leaf fading and curling gently as it detaches */}
        <path d={shape} fill={baseColor} className="tree-burn-leaf" />
        {/* Warm terracotta OKLCH ember overlay sweeping across the blade */}
        <path d={shape} fill="oklch(0.64 0.145 42)" className="tree-burn-ember" />
        {/* Soft matte ash silhouette drifting away */}
        <path d={shape} fill="oklch(0.58 0.022 68)" className="tree-burn-ash" />
      </g>

      {EMBER_FLECKS.map((fleck, idx) => (
        <circle
          key={idx}
          cx={fleck.cx}
          cy={fleck.cy}
          r={fleck.r}
          fill={fleck.ember ? 'oklch(0.70 0.155 48)' : 'oklch(0.66 0.024 68)'}
          className="tree-burn-fleck"
          style={
            {
              ['--fx' as string]: fleck.fx,
              ['--fy' as string]: fleck.fy,
              animationDelay: fleck.delay,
            } as CSSProperties
          }
        />
      ))}
    </g>
  );
}
