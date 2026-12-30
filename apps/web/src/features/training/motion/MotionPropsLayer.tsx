import type { GuideSpec, PropSpec, Pt } from './types';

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

export function MotionPropsLayer({ props }: { props: readonly PropSpec[] }) {
  return (
    <g aria-hidden="true">
      {props.map((prop, index) => {
        if (prop.kind === 'floor') {
          const y = prop.y ?? 136;
          return (
            <line
              key={`floor-${index}`}
              x1={18}
              y1={y}
              x2={242}
              y2={y}
              stroke="var(--line)"
              strokeWidth={1.4}
              strokeLinecap="round"
            />
          );
        }

        if (prop.kind === 'wall') {
          const w = 14;
          const x = prop.side === 'left' ? prop.x - w : prop.x;
          return (
            <g key={`wall-${index}`}>
              <rect
                x={x}
                y={16}
                width={w}
                height={120}
                rx={3}
                fill="var(--bg-elevated)"
                stroke="color-mix(in oklab, var(--ink) 22%, var(--bg-canvas))"
                strokeWidth={1.1}
              />
            </g>
          );
        }

        if (prop.kind === 'bench') {
          const h = prop.h ?? 136 - prop.y;
          return (
            <g key={`bench-${index}`}>
              <rect
                x={prop.x}
                y={prop.y}
                width={prop.w}
                height={Math.min(8, h)}
                rx={3}
                fill="var(--bg-elevated)"
                stroke="color-mix(in oklab, var(--ink) 28%, var(--bg-canvas))"
                strokeWidth={1.2}
              />
              <line
                x1={prop.x + 5}
                y1={prop.y + Math.min(8, h)}
                x2={prop.x + 5}
                y2={136}
                stroke="color-mix(in oklab, var(--ink) 24%, var(--bg-canvas))"
                strokeWidth={1.8}
                strokeLinecap="round"
              />
              <line
                x1={prop.x + prop.w - 5}
                y1={prop.y + Math.min(8, h)}
                x2={prop.x + prop.w - 5}
                y2={136}
                stroke="color-mix(in oklab, var(--ink) 24%, var(--bg-canvas))"
                strokeWidth={1.8}
                strokeLinecap="round"
              />
            </g>
          );
        }

        if (prop.kind === 'step') {
          const h = 136 - prop.y;
          return (
            <rect
              key={`step-${index}`}
              x={prop.x}
              y={prop.y}
              width={prop.w}
              height={h}
              rx={3}
              fill="var(--bg-elevated)"
              stroke="color-mix(in oklab, var(--ink) 28%, var(--bg-canvas))"
              strokeWidth={1.2}
            />
          );
        }

        if (prop.kind === 'bar') {
          return (
            <g key={`bar-${index}`}>
              {prop.uprights && (
                <>
                  <line
                    x1={prop.x1 + 4}
                    y1={prop.y}
                    x2={prop.x1 + 4}
                    y2={136}
                    stroke="color-mix(in oklab, var(--ink) 18%, var(--bg-canvas))"
                    strokeWidth={1.6}
                    strokeLinecap="round"
                  />
                  <line
                    x1={prop.x2 - 4}
                    y1={prop.y}
                    x2={prop.x2 - 4}
                    y2={136}
                    stroke="color-mix(in oklab, var(--ink) 18%, var(--bg-canvas))"
                    strokeWidth={1.6}
                    strokeLinecap="round"
                  />
                </>
              )}
              <line
                x1={prop.x1}
                y1={prop.y}
                x2={prop.x2}
                y2={prop.y}
                stroke="color-mix(in oklab, var(--ink) 44%, var(--bg-canvas))"
                strokeWidth={3}
                strokeLinecap="round"
              />
            </g>
          );
        }

        if (prop.kind === 'parallettes') {
          return (
            <g key={`par-${index}`}>
              <path
                d={`M ${prop.x + 6} 136 L ${prop.x + 6} ${prop.y + 4} Q ${prop.x + 6} ${prop.y} ${prop.x + 10} ${prop.y} L ${prop.x + prop.w - 10} ${prop.y} Q ${prop.x + prop.w - 6} ${prop.y} ${prop.x + prop.w - 6} ${prop.y + 4} L ${prop.x + prop.w - 6} 136`}
                fill="none"
                stroke="color-mix(in oklab, var(--ink) 38%, var(--bg-canvas))"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          );
        }

        if (prop.kind === 'frame') {
          return (
            <line
              key={`frame-${index}`}
              x1={prop.x}
              y1={prop.yTop ?? 30}
              x2={prop.x}
              y2={136}
              stroke="color-mix(in oklab, var(--ink) 34%, var(--bg-canvas))"
              strokeWidth={2.4}
              strokeLinecap="round"
            />
          );
        }

        return null;
      })}
    </g>
  );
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
              {/* Two angled hands meeting to form a crisp diamond */}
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
