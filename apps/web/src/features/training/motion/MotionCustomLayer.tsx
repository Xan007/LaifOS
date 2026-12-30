import { useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import type { MotionPaintTone, MotionShape, MotionTone } from '@laifos/core';
import type { MotionEndpoint, PropSpec, Pt, SolvedPose } from './types';

export type DynamicPropsHandle = { draw: (pose: SolvedPose) => void };

const TONE_CSS: Readonly<Record<MotionPaintTone, string>> = {
  ink: 'var(--ink)',
  inkSoft: 'color-mix(in oklab, var(--ink) 45%, var(--bg-canvas))',
  accent: 'var(--accent)',
  surface: 'var(--bg-elevated)',
  line: 'var(--line)',
  none: 'none',
};

function resolveTone(tone: MotionTone | undefined, fallback: string): string {
  return tone ? TONE_CSS[tone] : fallback;
}

function resolvePaint(tone: MotionPaintTone | undefined, fallback: string): string {
  return tone ? TONE_CSS[tone] : fallback;
}

function resolveEndpoint(endpoint: MotionEndpoint, pose: SolvedPose): Pt {
  return typeof endpoint === 'string' ? pose[endpoint] : endpoint;
}

function setLine(el: SVGLineElement | null, a: Pt, b: Pt) {
  if (!el) return;
  el.setAttribute('x1', a[0].toFixed(2));
  el.setAttribute('y1', a[1].toFixed(2));
  el.setAttribute('x2', b[0].toFixed(2));
  el.setAttribute('y2', b[1].toFixed(2));
}

function customTransform(
  prop: Extract<PropSpec, { kind: 'custom' }>,
  pose: SolvedPose,
): string | undefined {
  if (!prop.attachTo || prop.attachTo === 'stage') return undefined;
  const origin = pose[prop.attachTo];
  if (prop.rotateWith) {
    const target = pose[prop.rotateWith];
    const deg = (Math.atan2(target[1] - origin[1], target[0] - origin[0]) * 180) / Math.PI;
    return `translate(${origin[0].toFixed(2)} ${origin[1].toFixed(2)}) rotate(${deg.toFixed(2)})`;
  }
  return `translate(${origin[0].toFixed(2)} ${origin[1].toFixed(2)})`;
}

function renderShape(shape: MotionShape, key: string) {
  if (shape.type === 'label') {
    return (
      <text
        key={key}
        x={shape.x}
        y={shape.y}
        fill={resolveTone(shape.tone, TONE_CSS.inkSoft)}
        opacity={shape.opacity ?? 0.9}
        fontSize={8}
        fontWeight={600}
        textAnchor="middle"
      >
        {shape.text}
      </text>
    );
  }

  const common = {
    stroke: resolvePaint(shape.stroke, TONE_CSS.inkSoft),
    strokeWidth: shape.strokeWidth ?? 1.6,
    strokeDasharray: shape.dashed ? '3 3' : undefined,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    opacity: shape.opacity ?? 1,
  };

  if (shape.type === 'line') {
    return <line key={key} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} {...common} />;
  }

  if (shape.type === 'rect') {
    return (
      <rect
        key={key}
        x={shape.x}
        y={shape.y}
        width={shape.w}
        height={shape.h}
        rx={shape.rx ?? 2}
        fill={resolvePaint(shape.fill, TONE_CSS.surface)}
        {...common}
      />
    );
  }

  if (shape.type === 'circle') {
    return (
      <circle
        key={key}
        cx={shape.cx}
        cy={shape.cy}
        r={shape.r}
        fill={resolvePaint(shape.fill, 'none')}
        {...common}
      />
    );
  }

  if (shape.type === 'ellipse') {
    return (
      <ellipse
        key={key}
        cx={shape.cx}
        cy={shape.cy}
        rx={shape.rx}
        ry={shape.ry}
        fill={resolvePaint(shape.fill, 'none')}
        {...common}
      />
    );
  }

  if (shape.type === 'polyline') {
    const pts = shape.points.map(([x, y]) => `${x},${y}`).join(' ');
    if (shape.closed) {
      return (
        <polygon
          key={key}
          points={pts}
          fill={resolvePaint(shape.fill, 'none')}
          {...common}
        />
      );
    }
    return <polyline key={key} points={pts} fill="none" {...common} />;
  }

  return (
    <path
      key={key}
      d={shape.d}
      fill={resolvePaint(shape.fill, 'none')}
      {...common}
    />
  );
}

