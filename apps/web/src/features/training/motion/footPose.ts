import type { ExerciseMotionSpec, Pt, SolvedPose } from './types';

type Side = 'N' | 'F';
interface FootPose {
  ankle: Pt;
  contact: Pt;
  tilt: number;
}

function pivot(contact: Pt, tilt: number, offset: number): FootPose {
  const radians = tilt * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  // The local sole runs from the heel at -1.8 to the toe at 5.8.
  const ankle: Pt = [
    contact[0] - offset * cos + 1.8 * sin,
    contact[1] - offset * sin - 1.8 * cos,
  ];
  return { ankle, tilt, contact };
}

export function footPose(spec: ExerciseMotionSpec, pose: SolvedPose, side: Side): FootPose {
  const foot = pose[`foot${side}`];
  const knee = pose[`knee${side}`];
  const [x, y] = foot;
  const free = (tilt: number): FootPose => ({ ankle: foot, contact: foot, tilt });
  const floorY = spec.props.find((prop) => prop.kind === 'floor')?.y ?? 136;
  const floor = (tilt = 0, offset = 0) => pivot([x, floorY], tilt, offset);
  const bench = spec.props.find((prop) => prop.kind === 'bench');
  const support = (tilt: number, offset: number) => {
    if (!bench) return floor(tilt, offset);
    const onBench = Math.max(bench.x + 1, Math.min(x, bench.x + bench.w - 1));
    return pivot([onBench, bench.y], tilt, offset);
  };

  switch (spec.id) {
    case 'ex-calf-raise': {
      const step = spec.props.find((prop) => prop.kind === 'step');
      const start = spec.start[`foot${side}`] ?? spec.start.footN;
      const peak = spec.peak[`foot${side}`] ?? spec.peak.footN;
      const rise = Math.max(0, Math.min(1, (start[1] - y) / (start[1] - peak[1])));
      return pivot([start[0] + 5.8, step?.y ?? 136], rise * 54, 5.8);
    }
    case 'ex-reverse-lunge': {
      if (side === 'N') return floor();
      const start = spec.start.footF;
      const peak = spec.peak.footF;
      if (!start || !peak || start[0] === peak[0]) return floor();
      const progress = Math.max(0, Math.min(1, (start[0] - x) / (start[0] - peak[0])));
      return pivot([x + 5.8, 136 - 5 * Math.sin(Math.PI * progress)], progress * 72, 5.8);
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
      return pivot([x, side === 'N' ? 136 : y + 2], -64, -1.8);
    case 'ex-bird-dog':
      return free(180 - Math.min(1, (134 - y) / 23) * 68);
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

  if (spec.footMode === 'floor') return floor(0, 0);
  if (spec.footMode === 'toes') return floor(70, 5.8);
  if (spec.footMode === 'heels') return floor(-48, -1.8);
  if (spec.footMode === 'free') {
    if (spec.view === 'front') return free(0);
    const tilt = Math.atan2(knee[0] - x, y - knee[1]) * 180 / Math.PI;
    return free(tilt + 14);
  }

  if (spec.view === 'front') return free(0);

  if (Math.abs(y - floorY) <= 5) {
    const facing = spec.facing ?? 1;
    const dx = pose.shoulderCenter[0] - pose.hipCenter[0];
    const dy = pose.shoulderCenter[1] - pose.hipCenter[1];
    if (Math.abs(dx) > Math.abs(dy) * 1.1) {
      return dx * facing >= 0 ? floor(70, 5.8) : floor(-48, -1.8);
    }
    return floor(0, 0);
  }

  // The free foot follows its own shin, with a relaxed ankle.
  const tilt = Math.atan2(knee[0] - x, y - knee[1]) * 180 / Math.PI;
  return free(tilt + 14);
}
