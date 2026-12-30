import { solveJump } from './trajectory.ts';
import { clamp, type Body, type Bounds } from './physics.ts';

// The backdrop is climbable everywhere. Coordinates stay relative during a resize.
export class Ascent {
  private elapsed = 0;
  readonly direction: number;
  private constructor(
    private x: number,
    private y: number,
    private endX: number,
    private endY: number,
    private duration: number,
    private ledge?: number,
    private wallId?: number,
  ) {
    this.direction = endX >= x ? 1 : -1;
  }
  static plan(body: Body, b: Bounds, size: number) {
    const width = Math.max(1, b.width - size);
    const height = b.height - b.dock - b.top - size;
    const feet = b.top + size + body.y * height;
    if (height < 120 || body.y * height < size * 1.4) return;
    const targets = (b.platforms ?? []).filter(
      (p) => p.axis !== 'y' && p.top >= b.top + size + 16 && feet - p.top > size * 1.65,
    );
    const centerX = body.x * width + size / 2;
    for (const wall of b.platforms ?? []) {
      if (wall.axis !== 'y' || (wall.bottom ?? wall.top) < feet - size || wall.top > feet - size * 1.65) continue;
      const side = centerX <= wall.left ? -1 : 1;
      const grip = clamp((wall.left + side * size / 2 - size / 2) / width);
      if (Math.abs(grip - body.x) * width > size) continue;
      const ledge = targets.find((p) => Math.abs(p.top - wall.top) <= 4 &&
        (Math.abs(p.left - wall.left) <= 6 || Math.abs(p.right - wall.left) <= 6));
      const endY = clamp((wall.top - b.top - size * 0.15) / height);
      return new Ascent(body.x, body.y, grip, endY, Math.max(1, (body.y - endY) * height / 165),
        ledge?.id, wall.id);
    }
    const high = targets.filter((p) => p.top < b.top + size + height * 0.48);
    const choices = high.length ? high : targets;
    const target =
      choices.length && Math.random() < 0.75
        ? choices[Math.floor(Math.random() * choices.length)]
        : undefined;
    const side = body.x < 0.5 ? 1 : -1;
    const margin = Math.min(0.18, size / width);
    const destination = body.x + side * (0.24 + 0.54 * Math.random());
    let endX = Math.max(margin, Math.min(1 - margin, destination));
    let endY = body.y * (0.07 + Math.random() * 0.25);
    if (target) {
      const center = clamp((target.left + target.right - size) / 2 / width);
      const approach = center > body.x ? 1 : -1;
      endX = clamp(center - approach * Math.min(0.16, (size * 1.25) / width));
      endY = (target.top - b.top - size + size * 0.95) / height;
    }
    const distance = Math.hypot((endX - body.x) * width, (endY - body.y) * height);
    return new Ascent(body.x, body.y, endX, endY, Math.max(1.3, distance / 172), target?.id);
  }
  pull(body: Body, b: Bounds, size: number, dt: number) {
    if (this.wallId !== undefined) {
      const wall = b.platforms?.find((p) => p.axis === 'y' && p.id === this.wallId);
      const gripX = this.endX * (b.width - size);
      const feet = b.top + size + body.y * (b.height - b.top - b.dock - size);
      if (!wall || Math.min(Math.abs(wall.left - gripX), Math.abs(wall.left - gripX - size)) > 6 ||
          (wall.bottom ?? wall.top) < feet - size || wall.top > feet) return false;
    }
    this.elapsed += dt;
    const t = clamp(this.elapsed / this.duration);
    // Alternate short grips with stronger pulls, easing into the final hold.
    const progress = t - (Math.sin(this.elapsed / 0.064) * 0.047) / this.duration;
    const u = clamp(progress);
    const eased = u * u * (3 - 2 * u);
    const approach = this.wallId === undefined ? eased : Math.min(1, u * 5);
    body.x = this.x + (this.endX - this.x) * approach;
    body.y = this.y + (this.endY - this.y) * eased;
    if (this.elapsed < this.duration + 0.34) return true;
    const target = b.platforms?.find((p) => p.id === this.ledge);
    if (target) {
      const center = body.x * (b.width - size) + size / 2;
      const feet = b.top + size + body.y * (b.height - b.top - b.dock - size);
      const jump = solveJump(center, feet, target, center, b, size, b.platforms ?? []);
      if (jump) {
        body.vx = jump.vx;
        body.vy = jump.vy;
        return false;
      }
    }
    body.vx = (body.x > 0.5 ? -1 : 1) * Math.min(340, b.width * 0.6);
    body.vy = -Math.min(300, Math.sqrt(Math.max(0, body.y * (b.height - b.top - b.dock - size)) * 2600));
    return false;
  }
}
