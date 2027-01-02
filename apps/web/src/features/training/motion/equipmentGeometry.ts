import type { MotionPaintTone, MotionTone } from '@laifos/core';
import type { MotionEndpoint, PropSpec, Pt, SolvedPose } from './types';

export const TONE_CSS: Readonly<Record<MotionPaintTone, string>> = {
  ink: 'var(--ink)',
  inkSoft: 'color-mix(in oklab, var(--ink) 45%, var(--bg-canvas))',
  accent: 'var(--accent)',
  surface: 'var(--bg-elevated)',
  line: 'var(--line)',
  none: 'none',
};

export const resolveTone = (tone: MotionTone | undefined, fallback: string) => (tone ? TONE_CSS[tone] : fallback);
export const resolvePaint = (tone: MotionPaintTone | undefined, fallback: string) => (tone ? TONE_CSS[tone] : fallback);
export const resolveEndpoint = (ep: MotionEndpoint, pose: SolvedPose): Pt => (typeof ep === 'string' ? pose[ep] : ep);

export function curvedPath(a: Pt, b: Pt, sag = 0): string {
  if (Math.abs(sag) < 0.1) {
    return `M ${a[0].toFixed(2)} ${a[1].toFixed(2)} L ${b[0].toFixed(2)} ${b[1].toFixed(2)}`;
  }
  const mx = (a[0] + b[0]) * 0.5;
  const my = (a[1] + b[1]) * 0.5 + sag;
  return `M ${a[0].toFixed(2)} ${a[1].toFixed(2)} Q ${mx.toFixed(2)} ${my.toFixed(2)} ${b[0].toFixed(2)} ${b[1].toFixed(2)}`;
}

export type EquipmentProp = Extract<
  PropSpec,
  {
    kind:
      | 'rings'
      | 'jumpRope'
      | 'backpack'
      | 'weightedStick'
      | 'abWheel'
      | 'towel'
      | 'dumbbell'
      | 'kettlebell'
      | 'barbell'
      | 'plate'
      | 'medicineBall'
      | 'pullupAssistBand';
  }
>;

export function isEquipmentProp(prop: PropSpec): prop is EquipmentProp {
  return (
    prop.kind === 'rings' ||
    prop.kind === 'jumpRope' ||
    prop.kind === 'backpack' ||
    prop.kind === 'weightedStick' ||
    prop.kind === 'abWheel' ||
    prop.kind === 'towel' ||
    prop.kind === 'dumbbell' ||
    prop.kind === 'kettlebell' ||
    prop.kind === 'barbell' ||
    prop.kind === 'plate' ||
    prop.kind === 'medicineBall' ||
    prop.kind === 'pullupAssistBand'
  );
}

export interface EquipmentGeometry {
  rootTransform?: string;
  paths: Record<string, string>;
  transforms: Record<string, string>;
  opacities?: Record<string, string>;
}

function ropePath(left: Pt, right: Pt, pose: SolvedPose, floorY: number, phase: number): string {
  const cos = Math.cos(phase * Math.PI * 2); // +1 at 0%/100% (overhead), -1 at 50% (under feet)
  const midX = (left[0] + right[0]) * 0.5;
  const handY = (left[1] + right[1]) * 0.5;
  const apexTop = pose.head[1] - 18;
  const apexBottom = floorY - 1;
  const targetApex = (apexTop + apexBottom) * 0.5 + (apexTop - apexBottom) * 0.5 * cos;
  const ctrlY = 2 * targetApex - handY;
  return `M ${left[0].toFixed(1)} ${left[1].toFixed(1)} Q ${midX.toFixed(1)} ${ctrlY.toFixed(1)} ${right[0].toFixed(1)} ${right[1].toFixed(1)}`;
}

function stickBarEnds(a: Pt, b: Pt, overhang: number): readonly [Pt, Pt, Pt] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const mid: Pt = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
  if (len < 10) {
    return [[mid[0] - overhang, mid[1]], [mid[0] + overhang, mid[1]], mid];
  }
  const ux = dx / len;
  const uy = dy / len;
  return [[a[0] - ux * overhang, a[1] - uy * overhang], [b[0] + ux * overhang, b[1] + uy * overhang], mid];
}

