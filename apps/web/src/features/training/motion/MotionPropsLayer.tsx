import type { MotionTone } from '@laifos/core';
import type { PropSpec } from './types';

export { MotionGuidesLayer } from './MotionGuidesLayer';

const TONE_CSS: Readonly<Record<MotionTone, string>> = {
  ink: 'var(--ink)',
  inkSoft: 'color-mix(in oklab, var(--ink) 42%, var(--bg-canvas))',
  accent: 'var(--accent)',
  surface: 'var(--bg-elevated)',
  line: 'var(--line)',
};

const toneColor = (tone: MotionTone | undefined, fallback: string) => (tone ? TONE_CSS[tone] : fallback);
const strokeSoft = 'color-mix(in oklab, var(--ink) 28%, var(--bg-canvas))';
const strokeMuted = 'color-mix(in oklab, var(--ink) 22%, var(--bg-canvas))';

export function MotionPropsLayer({ props }: { props: readonly PropSpec[] }) {
  const floorY = props.find((p) => p.kind === 'floor')?.y ?? 136;

  return (
    <g aria-hidden="true">
      {props.map((prop, index) => {
        if (prop.kind === 'floor') {
          const y = prop.y ?? 136;
          return <line key={`floor-${index}`} x1={18} y1={y} x2={242} y2={y} stroke="var(--line)" strokeWidth={1.4} strokeLinecap="round" />;
        }

        if (prop.kind === 'mat') {
          const y = prop.y ?? floorY;
          const th = prop.thickness ?? 3.5;
          const fill = toneColor(prop.tone, 'color-mix(in oklab, var(--accent) 26%, var(--bg-elevated))');
          return (
            <rect
              key={`mat-${index}`}
              x={prop.x}
              y={y - th}
              width={prop.w}
              height={th}
              rx={th / 2}
              fill={fill}
              fillOpacity={0.34}
              stroke={toneColor(prop.tone, 'var(--accent)')}
              strokeWidth={1}
              strokeOpacity={0.7}
            />
          );
        }

        if (prop.kind === 'wall') {
          const w = 14;
          const x = prop.side === 'left' ? prop.x - w : prop.x;
          const top = Math.min(16, floorY - 24);
          return (
            <rect
              key={`wall-${index}`}
              x={x}
              y={top}
              width={w}
              height={Math.max(12, floorY - top)}
              rx={3}
              fill="var(--bg-elevated)"
              stroke={strokeMuted}
              strokeWidth={1.1}
            />
          );
        }

        if (prop.kind === 'bench') {
          const h = prop.h ?? Math.max(4, floorY - prop.y);
          const topH = Math.min(8, h);
          return (
            <g key={`bench-${index}`}>
              <rect x={prop.x} y={prop.y} width={prop.w} height={topH} rx={3} fill="var(--bg-elevated)" stroke={strokeSoft} strokeWidth={1.2} />
              <line x1={prop.x + 5} y1={prop.y + topH} x2={prop.x + 5} y2={floorY} stroke={strokeMuted} strokeWidth={1.8} strokeLinecap="round" />
              <line x1={prop.x + prop.w - 5} y1={prop.y + topH} x2={prop.x + prop.w - 5} y2={floorY} stroke={strokeMuted} strokeWidth={1.8} strokeLinecap="round" />
            </g>
          );
        }

        if (prop.kind === 'box') {
          const h = prop.h ?? Math.max(6, floorY - prop.y);
          const accent = toneColor(prop.tone, strokeSoft);
          return (
            <g key={`box-${index}`}>
              <rect x={prop.x} y={prop.y} width={prop.w} height={h} rx={3.5} fill="var(--bg-elevated)" stroke={accent} strokeWidth={1.25} />
              {h >= 16 && (
                <rect x={prop.x + prop.w * 0.34} y={prop.y + 6} width={prop.w * 0.32} height={3} rx={1.5} fill="var(--bg-canvas)" stroke={accent} strokeWidth={0.8} opacity={0.7} />
              )}
            </g>
          );
        }

        if (prop.kind === 'ledge') {
          const h = prop.h ?? Math.max(6, floorY - prop.y);
          const accent = toneColor(prop.tone, strokeSoft);
          return (
            <g key={`ledge-${index}`}>
              <rect x={prop.x} y={prop.y} width={prop.w} height={h} rx={2.5} fill="var(--bg-elevated)" stroke={accent} strokeWidth={1.2} />
              <line x1={prop.x + 2} y1={prop.y + 1.2} x2={prop.x + prop.w - 2} y2={prop.y + 1.2} stroke={accent} strokeWidth={1.4} strokeLinecap="round" opacity={0.6} />
            </g>
          );
        }

        if (prop.kind === 'chair') {
          const backSide = prop.backSide ?? 'left';
          const backX = backSide === 'left' ? prop.x + 2.5 : prop.x + prop.w - 2.5;
          const backH = prop.backH ?? 30;
          const accent = toneColor(prop.tone, strokeSoft);
          return (
            <g key={`chair-${index}`}>
              <line x1={backX} y1={prop.y} x2={backX} y2={prop.y - backH} stroke={accent} strokeWidth={2.4} strokeLinecap="round" />
              <rect x={prop.x} y={prop.y} width={prop.w} height={5} rx={2.2} fill="var(--bg-elevated)" stroke={accent} strokeWidth={1.2} />
              <line x1={prop.x + 4} y1={prop.y + 5} x2={prop.x + 4} y2={floorY} stroke={strokeMuted} strokeWidth={1.8} strokeLinecap="round" />
              <line x1={prop.x + prop.w - 4} y1={prop.y + 5} x2={prop.x + prop.w - 4} y2={floorY} stroke={strokeMuted} strokeWidth={1.8} strokeLinecap="round" />
            </g>
          );
        }

        if (prop.kind === 'step') {
          const h = Math.max(3, floorY - prop.y);
          return (
            <rect key={`step-${index}`} x={prop.x} y={prop.y} width={prop.w} height={h} rx={3} fill="var(--bg-elevated)" stroke={strokeSoft} strokeWidth={1.2} />
          );
        }

        if (prop.kind === 'bar') {
          return (
            <g key={`bar-${index}`}>
              {prop.uprights && (
                <>
                  <line x1={prop.x1 + 4} y1={prop.y} x2={prop.x1 + 4} y2={floorY} stroke="color-mix(in oklab, var(--ink) 18%, var(--bg-canvas))" strokeWidth={1.6} strokeLinecap="round" />
                  <line x1={prop.x2 - 4} y1={prop.y} x2={prop.x2 - 4} y2={floorY} stroke="color-mix(in oklab, var(--ink) 18%, var(--bg-canvas))" strokeWidth={1.6} strokeLinecap="round" />
                </>
              )}
              <line x1={prop.x1} y1={prop.y} x2={prop.x2} y2={prop.y} stroke="color-mix(in oklab, var(--ink) 44%, var(--bg-canvas))" strokeWidth={3} strokeLinecap="round" />
            </g>
          );
        }

        if (prop.kind === 'parallettes') {
          const bottomY = Math.min(floorY, prop.y + prop.h);
          return (
            <path
              key={`par-${index}`}
              d={`M ${prop.x + 6} ${bottomY} L ${prop.x + 6} ${prop.y + 4} Q ${prop.x + 6} ${prop.y} ${prop.x + 10} ${prop.y} L ${prop.x + prop.w - 10} ${prop.y} Q ${prop.x + prop.w - 6} ${prop.y} ${prop.x + prop.w - 6} ${prop.y + 4} L ${prop.x + prop.w - 6} ${bottomY}`}
              fill="none"
              stroke="color-mix(in oklab, var(--ink) 38%, var(--bg-canvas))"
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        }

        if (prop.kind === 'frame') {
          return (
            <line
              key={`frame-${index}`}
              x1={prop.x}
              y1={prop.yTop ?? 30}
              x2={prop.x}
              y2={floorY}
              stroke="color-mix(in oklab, var(--ink) 34%, var(--bg-canvas))"
              strokeWidth={2.4}
              strokeLinecap="round"
            />
          );
        }

        if (prop.kind === 'doorAnchor') {
          const dir = prop.side === 'left' ? 1 : -1;
          const accent = toneColor(prop.tone, 'var(--accent)');
          return (
            <g key={`door-${index}`}>
              <line x1={prop.x} y1={Math.min(18, prop.y - 24)} x2={prop.x} y2={floorY} stroke={strokeSoft} strokeWidth={2.6} strokeLinecap="round" />
              <rect x={prop.x - 3} y={prop.y - 4} width={6} height={8} rx={2} fill="var(--bg-elevated)" stroke={accent} strokeWidth={1.2} />
              <circle cx={prop.x + dir * 4.5} cy={prop.y} r={2.4} fill="none" stroke={accent} strokeWidth={1.4} />
            </g>
          );
        }

        if (prop.kind === 'swissBall') {
          const r = prop.radius ?? 18;
          const cy = (prop.y ?? floorY) - r;
          const accent = toneColor(prop.tone, 'var(--accent)');
          return (
            <g key={`swiss-${index}`}>
              <circle cx={prop.x} cy={cy} r={r} fill="var(--bg-elevated)" stroke={accent} strokeWidth={1.4} />
              <ellipse cx={prop.x} cy={cy} rx={r * 0.92} ry={r * 0.28} fill="none" stroke={accent} strokeWidth={0.9} opacity={0.45} />
            </g>
          );
        }

        if (prop.kind === 'foamRoller') {
          const r = prop.radius ?? 6.5;
          const cy = (prop.y ?? floorY) - r;
          const accent = toneColor(prop.tone, 'var(--accent)');
          return (
            <g key={`roller-${index}`}>
              <circle cx={prop.x} cy={cy} r={r} fill="var(--bg-elevated)" stroke={accent} strokeWidth={1.6} />
              <circle cx={prop.x} cy={cy} r={r * 0.42} fill="var(--bg-canvas)" stroke={accent} strokeWidth={0.9} opacity={0.75} />
            </g>
          );
        }

        return null;
      })}
    </g>
  );
}
