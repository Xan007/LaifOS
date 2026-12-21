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
  ) {
    this.direction = endX >= x ? 1 : -1;
  }
  static plan(body: Body, b: Bounds, size: number) {
    const width = Math.max(1, b.width - size);
    const height = b.height - b.dock - b.top - size;
    const feet = b.top + size + body.y * height;
    if (height < 120 || body.y * height < size * 1.4) return;
    const targets = (b.platforms ?? []).filter(
      (p) => p.top >= b.top + size + 16 && feet - p.top > size * 1.65,
    );
    const high = targets.filter((p) => p.top < b.top + size + height * 0.48);
    const choices = high.length ? high : targets;
    const target =
      choices.length && Math.random() < 0.75
        ? choices[Math.floor(Math.random() * choices.length)]
        : undefined;
    const side = body.x < 0.5 ? 1 : -1;
    let endX = clamp(body.x + side * (0.24 + 0.54 * Math.random()));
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
    this.elapsed += dt;
    const t = clamp(this.elapsed / this.duration);
    // Alternate short grips with stronger pulls, easing into the final hold.
    const progress = t - (Math.sin(this.elapsed / 0.064) * 0.047) / this.duration;
    const u = clamp(progress);
    const eased = u * u * (3 - 2 * u);
    body.x = this.x + (this.endX - this.x) * eased;
    body.y = this.y + (this.endY - this.y) * eased;
    if (this.elapsed < this.duration + 0.34) return true;
    const target = b.platforms?.find((p) => p.id === this.ledge);
    if (target && body.hop({ ...b, platforms: [target] }, size, this.direction)) return false;
    body.vx = (body.x > 0.5 ? -1 : 1) * Math.min(340, b.width * 0.6);
    body.vy = -Math.min(300, Math.sqrt(Math.max(0, body.y * (b.height - b.top - b.dock - size)) * 2600));
    return false;
  }
}
