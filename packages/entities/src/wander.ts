import { Body, clamp, type Bounds } from './physics.ts';
import type { EntityProfile, EntityState } from './schemas.ts';
import { Ascent } from './ascent.ts';

export class Wander {
  private cursor?: { x: number; y: number; at: number };
  private nextLook = 0;
  private approach = 0;
  private target = 0;
  private routine: EntityState = 'idle';
  private next = 0;
  private turn = 0;

  jumps = true;
  direction = 1;
  private nextHop = 0;
  private ascent?: Ascent;
  private elapsed = 0;
  private delay = Math.random();
  private requested = false;
  constructor(private body: Body) {}
  get climbing() {
    return !!this.ascent;
  }
  pointer(x: number, y: number, at: number) {
    this.cursor = { x, y, at };
  }
  stop() {
    this.ascent = undefined;
    this.requested = false;
    this.elapsed = 0;
  }
  release(time: number) {
    this.stop();
    this.next = time + 1600;
    this.routine = 'idle';
    this.approach = 0;
  }
  land(time: number) {
    this.routine = 'sit';
    this.next = time + 2100;
  }
  climb() {
    this.requested = true;
  }
  step(
    now: number,
    dt: number,
    b: Bounds,
    size: number,
    level: EntityProfile['autonomyLevel'],
    idleFor: number,
  ): EntityState {
    const width = Math.max(1, b.width - size);
    const floor = this.body.support?.top ?? b.height - b.dock;
    this.elapsed += dt;
    const wait =
      level === 'quiet'
        ? 120 + 40 * this.delay
        : level === 'balanced'
          ? 60 + 40 * this.delay
          : 30 + 25 * this.delay;
    if (
      !this.ascent &&
      (this.requested || (this.jumps && this.elapsed >= wait && idleFor >= 6000)) &&
      this.body.grounded
    ) {
      this.requested = false;
      this.elapsed = 0;
      this.delay = Math.random();
      this.ascent = Ascent.plan(this.body, b, size);
      if (this.ascent) {
        this.direction = this.ascent.direction;
        this.body.support = undefined;
        this.body.vx = 0;
      }
    }
    if (this.ascent) {
      if (this.ascent.pull(this.body, b, size, dt)) return 'walk';
      this.ascent = undefined;
      this.elapsed = 0;
      this.direction = Math.sign(this.body.vx) || this.direction;
      this.routine = 'happy';
      this.next = now + 1500;
      return 'happy';
    }
    if (!this.body.grounded) return this.routine === 'happy' ? 'happy' : 'idle';
    const state = this.autonomous(width, floor, size, dt, now, level);
    if (this.jumps && state === 'walk' && now >= this.nextHop && this.body.hop(b, size, this.direction)) {
      this.nextHop = now + { quiet: 26000, balanced: 10500, lively: 6200 }[level];
      this.direction = Math.sign(this.body.vx) || this.direction;
      this.routine = 'happy';
      this.next = now + 2000;
      return 'happy';
    }
    return state;
  }
  private autonomous(
    width: number,
    floor: number,
    size: number,
    dt: number,
    now: number,
    level: EntityProfile['autonomyLevel'],
  ): EntityState {
    const pace = { quiet: 2, balanced: 1, lively: 0.65 }[level];

    const c = this.cursor;
    if (
      c &&
      now > this.nextLook &&
      now - c.at > 600 &&
      now - c.at < 2000 &&
      Math.hypot(c.x - this.body.x * width - size / 2, c.y - floor + size / 2) < 185
    ) {
      this.direction = c.x > this.body.x * width + size / 2 ? 1 : -1;
      this.target = c.x - size / 2 - this.direction * (size + 22);
      this.approach = now + 1300;
      this.nextLook = now + 11000 * pace;
      this.routine = 'curious';
      this.next = now + 2100;
    }
    if (now >= this.next) {
      const actions: EntityState[] = ['walk', 'curious', 'walk', 'sit', 'happy', 'walk', 'wave'];
      this.routine = actions[this.turn++ % actions.length];
      this.direction = this.body.x < 0.12 ? 1 : this.body.x > 0.88 ? -1 : Math.random() < 0.5 ? -1 : 1;
      this.next =
        now + (this.routine === 'walk' ? 1400 + Math.random() * 3900 : (2200 + Math.random() * 3000) * pace);
      if (this.jumps && this.routine === 'happy') this.body.vy = -320;
    }
    if (
      this.routine === 'curious' &&
      now < this.approach &&
      this.direction * (this.target - this.body.x * width) > 2
    ) {
      this.body.x = clamp(this.body.x + (this.direction * dt * 35) / width);
      return 'walk';
    }
    if (this.routine === 'curious' && now > this.approach && now > this.next - 1200)
      this.direction = this.body.x > 0.5 ? -1 : 1;
    if (this.routine === 'walk') {
      this.body.x = clamp(this.body.x + (this.direction * dt * 48) / width);
      if (this.body.x === 0 || this.body.x === 1) {
        this.direction *= -1;
        this.next = now + 2200;
        this.routine = 'peek';
      }
    }
    return this.routine;
  }
}
