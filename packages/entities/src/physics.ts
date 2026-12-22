export type WindowShelf = { left: number; right: number; top: number };
export function shelfPlatforms(shelf: WindowShelf | null, size: number): Platform[] {
  return shelf && shelf.top >= size ? [{ ...shelf, id: -1, bottom: shelf.top }] : [];
}
import type { PetSurface } from './behavior.ts';
export type Platform = Omit<PetSurface, 'kind'> & Partial<Pick<PetSurface, 'kind'>>;
export type Bounds = {
  width: number;
  height: number;
  top: number;
  dock: number;
  platforms?: readonly Platform[];
};
export const clamp = (n: number) => Math.max(0, Math.min(1, n));
const gravity = 1650;
const spans = (p: Platform, x: number) => p.left <= x && p.right >= x;

export class Body {
  x = 0;
  y = 1;
  vx = 0;
  vy = 0;
  support?: Platform;
  // Positive contacts compress vertically, negative ones horizontally.
  contact = 0;
  private ignoreShelf = false;
  private dropped = false;
  private lastWidth = 0;
  makeRoom(dx: number, width: number) {
    if (this.grounded && !this.support) this.x = clamp(this.x + dx / Math.max(1, width));
  }
  get grounded() {
    return (this.y === 1 || !!this.support) && !this.vy;
  }
  drag(x: number, y: number) {
    this.support = undefined;
    this.vx = this.vy = 0;
    this.x = clamp(x);
    this.y = clamp(y);
    this.dropped = true;
  }
  follow(b: Bounds, size: number) {
    const previousWidth = this.lastWidth;
    this.lastWidth = Math.max(1, b.width - size);
    const previous = this.support;
    if (!previous) return;
    const current = b.platforms?.find((p) => p.id === previous.id);
    if (
      (previous.id === -1 || previous.kind === 'window' || previous.kind === 'app_block') &&
      current &&
      (current.top !== previous.top || current.left !== previous.left || current.right !== previous.right)
    ) {
      this.support = undefined;
      this.ignoreShelf = previous.id === -1;
      return;
    }
    if (!current && previous.id === -1) this.ignoreShelf = true;
    this.support = current;
    if (!current) return;
    const w = Math.max(1, b.width - size);
    const fraction = clamp(
      (this.x * (previousWidth || w) + size / 2 - previous.left) / Math.max(1, previous.right - previous.left),
    );
    this.x = clamp((current.left + fraction * (current.right - current.left) - size / 2) / w);
    this.y = clamp((current.top - b.top - size) / Math.max(1, b.height - b.top - b.dock - size));
  }
  // Aim for a reachable ledge with room for the head at the top of the arc.
  hop(b: Bounds, size: number, direction: number) {
    const center = this.x * (b.width - size) + size / 2;
    const feet = b.top + size + this.y * (b.height - b.dock - b.top - size);
    let best = Infinity,
      launch = 0,
      speed = 0;
    for (const p of b.platforms ?? []) {
      const rise = feet - p.top;
      if (rise < 28 || rise > size * 2.8) continue;
      const margin = Math.min(size * 0.32, (p.right - p.left) / 2);
      const dx =
        Math.max(p.left + margin, Math.min(p.right - margin, center + direction * size * 0.75)) - center;
      if (Math.abs(dx) > size * 2.4) continue;
      const score = Math.abs(dx) + rise * 0.6 + (dx * direction < 0 ? size : 0);
      if (score >= best) continue;
      const apex = rise + Math.min(32, p.top - size - b.top - 2);
      if (apex < rise + 6) continue;
      launch = Math.sqrt(2 * gravity * apex) + 7;
      const flight = launch / gravity + Math.sqrt((2 * (apex - rise)) / gravity);
      speed = (dx * 1.25) / (1 - Math.exp(-1.25 * flight));
      best = score;
    }
    if (!launch) return false;
    this.vy = -launch;
    this.vx = speed;
    this.support = undefined;
    return true;
  }
  advance(dt: number, b: Bounds, size: number, reduced: boolean, retreat: boolean) {
    const width = Math.max(1, b.width - size),
      ceiling = b.top + size,
      floor = b.height - b.dock,
      height = Math.max(1, floor - ceiling);
    if (this.y === 1 || this.dropped) this.ignoreShelf = false;
    const platforms = this.ignoreShelf ? [] : (b.platforms ?? []);
    const center = () => this.x * width + size / 2;
    if (retreat) {
      this.support = undefined;
      this.y = 1;
      this.vx = this.vy = 0;
      this.dropped = false;
      return false;
    }
    if (this.dropped && Math.hypot(this.vx, this.vy) < 180) {
      const feet = ceiling + this.y * height;
      const nearby = platforms
        .filter(
          (p) =>
            spans(p, center()) &&
            feet >= p.top - 8 &&
            feet <= (p.bottom ?? p.top) + size / 2 &&
            feet - p.top <= ((p.bottom ?? p.top) - p.top > size ? size * 0.24 : size),
        )
        .sort((a, b) => Math.abs(feet - a.top) - Math.abs(feet - b.top))[0];
      if (nearby) {
        this.support = nearby;
        this.y = (nearby.top - ceiling) / height;
        this.vx = this.vy = 0;
        this.dropped = false;
        return true;
      }
    }
    this.dropped = false;
    if (reduced) {
      this.vx = this.vy = 0;
      this.support = platforms.find((p) => spans(p, center()) && p.top >= ceiling + this.y * height - 0.01);
      this.y = this.support ? (this.support.top - ceiling) / height : 1;
      return false;
    }
    let landed = false;
    for (let rest = dt; rest > 0; rest -= 1 / 120) {
      const step = Math.min(rest, 1 / 120);
      this.x = clamp(this.x + (this.vx * step) / width);
      if ((this.x === 0 && this.vx < 0) || (this.x === 1 && this.vx > 0)) {
        this.contact = -Math.abs(this.vx);
        this.vx *= -0.55;
      }
      if (this.support && (this.vy || !spans(this.support, center()))) this.support = undefined;
      this.vx *= Math.exp(-(this.grounded ? 12 : 1.25) * step);
      if (this.grounded) continue;
      const before = ceiling + this.y * height;
      this.vy += gravity * step;
      const after = before + this.vy * step;
      this.y = clamp((after - ceiling) / height);
      if (after <= ceiling && this.vy < 0) {
        this.contact = -this.vy;
        this.vy *= -0.45;
      }
      if (after < before) continue;
      // Sweep the feet downwards. Thin dividers cannot be skipped by a fast throw.
      const hit = platforms.find((p) => p.top >= before - 0.01 && p.top <= after && spans(p, center()));
      if (!hit && after < floor) continue;
      this.y = hit ? (hit.top - ceiling) / height : 1;
      if (this.vy > 140) {
        landed = true;
        this.contact = this.vy;
      }
      this.vy = this.vy > 280 ? -this.vy * 0.22 : 0;
      if (hit && !this.vy) {
        this.support = hit;
        this.vx = 0;
      }
    }
    return landed;
  }
}
