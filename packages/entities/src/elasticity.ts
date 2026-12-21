import type { Body } from './physics.ts';
import type { EntityProfile } from './schemas.ts';

class Spring {
  value = 0;
  speed = 0;
  step(target: number, dt: number, frequency: number, damping: number) {
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.speed += ((target - this.value) * frequency - damping * this.speed) * frequency * h;
      this.value += this.speed * h;
    }
    // Pointer velocity decays exponentially, so the target need not reach exact zero.
    if (Math.abs(target) + Math.abs(this.value) + Math.abs(this.speed) < 0.0004) this.reset();
    return this.value;
  }
  reset() {
    this.value = this.speed = 0;
  }
}

// Stretch along the gesture, keeping the drawing's area and hit target stable.
export class Elasticity {
  private axis = new Spring();
  private diagonal = new Spring();
  private sway = new Spring();
  private squash = new Spring();
  private vx = 0;
  private vy = 0;

  pull(x: number, y: number) {
    this.vx = x;
    this.vy = y;
  }
  step(dt: number, body: Body, held: boolean, material: EntityProfile['elasticity'], reduced: boolean) {
    if (reduced) {
      this.pull(0, 0);
      this.axis.reset();
      this.diagonal.reset();
      this.sway.reset();
      this.squash.reset();
      return '';
    }
    const soft = material === 'soft';
    const strength = soft ? 0.32 : material === 'light' ? 0.19 : 0.15;
    const frequency = soft ? 26 : 34;
    const damping = soft ? 0.93 : 1.15;
    const vx = held ? this.vx : body.vx;
    const vy = held ? this.vy : body.vy;
    this.vx *= Math.exp(-dt * 15);
    this.vy *= Math.exp(-dt * 15);
    const speed = Math.hypot(vx, vy);
    const amount = strength * Math.min(1, speed / 950) * (held ? 1 : body.grounded ? 0 : 0.58);
    const norm = Math.max(1, speed * speed);
    const axis = this.axis.step((amount * (vx * vx - vy * vy)) / norm, dt, frequency, damping);
    const diagonal = this.diagonal.step((amount * 2 * vx * vy) / norm, dt, frequency, damping);
    const angle = this.sway.step(
      held ? Math.max(-1, Math.min(1, vx / 800)) * (soft ? 12 : 19) : 0,
      dt,
      21,
      1,
    );
    if (body.contact) {
      const impact = Math.max(-1, Math.min(1, body.contact / 940));
      this.squash.speed = impact * strength * frequency * 1.95;
      this.axis.reset();
      this.diagonal.reset();
    }
    const compression = this.squash.step(0, dt, frequency, damping);
    if (!axis && !diagonal && !angle && !compression) return '';
    const k = Math.sqrt(1 + axis * axis + diagonal * diagonal);
    const scale = Math.exp(compression);
    return (
      'scale(' +
      scale +
      ',' +
      1 / scale +
      ') translateY(-42%) rotate(' +
      angle +
      'deg) matrix(' +
      [k + axis, diagonal, diagonal, k - axis, 0, 0].join(',') +
      ') translateY(42%) '
    );
  }
}
