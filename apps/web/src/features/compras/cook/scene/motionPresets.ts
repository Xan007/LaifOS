import { COOK_SURFACE_ANCHORS, type CookAction, type CookAnchor, type CookLayer, type CookVessel } from '@laifos/core';

export interface ResolvedFrame {
  x: number;
  y: number;
  turn: number;
  sx: number;
  sy: number;
  opacity: number;
  hold: number;
}

const TOOL_OBJECTS = new Set(['hand', 'spoon', 'knife', 'fork', 'spatula', 'whisk']);
const PARTICLE_OBJECTS = new Set(['powder', 'spices', 'salt', 'cheese', 'rice', 'beans']);

export function defaultAnchorForScene(
  action: CookAction,
  vessel: CookVessel,
  surface: 'board' | 'clear',
): CookAnchor {
  if (action === 'airFry') return 'airfryer';
  if (action === 'preheat') return vessel === 'airfryer' ? 'airfryer' : 'oven';
  if (action === 'bake') return vessel === 'tray' ? 'tray' : 'oven';
  if (action === 'press' && vessel === 'tray') return 'tray';
  if (['sear', 'saute', 'flip'].includes(action)) return 'pan';
  if (['boil', 'simmer', 'steam'].includes(action)) return 'pot';
  if (['mix', 'whisk', 'pour', 'season', 'sift', 'rinse', 'drain'].includes(action)) {
    if (vessel === 'tray') return 'tray';
    if (vessel === 'pan') return 'pan';
    if (vessel === 'pot') return 'pot';
    return 'bowl';
  }
  if (action === 'custom' && surface === 'clear') return 'center';
  return vessel === 'tray' ? 'tray' : 'board';
}

const clampX = (v: number) => Math.max(0, Math.min(100, v));
const clampY = (v: number) => Math.max(0, Math.min(100, v));

function presetFrames(
  motion: NonNullable<CookLayer['motion']>,
  object: CookLayer['object'],
  ax: number,
  ay: number,
  baseSize: number,
): { frames: ResolvedFrame[]; easing: 'linear' | 'smooth' | 'snap' } {
  const f = (
    x: number,
    y: number,
    turn = 0,
    scaleX = 1,
    scaleY = 1,
    opacity = 1,
    hold = 0,
  ): ResolvedFrame => ({
    x: clampX(x),
    y: clampY(y),
    turn,
    sx: baseSize * scaleX,
    sy: baseSize * scaleY,
    opacity,
    hold,
  });

  const isTool = TOOL_OBJECTS.has(object);
  const isParticle = PARTICLE_OBJECTS.has(object);

  switch (motion) {
    case 'press':
      return {
        easing: 'snap',
        frames: isTool
          ? [
              f(ax + 6, ay - 34, -8, 1, 1, 1, 0),
              f(ax, ay - 6, 0, 1, 0.96, 1, 0.7),
              f(ax + 3, ay - 22, -4, 1, 1.02, 1, 0),
              f(ax + 6, ay - 34, -8, 1, 1, 1, 0),
            ]
          : [
              f(ax, ay, 0, 1, 1, 1, 0),
              f(ax, ay + 3, 0, 1.25, 0.72, 1, 0.7),
              f(ax, ay - 1, 0, 0.96, 1.05, 1, 0),
              f(ax, ay, 0, 1, 1, 1, 0),
            ],
      };
    case 'sprinkle':
      return {
        easing: 'smooth',
        frames: isParticle
          ? [
              f(ax - 8, ay - 36, -12, 0.85, 0.85, 0, 0),
              f(ax - 2, ay - 18, 6, 1, 1, 0.95, 0),
              f(ax + 5, ay - 2, 18, 0.95, 0.95, 0.85, 0.2),
              f(ax + 8, ay + 4, 24, 0.75, 0.75, 0, 0),
            ]
          : [
              f(ax - 12, ay - 30, -10, 1, 1, 1, 0),
              f(ax + 12, ay - 30, 10, 1, 1, 1, 0),
              f(ax - 12, ay - 30, -10, 1, 1, 1, 0),
            ],
      };
    case 'shake':
      return {
        easing: 'snap',
        frames: [
          f(ax, ay, 0),
          f(ax - 5, ay - 4, -5, 1.03, 0.96),
          f(ax + 5, ay - 2, 5, 0.98, 1.03),
          f(ax - 4, ay - 5, -4, 1.02, 0.97),
          f(ax + 3, ay, 3),
          f(ax, ay, 0),
        ],
      };
    case 'rise':
      return {
        easing: 'smooth',
        frames: [
          f(ax, ay + 3, 0, 0.96, 0.82, 1, 0),
          f(ax, ay - 4, 0, 1.06, 1.15, 1, 0.8),
          f(ax, ay + 3, 0, 0.96, 0.82, 1, 0),
        ],
      };
    case 'wobble':
      return {
        easing: 'smooth',
        frames: [
          f(ax, ay, -6, 1.02, 0.98),
          f(ax, ay, 6, 0.98, 1.02),
          f(ax, ay, -4, 1.01, 0.99),
          f(ax, ay, -6, 1.02, 0.98),
        ],
      };
    case 'flip':
      return {
        easing: 'smooth',
        frames: [
          f(ax, ay, 0, 1.08, 0.92, 1, 0.25),
          f(ax, ay - 28, 90, 0.94, 1.08, 1, 0),
          f(ax, ay - 38, 180, 0.98, 1.04, 1, 0),
          f(ax, ay - 24, 270, 0.94, 1.08, 1, 0),
          f(ax, ay, 360, 1.12, 0.88, 1, 0.25),
          f(ax, ay, 360, 1, 1, 1, 0),
        ],
      };
    case 'stir':
      return {
        easing: 'smooth',
        frames: [
          f(ax - 11, ay, -10),
          f(ax, ay - 6, 0),
          f(ax + 11, ay, 10),
          f(ax, ay + 5, 0),
          f(ax - 11, ay, -10),
        ],
      };
  }
}

