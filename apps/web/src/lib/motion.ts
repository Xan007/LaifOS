const spring = (stiffness: number, damping: number) => ({ type: 'spring', stiffness, damping }) as const;

export const springs = {
  snappy: spring(620, 39),
  dock: spring(830, 48),
  sheet: spring(390, 37),
  gentle: spring(340, 35),
};
export const easings = { out: [0.22, 1, 0.36, 1] as const };
export const loadingMotion = { delayMs: 120, sweepMs: 1450, rise: 4, stagger: 0.03 };
export const timing = {
  section: { duration: 0.18, ease: easings.out },
  leave: { duration: 0.115, ease: easings.out },
  quick: { duration: 0.16, ease: easings.out },
  reveal: { duration: 0.21, ease: easings.out },
  drift: { duration: 32 },
  idle: { duration: 4, repeat: Infinity, ease: 'easeInOut' as const },
} as const;
export const defaults = { ...timing.quick, layout: springs.gentle };
export const press = { button: { scale: 0.98 }, icon: { scale: 0.97 } };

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
    transition: { ...beats.settle, delay: Math.min(index, 4) * loadingMotion.stagger, layout: springs.gentle },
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
