import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import type { MotionShape } from '@laifos/core';
import {
  curvedPath,
  isEquipmentProp,
  renderEquipmentProp,
  resolveEndpoint,
  resolvePaint,
  resolveTone,
  TONE_CSS,
  updateEquipmentGroup,
  type EquipmentProp,
} from './MotionEquipmentLayer';
import type { PropSpec, SolvedPose } from './types';

export type DynamicPropsHandle = { draw: (pose: SolvedPose, phase?: number) => void };

function customTransform(prop: Extract<PropSpec, { kind: 'custom' }>, pose: SolvedPose): string | undefined {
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
  if (shape.type === 'line') return <line key={key} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} {...common} />;
  if (shape.type === 'rect') {
    return <rect key={key} x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.rx ?? 2} fill={resolvePaint(shape.fill, TONE_CSS.surface)} {...common} />;
  }
  if (shape.type === 'circle') return <circle key={key} cx={shape.cx} cy={shape.cy} r={shape.r} fill={resolvePaint(shape.fill, 'none')} {...common} />;
  if (shape.type === 'ellipse') return <ellipse key={key} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} fill={resolvePaint(shape.fill, 'none')} {...common} />;
  if (shape.type === 'polyline') {
    const pts = shape.points.map(([x, y]) => `${x},${y}`).join(' ');
    return shape.closed
      ? <polygon key={key} points={pts} fill={resolvePaint(shape.fill, 'none')} {...common} />
      : <polyline key={key} points={pts} fill="none" {...common} />;
  }
  return <path key={key} d={shape.d} fill={resolvePaint(shape.fill, 'none')} {...common} />;
}

type DynamicProp = Extract<PropSpec, { kind: 'band' | 'tether' | 'custom' }> | EquipmentProp;

function defaultLayer(prop: DynamicProp): 'back' | 'front' {
  if (prop.kind === 'band' || prop.kind === 'tether' || prop.kind === 'custom' || prop.kind === 'pullupAssistBand') {
    return prop.layer ?? 'back';
  }
  return prop.layer ?? 'front';
}

export function MotionDynamicLayer({
  props,
  pose,
  phase = 0,
  layer,
  ref,
}: {
  props: readonly PropSpec[];
  pose: SolvedPose;
  phase?: number;
  layer: 'back' | 'front';
  ref: Ref<DynamicPropsHandle>;
}) {
  const floorY = props.find((p) => p.kind === 'floor')?.y ?? 136;
  const entries = useMemo(
    () =>
      props.filter(
        (prop): prop is DynamicProp =>
          (prop.kind === 'band' || prop.kind === 'tether' || prop.kind === 'custom' || isEquipmentProp(prop)) &&
          defaultLayer(prop) === layer,
      ),
    [props, layer],
  );
  const pathRefs = useRef<Array<SVGPathElement | null>>([]);
  const groupRefs = useRef<Array<SVGGElement | null>>([]);
  pathRefs.current.length = entries.length;
  groupRefs.current.length = entries.length;

  const syncDom = (next: SolvedPose, nextPhase: number) => {
    entries.forEach((prop, index) => {
      if (prop.kind === 'band') {
        pathRefs.current[index]?.setAttribute('d', curvedPath(prop.anchor, next[prop.target ?? 'handN'], prop.sag ?? 0));
      } else if (prop.kind === 'tether') {
        pathRefs.current[index]?.setAttribute('d', curvedPath(resolveEndpoint(prop.from, next), resolveEndpoint(prop.to, next), prop.sag ?? 0));
      } else if (prop.kind === 'custom') {
        const tr = customTransform(prop, next);
        if (tr) groupRefs.current[index]?.setAttribute('transform', tr);
      } else {
        updateEquipmentGroup(groupRefs.current[index] ?? null, prop, next, nextPhase, floorY);
      }
    });
  };

  useImperativeHandle(ref, () => ({ draw: (next, nextPhase = 0) => syncDom(next, nextPhase) }), [entries, floorY]);
  useEffect(() => { syncDom(pose, phase); }, [entries, pose, phase, floorY]);

  if (!entries.length) return null;

  return (
    <g aria-hidden="true">
      {entries.map((prop, index) => {
        if (prop.kind === 'band') {
          const d = curvedPath(prop.anchor, pose[prop.target ?? 'handN'], prop.sag ?? 0);
          return (
            <path
              key={`dyn-band-${layer}-${index}`}
              ref={(node) => { pathRefs.current[index] = node; }}
              d={d}
              fill="none"
              stroke={resolveTone(prop.tone, TONE_CSS.accent)}
              strokeWidth={2}
              strokeLinecap="round"
              opacity={0.85}
            />
          );
        }
        if (prop.kind === 'tether') {
          const d = curvedPath(resolveEndpoint(prop.from, pose), resolveEndpoint(prop.to, pose), prop.sag ?? 0);
          return (
            <path
              key={`dyn-tether-${layer}-${index}`}
              ref={(node) => { pathRefs.current[index] = node; }}
              d={d}
              fill="none"
              stroke={resolveTone(prop.tone, TONE_CSS.accent)}
              strokeWidth={prop.strokeWidth ?? 2}
              strokeDasharray={prop.dashed ? '3 3' : undefined}
              strokeLinecap="round"
              opacity={prop.opacity ?? 0.9}
            />
          );
        }
        if (prop.kind === 'custom') {
          return (
            <g key={`dyn-custom-${layer}-${index}`} ref={(node) => { groupRefs.current[index] = node; }} transform={customTransform(prop, pose)}>
              {prop.shapes.map((shape, shapeIdx) => renderShape(shape, `s-${index}-${shapeIdx}`))}
            </g>
          );
        }
        return renderEquipmentProp(prop, `dyn-eq-${prop.kind}-${layer}-${index}`, pose, phase, floorY, (node) => {
          groupRefs.current[index] = node;
        });
      })}
    </g>
  );
}
