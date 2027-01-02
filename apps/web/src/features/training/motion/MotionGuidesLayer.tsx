import type { GuideSpec, Pt } from './types';

function arrowHeadPath(from: Pt, to: Pt, size = 4.2): string {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const a1 = angle + Math.PI * 0.78;
  const a2 = angle - Math.PI * 0.78;
  const x1 = to[0] + Math.cos(a1) * size;
  const y1 = to[1] + Math.sin(a1) * size;
  const x2 = to[0] + Math.cos(a2) * size;
  const y2 = to[1] + Math.sin(a2) * size;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${to[0].toFixed(1)} ${to[1].toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export function MotionGuidesLayer({ guides }: { guides?: readonly GuideSpec[] }) {
  if (!guides?.length) return null;
  return (
    <g aria-hidden="true" opacity={0.62}>
      {guides.map((guide, index) => {
        if (guide.kind === 'line') {
          return (
            <line
              key={`g-line-${index}`}
              x1={guide.from[0]}
              y1={guide.from[1]}
              x2={guide.to[0]}
              y2={guide.to[1]}
              stroke="var(--accent)"
              strokeWidth={1.25}
              strokeDasharray={guide.dashed ? '3 3' : undefined}
              strokeLinecap="round"
            />
          );
        }

        if (guide.kind === 'dot') {
          return (
            <circle
              key={`g-dot-${index}`}
              cx={guide.at[0]}
              cy={guide.at[1]}
              r={3.2}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={1.3}
            />
          );
        }

        if (guide.kind === 'diamondInset') {
          const { x, y } = guide;
          return (
            <g key={`g-dia-${index}`} opacity={0.95}>
              <rect
                x={x - 15}
                y={y - 15}
                width={30}
                height={30}
                rx={7}
                fill="var(--bg-elevated)"
                stroke="var(--line)"
                strokeWidth={1}
              />
              <path
                d={`M ${x} ${y - 9} L ${x - 7.5} ${y + 1.5} L ${x - 3.5} ${y + 7.5} L ${x} ${y + 4.5} L ${x + 3.5} ${y + 7.5} L ${x + 7.5} ${y + 1.5} Z`}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={1.45}
                strokeLinejoin="round"
              />
              <polygon
                points={`${x},${y - 4.2} ${x + 3.4},${y + 0.5} ${x},${y + 3.2} ${x - 3.4},${y + 0.5}`}
                fill="var(--accent)"
                opacity={0.35}
              />
            </g>
          );
        }

        return (
          <g key={`g-arrow-${index}`} stroke="var(--accent)" strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round" fill="none">
            <line x1={guide.from[0]} y1={guide.from[1]} x2={guide.to[0]} y2={guide.to[1]} strokeDasharray="2.5 2.5" />
            <path d={arrowHeadPath(guide.from, guide.to)} />
            {guide.double && <path d={arrowHeadPath(guide.to, guide.from)} />}
          </g>
        );
      })}
    </g>
  );
}
