export function sampleVelocity(
  point: { lastX: number; lastY: number; vx: number; vy: number; at: number },
  x: number,
  y: number,
  now: number,
) {
  const dt = Math.max(8, now - point.at);
  const blend = 1 - Math.exp(-dt / 30);
  point.vx += (((x - point.lastX) * 1000) / dt - point.vx) * blend;
  point.vy += (((y - point.lastY) * 1000) / dt - point.vy) * blend;
  point.lastX = x;
  point.lastY = y;
  point.at = now;
}
