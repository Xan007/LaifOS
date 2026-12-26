export type WindowShelf = { left: number; right: number; top: number };
export function shelfPlatforms(shelf: WindowShelf | null, size: number): Platform[] {
  return shelf && shelf.top >= size ? [{ ...shelf, id: -1, bottom: shelf.top }] : [];
}
import type { PetSurface } from './behavior.ts';
import { AIR_DRAG, GRAVITY, SUBSTEP, firstContact, maxJumpDx, maxJumpRise, solveJump } from './trajectory.ts';
export type Platform = Omit<PetSurface, 'kind'> & Partial<Pick<PetSurface, 'kind'>>;
export type Bounds = {
  width: number;
  height: number;
  top: number;
  dock: number;
  platforms?: readonly Platform[];
};
export const clamp = (n: number) => Math.max(0, Math.min(1, n));
const gravity = GRAVITY;
const spans = (p: Platform, x: number) => p.axis !== 'y' && p.left <= x && p.right >= x;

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
  private coyoteMs = 0;
  private lastSupport?: Platform;
  makeRoom(dx: number, width: number) {
    if (this.grounded && !this.support) this.x = clamp(this.x + dx / Math.max(1, width));
  }
  get grounded() {
    return (this.y === 1 || !!this.support) && !this.vy;
  }
  drag(x: number, y: number) {
    this.support = undefined;
    this.lastSupport = undefined;
    this.coyoteMs = 0;
    this.vx = this.vy = 0;
    this.x = clamp(x);
    this.y = clamp(y);
    this.dropped = true;
  }
  follow(b: Bounds, size: number) {
    const previousWidth = this.lastWidth;
    const w = Math.max(1, b.width - size);
    this.lastWidth = w;
    const previous = this.support;
    if (!previous) {
      // Coyote time recovery: if a platform disappeared for < 100 ms due to a surface glitch
      // and reappears within +/- 6 px under the pet, re-snap smoothly without falling.
      if (this.coyoteMs > 0 && this.lastSupport) {
        const prevCenter = this.x * (previousWidth || w) + size / 2;
        const recovery = (b.platforms ?? []).find(
          (p) =>
            p.axis !== 'y' &&
            Math.abs(p.top - this.lastSupport!.top) <= 6 &&
            spans(p, prevCenter),
        );
        if (recovery) {
          this.support = recovery;
          this.lastSupport = recovery;
          this.coyoteMs = 0;
          this.vy = 0;
          this.y = clamp((recovery.top - b.top - size) / Math.max(1, b.height - b.top - b.dock - size));
        }
      }
      return;
    }
    const all = b.platforms ?? [];
    let current = all.find((p) => p.axis !== 'y' && p.id === previous.id);
    // Preserve legacy single-shelf drop behavior required by desktop.test.ts.
    if (
      previous.id === -1 &&
      current &&
      (Math.abs(current.top - previous.top) > 4 ||
        Math.abs(current.left - previous.left) > 8 ||
        Math.abs(current.right - previous.right) > 8)
    ) {
      this.support = undefined;
      this.ignoreShelf = true;
      return;
    }
    const prevCenter = this.x * (previousWidth || w) + size / 2;
    // A visual segment is screen evidence, not a window that carries the pet.
    const scrolledAway = previous.kind === 'visual_edge' && current && Math.abs(current.top - previous.top) > 2;
    if (scrolledAway) current = undefined;
    const rigid = previous.kind !== 'visual_edge' && current && Math.abs(current.right - current.left - (previous.right - previous.left)) < 1;
    let center = rigid && current ? prevCenter + current.left - previous.left : prevCenter;
    if (previous.id !== -1 && (!current || !spans(current, center))) {
      // A split can leave the old ID on the other side of an occluding window.
      current = all.find((p) => p.kind === previous.kind && p.owner === previous.owner &&
        Math.abs(p.top - previous.top) <= 2 && spans(p, prevCenter));
      center = prevCenter;
    }
    if (!current && previous.id === -1) this.ignoreShelf = true;
    this.support = current;
    if (!current) {
      if (previous.id !== -1 && !scrolledAway) {
        this.lastSupport = previous;
        this.coyoteMs = 100;
      }
      return;
    }
    this.lastSupport = current;
    this.coyoteMs = 0;
    if (Math.abs(current.top - previous.top) > 400) {
      this.support = undefined;
      return;
    }
    this.x = clamp((center - size / 2) / w);
    this.y = clamp((current.top - b.top - size) / Math.max(1, b.height - b.top - b.dock - size));
  }
  // Aim for a reachable ledge using the shared trajectory integrator.
  hop(b: Bounds, size: number, direction: number, recentIds: readonly number[] = []) {
    const center = this.x * (b.width - size) + size / 2;
    const feet = b.top + size + this.y * (b.height - b.dock - b.top - size);
    const maxRise = maxJumpRise(size);
    const maxDx = maxJumpDx(size);
    const platforms = (b.platforms ?? []).filter((p) => p.axis !== 'y');
    let best = Infinity,
      launchVx = 0,
      launchVy = 0,
      targetId: number | undefined;
    for (const p of platforms) {
      if (this.support && p.id === this.support.id) continue;
      const rise = feet - p.top;
      if (rise > maxRise) continue;
      const margin = Math.min(size * 0.32, (p.right - p.left) / 2);
      const targetX = Math.max(p.left + margin, Math.min(p.right - margin, center + direction * size * 0.85));
      const dx = targetX - center;
      if (Math.abs(dx) > maxDx) continue;
      if (Math.abs(rise) < 16 && Math.abs(dx) < size * 0.4) continue;
      const repeatPenalty = recentIds.includes(p.id) ? size * 2.2 : 0;
      const score = Math.abs(dx) + Math.abs(rise) * 0.55 + (dx * direction < 0 ? size * 0.8 : 0) + repeatPenalty;
      if (score >= best) continue;
      const sol = solveJump(center, feet, p, targetX, b, size, platforms);
      if (!sol) continue;
      launchVx = sol.vx;
      launchVy = sol.vy;
      best = score;
      targetId = p.id;
    }
    if (targetId === undefined) return false;
    this.vy = launchVy;
    this.vx = launchVx;
    this.support = undefined;
    return true;
  }
  // Auto step-up onto a ledge that is <= 20px above the pet's feet in the walking direction.
  stepUp(b: Bounds, size: number, direction: number) {
    if (!this.grounded || !direction) return false;
    const width = Math.max(1, b.width - size);
    const ceiling = b.top + size;
    const floor = b.height - b.dock;
    const height = Math.max(1, floor - ceiling);
    const center = this.x * width + size / 2;
    const ahead = center + Math.sign(direction) * (size * 0.45 + 10);
    const feet = ceiling + this.y * height;
    const ledge = (b.platforms ?? [])
      .filter((p) => {
        if (this.support && p.id === this.support.id) return false;
        const rise = feet - p.top;
        return rise > 2 && rise <= 20 && spans(p, ahead);
      })
      .sort((a, b) => (feet - a.top) - (feet - b.top))[0];
    if (!ledge) return false;
    this.support = ledge;
    this.x = clamp((ahead - size / 2) / width);
    this.y = clamp((ledge.top - ceiling) / height);
    this.vx = 0;
    this.vy = 0;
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
      this.coyoteMs = 0;
      this.lastSupport = undefined;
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
    for (let rest = dt; rest > 0; rest -= SUBSTEP) {
      const step = Math.min(rest, SUBSTEP);
      const startX = center();
      this.x = clamp(this.x + (this.vx * step) / width);
      if ((this.x === 0 && this.vx < 0) || (this.x === 1 && this.vx > 0)) {
        this.contact = -Math.abs(this.vx);
        this.vx *= -0.55;
      }
      if (this.support && (this.vy || !spans(this.support, center()))) this.support = undefined;
      this.vx *= Math.exp(-(this.grounded ? 12 : AIR_DRAG) * step);
      if (this.grounded) continue;
      if (this.coyoteMs > 0) this.coyoteMs = Math.max(0, this.coyoteMs - step * 1000);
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
      const contact = firstContact(platforms, startX, center(), before, after);
      const hit = contact?.platform;
      if (contact) this.x = clamp((contact.x - size / 2) / width);
      if (!hit && after < floor) continue;
      this.y = hit ? (hit.top - ceiling) / height : 1;
      if (this.vy > 140) {
        landed = true;
        this.contact = this.vy;
      }
      // The planner stops on contact. A second ballistic arc can skip a narrow landing.
      this.vy = !hit && this.vy > 280 ? -this.vy * 0.22 : 0;
      if (hit && !this.vy) {
        this.support = hit;
        this.vx = 0;
      }
    }
    return landed;
  }
}
