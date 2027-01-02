import {
  computeEquipmentGeometry,
  resolveTone,
  TONE_CSS,
  type EquipmentProp,
} from './equipmentGeometry';
import type { SolvedPose } from './types';

export {
  curvedPath,
  isEquipmentProp,
  resolveEndpoint,
  resolvePaint,
  resolveTone,
  TONE_CSS,
  updateEquipmentGroup,
  type EquipmentProp,
} from './equipmentGeometry';

export function renderEquipmentProp(
  prop: EquipmentProp,
  key: string,
  pose: SolvedPose,
  phase: number,
  floorY: number,
  refCb: (node: SVGGElement | null) => void,
) {
  const accent = resolveTone(prop.tone, TONE_CSS.accent);
  const metal = TONE_CSS.inkSoft;
  const fill = TONE_CSS.surface;
  const g = computeEquipmentGeometry(prop, pose, phase, floorY);

  if (prop.kind === 'rings') {
    return (
      <g key={key} ref={refCb}>
        <path data-p="sF" d={g.paths.sF} fill="none" stroke={metal} strokeWidth={1.3} opacity={0.55} />
        <path data-p="sN" d={g.paths.sN} fill="none" stroke={metal} strokeWidth={1.5} opacity={0.85} />
        <g data-p="rF" transform={g.transforms.rF} opacity={0.6}><circle r={4.2} fill="none" stroke={accent} strokeWidth={1.8} /></g>
        <g data-p="rN" transform={g.transforms.rN}><circle r={4.2} fill="none" stroke={accent} strokeWidth={2} /></g>
      </g>
    );
  }
  if (prop.kind === 'jumpRope') {
    return (
      <g key={key} ref={refCb}>
        <path data-p="arc" d={g.paths.arc} fill="none" stroke={accent} strokeWidth={1.6} strokeLinecap="round" opacity={0.9} />
        <g data-p="hL" transform={g.transforms.hL}><rect x={-1.6} y={-3.5} width={3.2} height={7} rx={1.4} fill={fill} stroke={metal} strokeWidth={1} /></g>
        <g data-p="hR" transform={g.transforms.hR}><rect x={-1.6} y={-3.5} width={3.2} height={7} rx={1.4} fill={fill} stroke={metal} strokeWidth={1} /></g>
      </g>
    );
  }
  if (prop.kind === 'backpack') {
    const w = prop.w ?? 12;
    const h = prop.h ?? 16;
    return (
      <g key={key} ref={refCb} transform={g.rootTransform}>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={4} fill={fill} stroke={accent} strokeWidth={1.4} />
        <path d={`M ${(-w * 0.35).toFixed(1)} ${(-h * 0.1).toFixed(1)} H ${(w * 0.35).toFixed(1)}`} stroke={accent} strokeWidth={1.1} strokeLinecap="round" opacity={0.7} />
      </g>
    );
  }
  if (prop.kind === 'weightedStick') {
    const load = prop.load ?? 'backpack';
    return (
      <g key={key} ref={refCb}>
        <path data-p="bar" d={g.paths.bar} fill="none" stroke={metal} strokeWidth={2.5} strokeLinecap="round" />
        <g data-p="load" transform={g.transforms.load}>
          {load !== 'none' && <line x1={0} y1={0} x2={0} y2={7} stroke={accent} strokeWidth={1.4} strokeLinecap="round" />}
          {(load === 'backpack' || load === 'bag') && (
            <>
              <rect x={-7.5} y={6.5} width={15} height={16} rx={4} fill={fill} stroke={accent} strokeWidth={1.4} />
              <line x1={-4.5} y1={11.5} x2={4.5} y2={11.5} stroke={accent} strokeWidth={1.1} strokeLinecap="round" opacity={0.7} />
            </>
          )}
          {load === 'plates' && <circle cx={0} cy={13} r={7} fill={fill} stroke={accent} strokeWidth={1.6} />}
        </g>
      </g>
    );
  }
  if (prop.kind === 'abWheel') {
    const r = prop.radius ?? 7.5;
    return (
      <g key={key} ref={refCb}>
        <path data-p="axle" d={g.paths.axle} fill="none" stroke={metal} strokeWidth={1.6} strokeLinecap="round" />
        <g data-p="wheel" transform={g.transforms.wheel}>
          <circle r={r} fill={fill} stroke={accent} strokeWidth={2} />
          <line x1={-r * 0.65} y1={0} x2={r * 0.65} y2={0} stroke={accent} strokeWidth={1.1} strokeLinecap="round" opacity={0.7} />
          <circle r={2} fill={metal} />
        </g>
      </g>
    );
  }
  if (prop.kind === 'towel') {
    return (
      <g key={key} ref={refCb}>
        <path data-p="cloth" d={g.paths.cloth} fill="none" stroke={accent} strokeWidth={3} strokeLinecap="round" opacity={0.85} />
      </g>
    );
  }
  if (prop.kind === 'dumbbell') {
    const s = prop.size ?? 1;
    return (
      <g key={key} ref={refCb} transform={g.rootTransform}>
        <line x1={-6.5 * s} y1={0} x2={6.5 * s} y2={0} stroke={metal} strokeWidth={2 * s} strokeLinecap="round" />
        <rect x={-9 * s} y={-4.2 * s} width={3.4 * s} height={8.4 * s} rx={1.4 * s} fill={fill} stroke={accent} strokeWidth={1.3} />
        <rect x={5.6 * s} y={-4.2 * s} width={3.4 * s} height={8.4 * s} rx={1.4 * s} fill={fill} stroke={accent} strokeWidth={1.3} />
      </g>
    );
  }
  if (prop.kind === 'kettlebell') {
    const s = prop.size ?? 1;
    return (
      <g key={key} ref={refCb} transform={g.rootTransform}>
        <path d={`M ${-3.4 * s} 0 C ${-3.6 * s} ${-4.5 * s}, ${3.6 * s} ${-4.5 * s}, ${3.4 * s} 0`} fill="none" stroke={metal} strokeWidth={1.6 * s} strokeLinecap="round" />
        <circle cx={0} cy={6.2 * s} r={5.6 * s} fill={fill} stroke={accent} strokeWidth={1.6} />
      </g>
    );
  }
  if (prop.kind === 'barbell') {
    const r = prop.plateRadius ?? 9.5;
    return (
      <g key={key} ref={refCb}>
        <g data-p="front" opacity={g.opacities?.front}>
          <path data-p="bar" d={g.paths.bar} fill="none" stroke={metal} strokeWidth={2.4} strokeLinecap="round" />
          <g data-p="plL" transform={g.transforms.plL}><rect x={-2.5} y={-r} width={5} height={r * 2} rx={2} fill={fill} stroke={accent} strokeWidth={1.5} /></g>
          <g data-p="plR" transform={g.transforms.plR}><rect x={-2.5} y={-r} width={5} height={r * 2} rx={2} fill={fill} stroke={accent} strokeWidth={1.5} /></g>
        </g>
        <g data-p="side" transform={g.transforms.side} opacity={g.opacities?.side}>
          <circle r={r} fill={fill} stroke={accent} strokeWidth={1.8} />
          <circle r={r * 0.32} fill={metal} opacity={0.7} />
        </g>
      </g>
    );
  }
  if (prop.kind === 'plate') {
    const r = prop.radius ?? 9;
    return (
      <g key={key} ref={refCb} transform={g.rootTransform}>
        <circle r={r} fill={fill} stroke={accent} strokeWidth={1.7} />
        <circle r={r * 0.28} fill="var(--bg-canvas)" stroke={metal} strokeWidth={1} />
      </g>
    );
  }
  if (prop.kind === 'medicineBall') {
    const r = prop.radius ?? 8.5;
    return (
      <g key={key} ref={refCb} transform={g.rootTransform}>
        <circle r={r} fill={fill} stroke={accent} strokeWidth={1.6} />
        <path d={`M ${(-r * 0.72).toFixed(1)} 0 Q 0 ${(r * 0.45).toFixed(1)} ${(r * 0.72).toFixed(1)} 0`} fill="none" stroke={accent} strokeWidth={1} opacity={0.55} />
      </g>
    );
  }
  return (
    <g key={key} ref={refCb}>
      <path data-p="left" d={g.paths.left} fill="none" stroke={accent} strokeWidth={1.8} strokeLinecap="round" opacity={0.85} />
      <path data-p="right" d={g.paths.right} fill="none" stroke={accent} strokeWidth={1.5} strokeLinecap="round" opacity={0.55} />
    </g>
  );
}
