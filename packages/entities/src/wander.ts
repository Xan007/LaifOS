import { Body, clamp, type Bounds } from './physics.ts';
import type { EntityProfile, EntityState } from './schemas.ts';
import { solveJump } from './trajectory.ts';
import { Ascent } from './ascent.ts';
import { chooseDestination, FLOOR_ID, type NavigationPlan } from './navigation.ts';

export class Wander {
  private cursor?: { x: number; y: number; at: number };
  private nextLook = 0;
  private approach = 0;
  private target = 0;
  private routine: EntityState = 'idle';
  private next = 0;
  private turn = 0;
  private edgeSeconds = 0;
  private returning = false;

  jumps = true;
  direction = 1;
  private nextHop = 0;
  private resumeRouteAt = 0;
  private recentPlatforms: number[] = [];
  private ascent?: Ascent;
  private plan?: NavigationPlan;
  private stepIndex = 0;
  private elapsed = 0;
  private delay = Math.random();
  private requested = false;
  constructor(private body: Body) {}
  get climbing() {
    return !!this.ascent;
  }
  get debugPlan() {
    if (!this.plan || this.stepIndex >= this.plan.steps.length) return undefined;
    return {
      targetId: this.plan.targetId,
      step: this.plan.steps[this.stepIndex],
    };
  }
  pointer(x: number, y: number, at: number) {
    this.cursor = { x, y, at };
  }
  stop() {
    this.edgeSeconds = 0;
    this.returning = false;
    this.ascent = undefined;
    this.plan = undefined;
    this.stepIndex = 0;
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
    this.resumeRouteAt = time + 1200;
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
    // Walking back from an edge still counts toward the exploration interval.
    this.elapsed += dt;
    // Give a peek time to finish, then walk clear before planning another jump.
    if (this.body.grounded && !this.ascent && !this.requested && width > 1) {
      const margin = Math.min(0.14, size / width);
      const edgeDistance = Math.min(this.body.x, 1 - this.body.x);
      this.edgeSeconds = edgeDistance < margin ? this.edgeSeconds + dt : 0;
      if (this.edgeSeconds >= 2.4) this.returning = true;
      if (this.returning && edgeDistance < Math.min(0.36, margin + 110 / width)) {
        this.plan = undefined;
        this.direction = this.body.x < 0.5 ? 1 : -1;
        this.body.x = clamp(this.body.x + this.direction * Math.min(dt * 52 / width, 0.5 - edgeDistance));
        this.nextHop = now + 1200;
        this.next = now + 500;
        this.routine = 'idle';
        return 'walk';
      }
      this.returning = false;
    }
    const wait =
      level === 'quiet'
        ? 120 + 40 * this.delay
        : level === 'balanced'
          ? 60 + 40 * this.delay
          : 30 + 25 * this.delay;
    const nearWall = this.elapsed >= wait * 0.35 && b.platforms?.some((p) =>
      p.axis === 'y' && (p.bottom ?? p.top) >= floor - size && p.top <= floor - size * 1.65 &&
      Math.abs(p.left - this.body.x * width - size / 2) <= size);
    if (
      !this.ascent &&
      (this.requested || (this.jumps && (nearWall || this.elapsed >= wait) && idleFor >= 6000)) &&
      this.body.grounded
    ) {
      this.requested = false;
      this.elapsed = 0;
      this.delay = Math.random();
      this.plan = undefined;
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
    if (this.body.support && this.recentPlatforms.at(-1) !== this.body.support.id) {
      this.recentPlatforms.push(this.body.support.id);
      if (this.recentPlatforms.length > 4) this.recentPlatforms.shift();
    }
    if (!this.jumps) this.plan = undefined;
    if (this.plan && now < this.resumeRouteAt) return 'sit';
    const state = this.plan ? 'walk' : this.autonomous(width, floor, size, dt, now, level);
    if (!this.plan && state === 'walk' && this.body.stepUp(b, size, this.direction)) {
      this.routine = 'walk';
      return 'walk';
    }
    if (this.jumps && state === 'walk') {
      const center = this.body.x * width + size / 2;
      if (this.plan && this.stepIndex < this.plan.steps.length) {
        const step = this.plan.steps[this.stepIndex];
        const target = step.to === FLOOR_ID
          ? { id: FLOOR_ID, left: 0, right: b.width, top: b.height - b.dock }
          : b.platforms?.find((p) => p.id === step.to && p.axis !== 'y');
        const support = this.body.support;
        const diff = step.launchX - center;
        if (!target || step.launchX < size / 2 || step.launchX > b.width - size / 2 ||
            (support?.id ?? FLOOR_ID) !== step.from ||
            (support && (step.launchX < support.left || step.launchX > support.right))) {
          this.plan = undefined;
          this.nextHop = now + 500;
          return 'idle';
        }
        if (Math.abs(diff) <= 2) {
          const jump = solveJump(center, floor, target, step.landingX, b, size, b.platforms ?? []);
          if (!jump) {
            this.plan = undefined;
            this.nextHop = now + 500;
            return 'idle';
          }
          this.body.vx = jump.vx;
          this.body.vy = jump.vy;
          this.body.support = undefined;
          this.resumeRouteAt = now + jump.duration * 1000 + 1200;
          this.stepIndex++;
          if (this.stepIndex >= this.plan.steps.length) {
            this.plan = undefined;
            this.stepIndex = 0;
          }
          this.nextHop = now + { quiet: 24000, balanced: 9000, lively: 4800 }[level];
          this.direction = Math.sign(this.body.vx) || this.direction;
          this.routine = 'happy';
          this.next = now + 1800;
          return 'happy';
        }
        this.direction = diff >= 0 ? 1 : -1;
        this.body.x = clamp(this.body.x + (this.direction * Math.min(Math.abs(diff), dt * 62)) / width);
        return 'walk';
      }
      if (now >= this.nextHop) {
        this.nextHop = now + 1000;
        const currentId = this.body.support?.id ?? FLOOR_ID;
        const plan = chooseDestination(currentId, center, b, size, this.recentPlatforms);
        if (plan && plan.steps.length > 0) {
          this.plan = plan;
          this.stepIndex = 0;
          const first = plan.steps[0];
          this.direction = first.launchX >= center ? 1 : -1;
          return 'walk';
        }
        if (this.body.hop(b, size, this.direction, this.recentPlatforms)) {
          this.nextHop = now + { quiet: 26000, balanced: 10500, lively: 6200 }[level];
          this.direction = Math.sign(this.body.vx) || this.direction;
          this.routine = 'happy';
          this.next = now + 2000;
          return 'happy';
        }
      }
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
