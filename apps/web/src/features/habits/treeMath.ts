export interface Vec2 {
  x: number;
  y: number;
}

export interface CubicBezier {
  p0: Vec2;
  p1: Vec2;
  p2: Vec2;
  p3: Vec2;
}

export interface TaperedPathOptions {
  steps?: number;
  taperPower?: number;
  flareAmount?: number;
  flareSpan?: number;
  embedStart?: boolean;
  roundTip?: boolean;
}

export function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Deterministic FNV-1a 32-bit string hash. */
export function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic Mulberry32 PRNG returning values in [0, 1). */
export function createRng(seed: string): () => number {
  let a = hashSeed(seed) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Evaluates a cubic Bézier curve at parameter t in [0, 1]. */
export function evalBezier(c: CubicBezier, t: number): Vec2 {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * c.p0.x + 3 * uu * t * c.p1.x + 3 * u * tt * c.p2.x + ttt * c.p3.x,
    y: uuu * c.p0.y + 3 * uu * t * c.p1.y + 3 * u * tt * c.p2.y + ttt * c.p3.y,
  };
}

/** Evaluates the unit tangent vector B'(t) / ||B'(t)|| on a cubic Bézier curve. */
export function evalBezierTangent(c: CubicBezier, t: number): Vec2 {
  const u = 1 - t;
  const dx =
    3 * u * u * (c.p1.x - c.p0.x) +
    6 * u * t * (c.p2.x - c.p1.x) +
    3 * t * t * (c.p3.x - c.p2.x);
  const dy =
    3 * u * u * (c.p1.y - c.p0.y) +
    6 * u * t * (c.p2.y - c.p1.y) +
    3 * t * t * (c.p3.y - c.p2.y);
  const len = Math.hypot(dx, dy);
  if (len > 1e-5) return { x: dx / len, y: dy / len };

  const chordX = c.p3.x - c.p0.x;
  const chordY = c.p3.y - c.p0.y;
  const chordLen = Math.hypot(chordX, chordY) || 1;
  return { x: chordX / chordLen, y: chordY / chordLen };
}

/** Unit left-hand normal perpendicular to the curve tangent at t. */
export function evalBezierNormal(c: CubicBezier, t: number): Vec2 {
  const tan = evalBezierTangent(c, t);
  return { x: -tan.y, y: tan.x };
}

/** Radius profile along a tapered branch, including optional trunk root flare. */
export function evalBranchRadius(
  t: number,
  rStart: number,
  rEnd: number,
  taperPower = 0.88,
  flareAmount = 0,
  flareSpan = 0.28,
): number {
  const base = rEnd + (rStart - rEnd) * Math.pow(clamp(1 - t, 0, 1), taperPower);
  if (flareAmount > 0 && t < flareSpan) {
    const f = 1 - t / flareSpan;
    return base + flareAmount * Math.pow(f, 2.3);
  }
  return base;
}

/**
 * Generates a closed organic tapered polygon SVG path along a cubic Bézier spine.
 * Includes an embedded rounded heel at t=0 so child branches stay 100% seamless
 * inside their parent limb even under joint rotation, and a rounded tip at t=1.
 */
