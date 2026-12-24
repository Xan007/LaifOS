import type { Bounds, Platform } from './physics.ts';

export const GRAVITY = 1650;
export const AIR_DRAG = 1.25;
export const SUBSTEP = 1 / 120;

export type TrajectoryPoint = { x: number; y: number };

export type JumpSolution = {
  vx: number;
  vy: number;
  duration: number;
  landingX: number;
  points: TrajectoryPoint[];
};

// Sweep both coordinates so a fast lateral throw cannot skip a narrow platform.
export function firstContact(
  platforms: readonly Platform[], x0: number, x1: number, y0: number, y1: number, target?: Platform, sorted = false,
) {
  if (y1 < y0) return;
  let hit: Platform | undefined;
  let x = x1;
  let start = 0;
  if (sorted) {
    let end = platforms.length;
    while (start < end) {
      const mid = (start + end) >>> 1;
      if (platforms[mid].top < y0 - 0.01) start = mid + 1;
      else end = mid;
    }
  }
  for (let i = start; i < platforms.length + (target ? 1 : 0); i++) {
    const p = platforms[i] ?? target;
    if (sorted && p && p.top > y1) break;
    if (!p || p.axis === 'y' || p.top < y0 - 0.01 || p.top > y1 || (hit && hit.top <= p.top)) continue;
    const t = y1 === y0 ? 1 : Math.max(0, (p.top - y0) / (y1 - y0));
    const at = x0 + (x1 - x0) * t;
    if (at < p.left || at > p.right) continue;
    hit = p;
    x = at;
  }
  if (hit) return { platform: hit, x };
}

export function maxJumpRise(size: number): number {
  return Math.max(260, size * 4.2);
}

export function maxJumpDx(size: number): number {
  return Math.max(340, size * 5.2);
}

/**
 * Predict a jump arc using the exact same 1/120s integration as `Body.advance`.
 */
export function simulateJump(
  fromCenterX: number,
  fromFeetY: number,
  vx0: number,
  vy0: number,
  bounds: Bounds,
  size: number,
  target: Platform,
  obstacles: readonly Platform[],
  maxTime = 2.0,
  sortedWithTarget = false,
): { landed: boolean; landingX: number; duration: number; points: TrajectoryPoint[] } {
  const minX = size / 2;
  const maxX = Math.max(minX, bounds.width - size / 2);
  const ceiling = bounds.top + size;
  const floor = bounds.height - bounds.dock;

  let x = fromCenterX;
  let feet = fromFeetY;
  let vx = vx0;
  let vy = vy0;
  let t = 0;
  let stepIdx = 0;
  const points: TrajectoryPoint[] = [{ x, y: feet }];

  while (t < maxTime) {
    const step = SUBSTEP;
    t += step;
    stepIdx++;
    const startX = x;
    x += vx * step;
    if (x < minX) {
      x = minX;
      vx = Math.abs(vx) * 0.55;
    } else if (x > maxX) {
      x = maxX;
      vx = -Math.abs(vx) * 0.55;
    }
    vx *= Math.exp(-AIR_DRAG * step);

    const before = feet;
    vy += GRAVITY * step;
    feet += vy * step;
    if (feet <= ceiling && vy < 0) {
      feet = ceiling;
      vy *= -0.45;
    }

    if (stepIdx % 4 === 0) {
      points.push({ x, y: feet });
    }

    if (feet >= before) {
      const contact = firstContact(obstacles, startX, x, before, feet, sortedWithTarget ? undefined : target, sortedWithTarget);
      if (contact) {
        points.push({ x: contact.x, y: contact.platform.top });
        return { landed: contact.platform.id === target.id, landingX: contact.x, duration: t, points };
      }
      if (feet >= floor) {
        return { landed: false, landingX: x, duration: t, points };
      }
    }
  }
  return { landed: false, landingX: x, duration: t, points };
}

/**
 * Compute and validate a ballistic jump from `(fromCenterX, fromFeetY)` onto `target` near `desiredLandingX`.
 */
export function solveJump(
  fromCenterX: number,
  fromFeetY: number,
  target: Platform,
  desiredLandingX: number,
  bounds: Bounds,
  size: number,
  allPlatforms: readonly Platform[],
  sortedWithTarget = false,
): JumpSolution | null {
  if (target.axis === 'y') return null;
  const rise = fromFeetY - target.top;
  if (rise > maxJumpRise(size)) return null;

  const width = target.right - target.left;
  if (width < 12) return null;
  const margin = Math.min(size * 0.32, width / 2);
  const landingX = Math.max(target.left + margin, Math.min(target.right - margin, desiredLandingX));
  const dx = landingX - fromCenterX;
  if (Math.abs(dx) > maxJumpDx(size)) return null;
  if (Math.abs(rise) < 16 && Math.abs(dx) < size * 0.4) return null;

  const roomAbove = Math.max(0, Math.min(target.top, fromFeetY) - size - bounds.top - 2);
  const extraApex = rise > 0 ? Math.min(34, Math.max(14, roomAbove)) : Math.min(28, Math.max(12, roomAbove));
  const apex = Math.max(rise, 0) + extraApex;
  if (apex < Math.max(rise, 0) + 6) return null;

  const fallDist = Math.max(0, apex - rise);
  const launch = Math.sqrt(2 * GRAVITY * apex) + 7;
  const flight = launch / GRAVITY + Math.sqrt((2 * fallDist) / GRAVITY);
  if (flight <= 0.05) return null;
  const vx = (dx * AIR_DRAG) / (1 - Math.exp(-AIR_DRAG * flight));
  const vy = -launch;

  const sim = simulateJump(
    fromCenterX,
    fromFeetY,
    vx,
    vy,
    bounds,
    size,
    target,
    allPlatforms,
    flight + 0.45,
    sortedWithTarget,
  );
  if (!sim.landed) return null;

  return {
    vx,
    vy,
    duration: sim.duration,
    landingX: sim.landingX,
    points: sim.points,
  };
}
