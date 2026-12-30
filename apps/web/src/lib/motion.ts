const spring = (stiffness: number, damping: number, mass = 1) =>
  ({ type: 'spring', stiffness, damping, mass }) as const;

export const SPRING_TACTILE = spring(460, 32, 0.8);
export const SPRING_GENTLE = spring(280, 28, 0.9);
export const SPRING_SHEET = spring(360, 34, 0.85);
export const SPRING_SIDEBAR_PILL = spring(460, 36, 0.75);
export const SPRING_SIDEBAR_HOVER = spring(520, 38, 0.65);
export const SPRING_SIDEBAR_CHEVRON = spring(420, 30, 0.8);
export const SPRING_SIDEBAR_PANEL = spring(380, 34, 0.85);
export const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;

export function staggerDelay(index: number, step = 0.025, max = 0.18): number {
  return Math.min(Math.max(0, index) * step, max);
}

export const springs = {
  snappy: SPRING_TACTILE,
  dock: spring(830, 48),
  sheet: SPRING_SHEET,
  gentle: SPRING_GENTLE,
};
export const easings = { out: EASE_EDITORIAL };
export const loadingMotion = { delayMs: 120, sweepMs: 2350, rise: 4, stagger: 0.025 };
export const timing = {
  section: { duration: 0.18, ease: easings.out },
  leave: { duration: 0.115, ease: easings.out },
  quick: { duration: 0.16, ease: easings.out },
  reveal: { duration: 0.21, ease: easings.out },
  drift: { duration: 32 },
  idle: { duration: 4, repeat: Infinity, ease: 'easeInOut' as const },
} as const;
export const defaults = { ...timing.quick, layout: springs.gentle };
export const press = { button: { scale: 0.97 }, icon: { scale: 0.96 } };

// Keep the first beat legible, even on short travels.
const glide = [0.23, 0.72, 0.29, 1] as const;
export const beats = {
  settle: { duration: 0.32, ease: glide },
  select: { duration: 0.23, times: [0, 0.4, 1], ease: 'easeInOut' as const },
  detail: (index: number) => ({ duration: 0.18, delay: index * 0.026, ease: glide }),
  tap: { duration: 0.28, times: [0, 0.32, 1], ease: 'easeInOut' as const },
  reaction: { duration: 0.46, times: [0, 0.18, 0.48, 0.8, 1], ease: 'easeInOut' as const },
  completion: {
    scale: { duration: 1.15, ease: glide },
    opacity: { duration: 1.15, times: [0, 0.26, 1], ease: 'easeInOut' as const },
  },
  ripple: { duration: 0.4, ease: glide },
  slide: { duration: 0.22, ease: easings.out },
  ink: (index: number) => ({ duration: 0.055, delay: index * 0.042, ease: 'linear' as const }),
};

export function arrive(index: number, distance = 14) {
  return {
    initial: { opacity: 0, y: distance },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -distance / 2, transition: timing.quick },
    transition: { ...beats.settle, delay: staggerDelay(index), layout: springs.gentle },
  };
}

export const hover = {
  action: { y: -1, scale: 1.01 },
  control: { y: -1 },
  icon: { scale: 1.1 },
  list: { x: 4 },
  grid: { y: -2 },
  paper: { y: -5, scale: 1.015, rotate: 1.2 },
  mark: { scale: 1.08, rotate: -4 },
  day: { y: -2, scale: 1.12 },
};

// Well-damped tactile presets for vault access screens (60fps GPU transform/opacity only).
export const vaultEase = [0.23, 1, 0.32, 1] as const;
export const vaultMotion = {
  spring: spring(460, 36),
  segment: spring(520, 40),
  open: spring(380, 28),
  enter: (delay = 0, distance = 8) => ({
    initial: { opacity: 0, y: distance },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.26, delay, ease: vaultEase },
  }),
  panel: {
    duration: 0.2,
    ease: vaultEase,
  },
  shake: {
    x: [0, -8, 7, -5, 3, -1.5, 0] as number[],
    transition: { duration: 0.38, ease: vaultEase },
  },
};