export function resolveLayerAnimation(
  layer: CookLayer,
  fallbackAnchor: CookAnchor = 'board',
): { frames: ResolvedFrame[]; easing: 'linear' | 'smooth' | 'snap' } {
  const baseSize = layer.size ?? 1;
  if (layer.frames?.length) {
    return {
      easing: layer.easing ?? 'smooth',
      frames: layer.frames.map((frame) => {
        const size = frame.size ?? baseSize;
        return {
          x: frame.x,
          y: frame.y,
          turn: frame.turn ?? 0,
          sx: size * (frame.scaleX ?? 1),
          sy: size * (frame.scaleY ?? 1),
          opacity: frame.opacity ?? 1,
          hold: frame.hold ?? 0,
        };
      }),
    };
  }
  const anchorPoint = COOK_SURFACE_ANCHORS[layer.anchor ?? fallbackAnchor];
  const ax = anchorPoint.x + (layer.dx ?? 0);
  const ay = anchorPoint.y + (layer.dy ?? 0);
  const generated = presetFrames(layer.motion ?? 'wobble', layer.object, ax, ay, baseSize);
  return {
    easing: layer.easing ?? generated.easing,
    frames: generated.frames,
  };
}

export interface TimelineTracks {
  positions: string;
  turns: string;
  scales: string;
  opacities: string;
  keyTimes?: string;
  keySplines?: string;
  calcMode: 'linear' | 'spline';
  initial: ResolvedFrame;
  moves: boolean;
}

export function expandHeldTimeline(
  frames: ResolvedFrame[],
  easing: 'linear' | 'smooth' | 'snap',
): TimelineTracks {
  const initial = frames[0]!;
  const hasHold = frames.some((f) => f.hold > 0);
  const curve = easing === 'snap' ? '.22 .78 .32 1' : '.42 0 .58 1';

  if (frames.length <= 1) {
    return {
      initial,
      moves: false,
      calcMode: 'linear',
      positions: `${60 + initial.x * 2.8} ${60 + initial.y * 0.96}`,
      turns: `${initial.turn}`,
      scales: `${initial.sx} ${initial.sy}`,
      opacities: `${initial.opacity}`,
    };
  }

  if (!hasHold) {
    const segs = frames.slice(1);
    return {
      initial,
      moves: true,
      calcMode: easing === 'linear' ? 'linear' : 'spline',
      keySplines: easing === 'linear' ? undefined : segs.map(() => curve).join(';'),
      positions: frames.map((f) => `${60 + f.x * 2.8} ${60 + f.y * 0.96}`).join(';'),
      turns: frames.map((f) => f.turn).join(';'),
      scales: frames.map((f) => `${f.sx} ${f.sy}`).join(';'),
      opacities: frames.map((f) => f.opacity).join(';'),
    };
  }

  const expanded: ResolvedFrame[] = [];
  const rawTimes: number[] = [];
  const splines: string[] = [];
  let cursor = 0;

  frames.forEach((frame, idx) => {
    if (idx > 0) {
      cursor += 1;
      splines.push(easing === 'linear' ? '0 0 1 1' : curve);
    }
    expanded.push(frame);
    rawTimes.push(cursor);
    if (frame.hold > 0 && idx < frames.length - 1) {
      cursor += frame.hold;
      expanded.push(frame);
      rawTimes.push(cursor);
      splines.push('0 0 1 1');
    }
  });

  const total = Math.max(cursor, 0.001);
  return {
    initial,
    moves: true,
    calcMode: 'spline',
    keyTimes: rawTimes.map((t) => (t / total).toFixed(4)).join(';'),
    keySplines: splines.join(';'),
    positions: expanded.map((f) => `${60 + f.x * 2.8} ${60 + f.y * 0.96}`).join(';'),
    turns: expanded.map((f) => f.turn).join(';'),
    scales: expanded.map((f) => `${f.sx} ${f.sy}`).join(';'),
    opacities: expanded.map((f) => f.opacity).join(';'),
  };
}
