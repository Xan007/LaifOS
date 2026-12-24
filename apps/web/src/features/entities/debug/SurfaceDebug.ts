import type { PetSurface, RuntimeEngine } from '@laifos/entities';
import type { SurfaceDiagnostics } from '@laifos/platform';

const DEBUG_COLORS: Record<PetSurface['kind'], string> = {
  taskbar: 'oklch(75% 0.14 250 / 0.92)',
  window: 'oklch(74% 0.17 240 / 0.92)',
  laifos_dom: 'oklch(76% 0.17 295 / 0.92)',
  app_block: 'oklch(78% 0.16 305 / 0.92)',
  visual_edge: 'oklch(74% 0.18 145 / 0.94)',
};

const DEBUG_TAGS: Record<PetSurface['kind'], string> = {
  taskbar: 'T',
  window: 'W',
  laifos_dom: 'L',
  app_block: 'U',
  visual_edge: 'V',
};

export function drawDebugPlatforms(
  canvas: HTMLCanvasElement | null,
  surfaces: readonly PetSurface[],
  enabled: boolean,
  diagnostics?: SurfaceDiagnostics | null,
  pets?: Iterable<{ engine: RuntimeEngine }>,
) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const targetW = Math.round(window.innerWidth * dpr);
  const targetH = Math.round(window.innerHeight * dpr);
  if (canvas.width !== targetW) canvas.width = targetW;
  if (canvas.height !== targetH) canvas.height = targetH;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  if (!enabled) return;

  // Keep guide marks outside the detector's sampling bands. Their gaps must
  // exceed both run tolerances even at fractional display scale.
  ctx.save();
  ctx.setLineDash([3, 10]);
  ctx.font = '700 9px ui-monospace, SFMono-Regular, Consolas, monospace';
  ctx.textBaseline = 'bottom';

  let wCount = 0;
  let lCount = 0;
  let uCount = 0;
  let vCount = 0;
  let wallCount = 0;

  for (const s of surfaces) {
    if (s.axis === 'y') {
      wallCount++;
      ctx.save();
      ctx.strokeStyle = 'oklch(78% 0.13 210 / 0.65)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 10]);
      const x = Math.round(s.left) + 6.5;
      ctx.beginPath();
      ctx.moveTo(x, s.top);
      ctx.lineTo(x, s.bottom ?? s.top);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (s.kind === 'window') wCount++;
    else if (s.kind === 'laifos_dom') lCount++;
    else if (s.kind === 'app_block') uCount++;
    else if (s.kind === 'visual_edge') vCount++;

    const color = DEBUG_COLORS[s.kind] ?? 'oklch(75% 0.12 200 / 0.9)';
    const tag = DEBUG_TAGS[s.kind] ?? '?';
    const y = Math.round(s.top * 2) / 2 - 7;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(s.left, y);
    ctx.lineTo(s.right, y);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(tag, Math.max(2, s.left + 2), Math.max(10, y - 2));
  }

  // Draw active navigation targets (yellow) and predicted jump trajectories (white dashed).
  if (pets) {
    for (const { engine } of pets) {
      const plan = engine.debugPlan;
      if (!plan) continue;
      const target = surfaces.find((s) => s.id === plan.targetId);
      if (target && target.axis !== 'y') {
        ctx.strokeStyle = 'oklch(88% 0.18 95 / 0.95)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(target.left, target.top - 7);
        ctx.lineTo(target.right, target.top - 7);
        ctx.stroke();
      }
      const pts = plan.step.points;
      if (pts && pts.length > 1) {
        ctx.save();
        ctx.strokeStyle = 'oklch(96% 0.01 250 / 0.8)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([2, 10]);
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  ctx.restore();
  const timing = diagnostics
    ? `  ${diagnostics.backend || 'GDI'} cap:${diagnostics.captureMs.toFixed(1)}ms roi:${(diagnostics.roiMs ?? 0).toFixed(2)}ms det:${diagnostics.detectMs.toFixed(1)}ms${diagnostics.pauseReason ? ` pause:${diagnostics.pauseReason}` : ''}`
    : '';
  const summary = `W:${wCount}  L:${lCount}  U:${uCount}  V:${vCount}  ROI:${diagnostics?.roiCount ?? 0}  Walls:${wallCount}${timing}`;
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Consolas, monospace';
  const metrics = ctx.measureText(summary);
  const padX = 8;
  const pillW = Math.ceil(metrics.width + padX * 2);
  const pillH = 18;
  const pillX = Math.max(8, window.innerWidth - pillW - 10);
  const pillY = 4;
  ctx.fillStyle = 'oklch(18% 0.01 250 / 0.88)';
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 6);
  ctx.fill();

  ctx.fillStyle = 'oklch(93% 0.01 250)';
  ctx.textBaseline = 'middle';
  ctx.fillText(summary, pillX + padX, pillY + pillH / 2 + 0.5);
}