export function buildTaperedBranchPath(
  curve: CubicBezier,
  rStart: number,
  rEnd: number,
  options: TaperedPathOptions = {},
): string {
  const {
    steps = 12,
    taperPower = 0.88,
    flareAmount = 0,
    flareSpan = 0.28,
    embedStart = true,
    roundTip = true,
  } = options;

  const left: Vec2[] = [];
  const right: Vec2[] = [];

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const pt = evalBezier(curve, t);
    const n = evalBezierNormal(curve, t);
    const radius = evalBranchRadius(t, rStart, rEnd, taperPower, flareAmount, flareSpan);
    if (flareAmount && i === 0) {
      left.push({ x: pt.x + radius, y: pt.y });
      right.push({ x: pt.x - radius, y: pt.y });
      continue;
    }
    left.push({ x: pt.x + n.x * radius, y: pt.y + n.y * radius });
    right.push({ x: pt.x - n.x * radius, y: pt.y - n.y * radius });
  }

  const parts: string[] = [`M${r1(left[0].x)} ${r1(left[0].y)}`];
  for (let i = 1; i < left.length; i += 1) {
    parts.push(`L${r1(left[i].x)} ${r1(left[i].y)}`);
  }

  // Smooth rounded tip cap extending gently past p3 along the tip tangent.
  if (roundTip) {
    const tipTan = evalBezierTangent(curve, 1);
    const tipApex = {
      x: curve.p3.x + tipTan.x * rEnd * 1.15,
      y: curve.p3.y + tipTan.y * rEnd * 1.15,
    };
    const rightEnd = right[right.length - 1];
    parts.push(`Q${r1(tipApex.x)} ${r1(tipApex.y)} ${r1(rightEnd.x)} ${r1(rightEnd.y)}`);
  } else {
    const rightEnd = right[right.length - 1];
    parts.push(`L${r1(rightEnd.x)} ${r1(rightEnd.y)}`);
  }

  for (let i = right.length - 2; i >= 0; i -= 1) {
    parts.push(`L${r1(right[i].x)} ${r1(right[i].y)}`);
  }

  // Rounded base heel embedded inside parent branch radius for crack-free joint rotation.
  if (embedStart) {
    const baseTan = evalBezierTangent(curve, 0);
    const baseRadius = rStart + flareAmount;
    const heel = {
      x: curve.p0.x - baseTan.x * Math.min(baseRadius * 0.95, 6.5),
      y: curve.p0.y - baseTan.y * Math.min(baseRadius * 0.95, 6.5),
    };
    parts.push(`Q${r1(heel.x)} ${r1(heel.y)} ${r1(left[0].x)} ${r1(left[0].y)}`);
  } else if (flareAmount > 0) {
    // Organic gently rounded root collar at the base of the trunk flare.
    const collar = { x: curve.p0.x, y: curve.p0.y + Math.min(flareAmount * 0.32, 4.2) };
    parts.push(`Q${r1(collar.x)} ${r1(collar.y)} ${r1(left[0].x)} ${r1(left[0].y)}`);
  }

  parts.push('Z');
  return parts.join(' ');
}

/** Builds a subtle upper-left matte light ribbon along a trunk or primary limb. */
export function buildBarkHighlightPath(
  curve: CubicBezier,
  rStart: number,
  rEnd: number,
  flareAmount = 0,
  steps = 8,
): string {
  const pts: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = lerp(0.08, 0.86, i / steps);
    const pt = evalBezier(curve, t);
    const n = evalBezierNormal(curve, t);
    // Bias highlight toward upper-left (-0.7, -0.7) light direction.
    const dot = n.x * -0.72 + n.y * -0.69;
    const side = dot >= 0 ? 1 : -1;
    const r = evalBranchRadius(t, rStart, rEnd, 0.88, flareAmount);
    const ox = pt.x + n.x * side * r * 0.38;
    const oy = pt.y + n.y * side * r * 0.38;
    pts.push(`${i === 0 ? 'M' : 'L'}${r1(ox)} ${r1(oy)}`);
  }
  return pts.join(' ');
}

/** Closest point on segment AB to point P, returning projection t, point, and distance. */
export function pointToSegmentClosest(
  p: Vec2,
  a: Vec2,
  b: Vec2,
): { point: Vec2; dist: number; t: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) {
    return { point: a, dist: Math.hypot(p.x - a.x, p.y - a.y), t: 0 };
  }
  const t = clamp(((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq, 0, 1);
  const px = a.x + abx * t;
  const py = a.y + aby * t;
  return { point: { x: px, y: py }, dist: Math.hypot(p.x - px, p.y - py), t };
}