type DynamicProp = Extract<PropSpec, { kind: 'band' | 'tether' | 'custom' }>;

export function MotionDynamicLayer({
  props,
  pose,
  layer,
  ref,
}: {
  props: readonly PropSpec[];
  pose: SolvedPose;
  layer: 'back' | 'front';
  ref: Ref<DynamicPropsHandle>;
}) {
  const entries = useMemo(
    () =>
      props.filter(
        (prop): prop is DynamicProp =>
          (prop.kind === 'band' || prop.kind === 'tether' || prop.kind === 'custom') &&
          (prop.layer ?? 'back') === layer,
      ),
    [props, layer],
  );
  const lineRefs = useRef<Array<SVGLineElement | null>>([]);
  const groupRefs = useRef<Array<SVGGElement | null>>([]);
  lineRefs.current.length = entries.length;
  groupRefs.current.length = entries.length;

  useImperativeHandle(
    ref,
    () => ({
      draw(next) {
        entries.forEach((prop, index) => {
          if (prop.kind === 'band') {
            setLine(lineRefs.current[index] ?? null, prop.anchor, next[prop.target ?? 'handN']);
          } else if (prop.kind === 'tether') {
            setLine(
              lineRefs.current[index] ?? null,
              resolveEndpoint(prop.from, next),
              resolveEndpoint(prop.to, next),
            );
          } else {
            const tr = customTransform(prop, next);
            if (tr) groupRefs.current[index]?.setAttribute('transform', tr);
          }
        });
      },
    }),
    [entries],
  );

  if (!entries.length) return null;

  return (
    <g aria-hidden="true">
      {entries.map((prop, index) => {
        if (prop.kind === 'band') {
          const end = pose[prop.target ?? 'handN'];
          return (
            <line
              key={`dyn-band-${layer}-${index}`}
              ref={(node) => {
                lineRefs.current[index] = node;
              }}
              x1={prop.anchor[0]}
              y1={prop.anchor[1]}
              x2={end[0]}
              y2={end[1]}
              stroke={resolveTone(prop.tone, TONE_CSS.accent)}
              strokeWidth={2}
              strokeLinecap="round"
              opacity={0.85}
            />
          );
        }

        if (prop.kind === 'tether') {
          const from = resolveEndpoint(prop.from, pose);
          const to = resolveEndpoint(prop.to, pose);
          return (
            <line
              key={`dyn-tether-${layer}-${index}`}
              ref={(node) => {
                lineRefs.current[index] = node;
              }}
              x1={from[0]}
              y1={from[1]}
              x2={to[0]}
              y2={to[1]}
              stroke={resolveTone(prop.tone, TONE_CSS.accent)}
              strokeWidth={prop.strokeWidth ?? 2}
              strokeDasharray={prop.dashed ? '3 3' : undefined}
              strokeLinecap="round"
              opacity={prop.opacity ?? 0.9}
            />
          );
        }

        const transform = customTransform(prop, pose);
        return (
          <g
            key={`dyn-custom-${layer}-${index}`}
            ref={(node) => {
              groupRefs.current[index] = node;
            }}
            transform={transform}
          >
            {prop.shapes.map((shape, shapeIdx) => renderShape(shape, `s-${index}-${shapeIdx}`))}
          </g>
        );
      })}
    </g>
  );
}
