import type { EntityState } from './schemas.ts';
export function motion(
  state: EntityState,
  time: number,
  age: number,
  flip: number,
  reduced: boolean,
  velocity: { vx: number; vy: number },
  climbing = false,
  reactionAge = Infinity,
) {
  if (reduced) return 'scaleX(' + flip + ')';
  if (climbing) {
    const reach = Math.sin(time / 128);
    const stretch = 1 + 0.046 * Math.cos(time / 64);
    return (
      'translateX(' +
      reach * 2 +
      'px) rotate(' +
      (reach * 6 + flip * 4) +
      'deg) scale(' +
      flip / stretch +
      ',' +
      stretch +
      ')'
    );
  }
  // Give a single drawing a short gesture when no matching animation was drawn.
  const arc = (duration: number) => reactionAge >= duration ? 0 : Math.sin(Math.PI * reactionAge / duration);
  const hop = state === 'celebrate' ? 12 * arc(420) : state === 'happy' ? 5 * arc(320) : 0;
  const nod = state === 'comfort' ? flip * 7 * arc(920) ** 2 : 0;
  const stride = Math.sin(time / 134);
  const walk = state === 'walk';
  const pulse = age < 650 ? -0.17 * Math.exp(-age / 150) * Math.cos(age / 48) : 0;
  const lift = Math.min(1, Math.abs(velocity.vy) / 650);
  const lean = lift * Math.max(-11, Math.min(11, velocity.vx * 0.018));
  const scale =
    1 +
    pulse +
    lift * 0.075 +
    (walk ? 0.035 * stride : 0.022 * Math.sin(time / (state === 'sleep' ? 980 : 510)));
  const tilt = walk
    ? flip * (3 + 1.8 * stride)
    : state === 'wave'
      ? 7 * Math.sin(time / 115)
      : state === 'sit'
        ? 2 * flip
        : state === 'annoyed'
          ? 8 * Math.sin(time / 44) * Math.exp(-age / 600)
          : state === 'peek'
            ? flip * 12
            : state === 'curious'
              ? 6 * Math.sin(time / 420)
              : 0;
  return (
    'translateY(' +
    (walk ? -4 * stride * stride : -hop) +
    'px) rotate(' +
    (tilt + lean + nod) +
    'deg) scale(' +
    flip / scale +
    ',' +
    scale +
    ')'
  );
}
