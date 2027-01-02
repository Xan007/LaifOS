import type { MotionTempo } from "../../schemas/training-motion.ts";

/** Smooth concentric drive: crisp initiation with controlled deceleration into peak contraction. */
export function easeConcentric(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const skewed = Math.pow(c, 0.84);
  return 0.5 - 0.5 * Math.cos(Math.PI * skewed);
}

/** Smooth controlled eccentric: deliberate release from peak with steady lowering. */
export function easeEccentric(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const skewed = Math.pow(c, 1.06);
  return 0.5 - 0.5 * Math.cos(Math.PI * skewed);
}

/**
 * Evaluates biomechanical phase weight for a normalized cycle time u in [0, 1).
 * - rep: faster concentric drive, brief isometric peak hold, slower controlled eccentric.
 * - eccentric: quick assisted rise, brief top hold, long controlled eccentric descent.
 * - alternate: symmetric +1 / -1 alternation between peak and alt with natural peak pauses.
 * - hold: calm cyclic breathing wave in [0, 1].
 */
export function evaluateTempoWeight(tempo: MotionTempo, u: number): number {
  const p = ((u % 1) + 1) % 1;

  if (tempo === "cycle") {
    return p;
  }

  if (tempo === "hold") {
    const base = 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
    const breath = 0.04 * Math.sin(p * Math.PI * 4);
    return Math.max(0, Math.min(1, base + breath * Math.sin(p * Math.PI)));
  }

  if (tempo === "eccentric") {
    if (p < 0.14) return easeConcentric(p / 0.14);
    if (p < 0.24) return 1;
    if (p < 0.88) return 1 - easeEccentric((p - 0.24) / 0.64);
    return 0;
  }

  if (tempo === "alternate") {
    if (p < 0.05) return 0;
    if (p < 0.22) return easeConcentric((p - 0.05) / 0.17);
    if (p < 0.30) return 1;
    if (p < 0.47) return 1 - easeEccentric((p - 0.30) / 0.17);
    if (p < 0.55) return 0;
    if (p < 0.72) return -easeConcentric((p - 0.55) / 0.17);
    if (p < 0.80) return -1;
    if (p < 0.97) return -(1 - easeEccentric((p - 0.80) / 0.17));
    return 0;
  }

  // Standard resistance rep: ~34% concentric, ~12% isometric peak, ~40% controlled eccentric.
  if (p < 0.07) return 0;
  if (p < 0.41) return easeConcentric((p - 0.07) / 0.34);
  if (p < 0.53) return 1;
  if (p < 0.93) return 1 - easeEccentric((p - 0.53) / 0.40);
  return 0;
}

/** Subtle vertical/chest breathing modulation in [-1, 1] for static isometric holds. */
export function evaluateHoldBreath(u: number): number {
  const p = ((u % 1) + 1) % 1;
  return Math.sin(p * Math.PI * 2);
}
