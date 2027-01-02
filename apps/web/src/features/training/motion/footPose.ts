import type { ExerciseMotionSpec, PropSpec, Pt, SolvedPose } from './types';

type Side = 'N' | 'F';
export interface FootPose {
  ankle: Pt;
  contact: Pt;
  tilt: number;
}

/**
 * Computes ankle position so the local shoe sole (heel -1.8..toe +5.8, sole y=+1.8)
 * stays pinned at `contact` for both facing=1 (right) and facing=-1 (left).
 */
function pivot(contact: Pt, rawTilt: number, offset: number, facing: 1 | -1): FootPose {
  const tilt = rawTilt * facing;
  const radians = (tilt * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const signedOffset = offset * facing;
  const ankle: Pt = [
    contact[0] - signedOffset * cos + 1.8 * sin,
    contact[1] - signedOffset * sin - 1.8 * cos,
  ];
  return { ankle, tilt, contact };
}

function findSupportSurface(
  props: readonly PropSpec[],
  x: number,
  y: number,
): { x: number; y: number } | undefined {
  for (const prop of props) {
    if (prop.kind === 'bench' || prop.kind === 'box' || prop.kind === 'ledge' || prop.kind === 'chair') {
      if (x >= prop.x - 4 && x <= prop.x + prop.w + 4 && Math.abs(y - prop.y) <= 10) {
        return {
          x: Math.max(prop.x + 1, Math.min(x, prop.x + prop.w - 1)),
          y: prop.y,
        };
      }
    }
  }
  return undefined;
}

function resolveGroundY(props: readonly PropSpec[], x: number): number {
  const floorY = props.find((prop) => prop.kind === 'floor')?.y ?? 136;
  const mat = props.find((prop) => prop.kind === 'mat' && x >= prop.x && x <= prop.x + prop.w);
  if (mat && mat.kind === 'mat') {
    return (mat.y ?? floorY) - (mat.thickness ?? 3.5);
  }
  return floorY;
}

export function footPose(spec: ExerciseMotionSpec, pose: SolvedPose, side: Side): FootPose {
  const foot = pose[`foot${side}`];
  const knee = pose[`knee${side}`];
  const [x, y] = foot;
  const facing: 1 | -1 = spec.facing ?? (spec.id === 'ex-band-row' ? -1 : 1);
  const free = (tilt: number): FootPose => ({ ankle: foot, contact: foot, tilt });
  const groundY = resolveGroundY(spec.props, x);
  const floorY = spec.props.find((prop) => prop.kind === 'floor')?.y ?? 136;
  const floor = (tilt = 0, offset = 0) => pivot([x, groundY], tilt, offset, facing);
  const bench = spec.props.find((prop) => prop.kind === 'bench');
  const support = (tilt: number, offset: number) => {
    if (!bench || bench.kind !== 'bench') return floor(tilt, offset);
    const onBench = Math.max(bench.x + 1, Math.min(x, bench.x + bench.w - 1));
    return pivot([onBench, bench.y], tilt, offset, facing);
  };

  switch (spec.id) {
    case 'ex-calf-raise': {
      const step = spec.props.find((prop) => prop.kind === 'step');
      const start = spec.start[`foot${side}`] ?? spec.start.footN;
      const peak = spec.peak[`foot${side}`] ?? spec.peak.footN;
      const span = Math.max(1, start[1] - peak[1]);
      const rise = Math.max(0, Math.min(1, (start[1] - y) / span));
      const stepY = step && step.kind === 'step' ? step.y : floorY;
      return pivot([start[0] + 5.8 * facing, stepY], rise * 48, 5.8, facing);
    }
    case 'ex-reverse-lunge': {
      if (side === 'N') return floor();
      const start = spec.start.footF;
      const peak = spec.peak.footF;
      if (!start || !peak || start[0] === peak[0]) return floor();
      const progress = Math.max(0, Math.min(1, (start[0] - x) / (start[0] - peak[0])));
      return pivot([x + 3.2 * facing, floorY - 3.5 * Math.sin(Math.PI * progress)], progress * 64, 5.8, facing);
    }
    case 'ex-bulgarian-split-squat':
      return side === 'F' ? support(92, 5.8) : floor();
    case 'ex-decline-pushup':
    case 'ex-elevated-pike-pushup':
      return support(76, 5.8);
    case 'ex-assisted-pullup':
      return support(0, 0);
    case 'ex-elevated-australian-row':
      return support(-68, -1.8);
    case 'ex-australian-row':
    case 'ex-high-australian-row':
      return floor(-48, -1.8);
    case 'ex-pushup':
    case 'ex-diamond-pushup':
    case 'ex-pseudo-planche-pushup':
    case 'ex-incline-pushup':
    case 'ex-incline-plank':
    case 'ex-plank':
      return floor(70, 5.8);
    case 'ex-pike-pushup':
      return floor(38, 5.8);
    case 'ex-side-plank':
      return pivot([x, side === 'N' ? floorY : y + 2], -64, -1.8, facing);
    case 'ex-bird-dog':
      return free((180 - Math.min(1, (134 - y) / 23) * 68) * facing);
    case 'ex-wall-handstand':
      return free(180);
    case 'ex-band-row':
    case 'ex-wall-pushup':
    case 'ex-chair-squat':
    case 'ex-squat':
    case 'ex-glute-bridge':
    case 'ex-bench-dip':
      return floor();
    case 'ex-assisted-pistol':
    case 'ex-shrimp-squat':
    case 'ex-single-leg-bridge':
      if (side === 'N') return floor();
  }

  const nearFloor = Math.abs(y - groundY) <= 12;
  const elevated = !nearFloor ? findSupportSurface(spec.props, x, y) : undefined;

  if (spec.footMode === 'floor') {
    if (nearFloor) return floor(0, 0);
    if (elevated) return pivot([elevated.x, elevated.y], 0, 0, facing);
  }
  if (spec.footMode === 'toes') {
    if (nearFloor) return floor(70, 5.8);
    if (elevated) return pivot([elevated.x, elevated.y], 76, 5.8, facing);
  }
  if (spec.footMode === 'heels') {
    if (nearFloor) return floor(-48, -1.8);
    if (elevated) return pivot([elevated.x, elevated.y], -64, -1.8, facing);
  }
  if (spec.footMode === 'free' || spec.view === 'front' || spec.view === 'back') {
    if (spec.view === 'front' || spec.view === 'back') return free(0);
    const tilt = (Math.atan2(knee[0] - x, y - knee[1]) * 180) / Math.PI;
    return free(tilt + 14 * facing);
  }

  if (elevated) {
    const dx = pose.shoulderCenter[0] - pose.hipCenter[0];
    const dy = pose.shoulderCenter[1] - pose.hipCenter[1];
    if (Math.abs(dx) > Math.abs(dy) * 1.1) {
      return dx * facing >= 0
        ? pivot([elevated.x, elevated.y], 74, 5.8, facing)
        : pivot([elevated.x, elevated.y], -64, -1.8, facing);
    }
    return pivot([elevated.x, elevated.y], 0, 0, facing);
  }

  if (Math.abs(y - groundY) <= 5) {
    const dx = pose.shoulderCenter[0] - pose.hipCenter[0];
    const dy = pose.shoulderCenter[1] - pose.hipCenter[1];
    if (Math.abs(dx) > Math.abs(dy) * 1.1) {
      return dx * facing >= 0 ? floor(70, 5.8) : floor(-48, -1.8);
    }
    return floor(0, 0);
  }

  const tilt = (Math.atan2(knee[0] - x, y - knee[1]) * 180) / Math.PI;
  return free(tilt + 14 * facing);
}