export function computeEquipmentGeometry(
  prop: EquipmentProp,
  pose: SolvedPose,
  phase: number,
  floorY: number,
): EquipmentGeometry {
  if (prop.kind === 'rings') {
    const anchorY = prop.anchorY ?? 12;
    const attach = prop.attachHands ?? true;
    const hN = attach ? pose.handN : ([prop.x1 ?? pose.handN[0], pose.handN[1]] as Pt);
    const hF = attach ? pose.handF : ([prop.x2 ?? pose.handF[0], pose.handF[1]] as Pt);
    return {
      paths: {
        sN: curvedPath([prop.x1 ?? hN[0], anchorY], [hN[0], hN[1] - 3.5]),
        sF: curvedPath([prop.x2 ?? hF[0], anchorY], [hF[0], hF[1] - 3.5]),
      },
      transforms: {
        rN: `translate(${hN[0].toFixed(2)} ${hN[1].toFixed(2)})`,
        rF: `translate(${hF[0].toFixed(2)} ${hF[1].toFixed(2)})`,
      },
    };
  }
  if (prop.kind === 'jumpRope') {
    const l = pose[prop.from ?? 'handN'];
    const r = pose[prop.to ?? 'handF'];
    return {
      paths: { arc: ropePath(l, r, pose, prop.floorY ?? floorY, phase) },
      transforms: {
        hL: `translate(${l[0].toFixed(2)} ${l[1].toFixed(2)})`,
        hR: `translate(${r[0].toFixed(2)} ${r[1].toFixed(2)})`,
      },
    };
  }
  if (prop.kind === 'backpack') {
    const origin = prop.attachTo && prop.attachTo !== 'stage' ? pose[prop.attachTo] : pose.torsoMid;
    const ox = prop.offset?.[0] ?? -7;
    const oy = prop.offset?.[1] ?? 0;
    const deg = !prop.attachTo || prop.attachTo === 'torsoMid'
      ? (Math.atan2(pose.shoulderCenter[0] - pose.hipCenter[0], pose.hipCenter[1] - pose.shoulderCenter[1]) * 180) / Math.PI
      : 0;
    return { rootTransform: `translate(${(origin[0] + ox).toFixed(2)} ${(origin[1] + oy).toFixed(2)}) rotate(${deg.toFixed(1)})`, paths: {}, transforms: {} };
  }
  if (prop.kind === 'weightedStick') {
    const [p1, p2, mid] = stickBarEnds(pose[prop.from ?? 'handN'], pose[prop.to ?? 'handF'], prop.overhang ?? 14);
    return { paths: { bar: curvedPath(p1, p2) }, transforms: { load: `translate(${mid[0].toFixed(2)} ${mid[1].toFixed(2)})` } };
  }
  if (prop.kind === 'abWheel') {
    const h = pose[prop.attachTo ?? 'handN'];
    const r = prop.radius ?? 7.5;
    const cy = (prop.floorY ?? floorY) - r;
    const spinDeg = ((h[0] / r) * 180) / Math.PI;
    return {
      paths: { axle: curvedPath(h, [h[0], cy]) },
      transforms: { wheel: `translate(${h[0].toFixed(2)} ${cy.toFixed(2)}) rotate(${spinDeg.toFixed(1)})` },
    };
  }
  if (prop.kind === 'towel') {
    return { paths: { cloth: curvedPath(resolveEndpoint(prop.from, pose), resolveEndpoint(prop.to, pose), prop.sag ?? 3) }, transforms: {} };
  }
  if (prop.kind === 'dumbbell') {
    const h = pose[prop.attachTo ?? 'handN'];
    const ref = prop.rotateWith ? pose[prop.rotateWith] : undefined;
    const deg = ref ? (Math.atan2(h[1] - ref[1], h[0] - ref[0]) * 180) / Math.PI + 90 : 0;
    return { rootTransform: `translate(${h[0].toFixed(2)} ${h[1].toFixed(2)}) rotate(${deg.toFixed(1)})`, paths: {}, transforms: {} };
  }
  if (prop.kind === 'kettlebell') {
    const anchor = prop.attachTo ?? 'handN';
    const h = pose[anchor];
    let deg = 0;
    if (prop.swing !== false) {
      const sh = anchor === 'handF' ? pose.shoulderF : pose.shoulderN;
      const armDeg = (Math.atan2(h[1] - sh[1], h[0] - sh[0]) * 180) / Math.PI - 90;
      deg = Math.max(-72, Math.min(72, armDeg * 0.72));
    }
    return { rootTransform: `translate(${h[0].toFixed(2)} ${h[1].toFixed(2)}) rotate(${deg.toFixed(1)})`, paths: {}, transforms: {} };
  }
  if (prop.kind === 'barbell') {
    const a = pose[prop.attachTo ?? prop.from ?? 'handN'];
    const b = pose[prop.attachTo ?? prop.to ?? 'handF'];
    const sideMode = Boolean(prop.attachTo) || Math.hypot(b[0] - a[0], b[1] - a[1]) < 12;
    const mid: Pt = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
    const [p1, p2] = stickBarEnds(a, b, prop.overhang ?? 16);
    return {
      paths: { bar: curvedPath(p1, p2) },
      transforms: {
        side: `translate(${mid[0].toFixed(2)} ${mid[1].toFixed(2)})`,
        plL: `translate(${p1[0].toFixed(2)} ${p1[1].toFixed(2)})`,
        plR: `translate(${p2[0].toFixed(2)} ${p2[1].toFixed(2)})`,
      },
      opacities: { front: sideMode ? '0' : '1', side: sideMode ? '1' : '0' },
    };
  }
  if (prop.kind === 'plate' || prop.kind === 'medicineBall') {
    const origin = prop.attachTo && prop.attachTo !== 'stage' ? pose[prop.attachTo] : pose.handN;
    return { rootTransform: `translate(${origin[0].toFixed(2)} ${origin[1].toFixed(2)})`, paths: {}, transforms: {} };
  }
  const target = pose[prop.target ?? 'footN'];
  const bow = Math.max(4, Math.hypot(target[0] - prop.barAnchor[0], target[1] - prop.barAnchor[1]) * 0.08);
  return {
    paths: {
      left: curvedPath([prop.barAnchor[0] - 2, prop.barAnchor[1]], target, bow),
      right: curvedPath([prop.barAnchor[0] + 2, prop.barAnchor[1]], target, -bow * 0.4),
    },
    transforms: {},
  };
}

export function updateEquipmentGroup(
  group: SVGGElement | null,
  prop: EquipmentProp,
  pose: SolvedPose,
  phase: number,
  floorY: number,
) {
  if (!group) return;
  const geom = computeEquipmentGeometry(prop, pose, phase, floorY);
  if (geom.rootTransform) group.setAttribute('transform', geom.rootTransform);
  for (const [key, d] of Object.entries(geom.paths)) {
    group.querySelector(`[data-p="${key}"]`)?.setAttribute('d', d);
  }
  for (const [key, tr] of Object.entries(geom.transforms)) {
    group.querySelector(`[data-p="${key}"]`)?.setAttribute('transform', tr);
  }
  if (geom.opacities) {
    for (const [key, op] of Object.entries(geom.opacities)) {
      group.querySelector(`[data-p="${key}"]`)?.setAttribute('opacity', op);
    }
  }
}
