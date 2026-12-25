import { useId, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { computeExerciseHistory, type ExerciseMode, type WorkoutSession } from '@laifos/core';
import { EASE_EDITORIAL } from '../../lib/motion';

const VIEW_W = 560;
const VIEW_H = 112;
const PAD_X = 12;
const PAD_TOP = 14;
const PAD_BOTTOM = 16;

function formatShortDateEs(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

function buildSmoothPath(coords: ReadonlyArray<{ x: number; y: number }>): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0]!.x} ${coords[0]!.y}`;
  let d = `M ${coords[0]!.x.toFixed(1)} ${coords[0]!.y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[Math.max(0, i - 1)]!;
    const p1 = coords[i]!;
    const p2 = coords[i + 1]!;
    const p3 = coords[Math.min(coords.length - 1, i + 2)]!;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function ExerciseProgressChart({
  exerciseId,
  mode,
  sessions,
}: {
  exerciseId: string;
  mode: ExerciseMode;
  sessions: readonly WorkoutSession[];
}) {
  const reduced = useReducedMotion();
  const gradId = useId();
  const history = useMemo(() => computeExerciseHistory(exerciseId, sessions), [exerciseId, sessions]);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const unit = mode === 'hold' ? ' s' : ' reps';
  const points = history.points;

  if (points.length === 0) return null;

  if (points.length === 1) {
    const only = points[0]!;
    return (
      <section aria-label="Tu progreso" className="border-t border-[var(--line)] pt-4">
        <p className="text-xs text-[var(--ink-soft)] tabular-nums">
          Mejor marca:{' '}
          <span className="font-medium text-[var(--ink)]">
            {only.bestSet}
            {unit}
          </span>
          {only.loadNote ? ` (${only.loadNote})` : ''}, {formatShortDateEs(only.date)}
        </p>
      </section>
    );
  }

  const values = points.map((p) => p.bestSet);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1, maxVal - minVal);
  const plotW = VIEW_W - PAD_X * 2;
  const plotH = VIEW_H - PAD_TOP - PAD_BOTTOM;

  const coords = points.map((pt, i) => {
    const ratioX = points.length > 1 ? i / (points.length - 1) : 0.5;
    const ratioY = maxVal === minVal ? 0.5 : (pt.bestSet - minVal) / span;
    return {
      x: PAD_X + ratioX * plotW,
      y: PAD_TOP + (1 - ratioY) * plotH,
      pt,
    };
  });

  const linePath = buildSmoothPath(coords);
  const first = coords[0]!;
  const last = coords[coords.length - 1]!;
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${(VIEW_H - PAD_BOTTOM + 6).toFixed(1)} L ${first.x.toFixed(1)} ${(VIEW_H - PAD_BOTTOM + 6).toFixed(1)} Z`;

  const selected = activeIdx !== null ? coords[activeIdx] ?? null : null;
  const lastPoint = history.lastSession;

  return (
    <section aria-label="Tu progreso" className="space-y-3 border-t border-[var(--line)] pt-5">
      <div className="flex min-h-5 items-baseline justify-between gap-3">
        <h3 className="text-xs font-medium text-[var(--ink-soft)]">Tu progreso</h3>
        <span className="text-xs tabular-nums text-[var(--ink)]" aria-live="polite">
          {selected
            ? `${selected.pt.bestSet}${unit}${selected.pt.loadNote ? `, ${selected.pt.loadNote}` : ''}, ${formatShortDateEs(selected.pt.date)}`
            : ''}
        </span>
      </div>

      <div className="relative h-28 w-full select-none">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="h-full w-full overflow-visible"
          role="img"
          aria-label={`Progreso de ${points.length} sesiones, mejor marca ${history.bestSet}${unit}`}
          onPointerLeave={() => setActiveIdx(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          <line
            x1={PAD_X}
            x2={VIEW_W - PAD_X}
            y1={VIEW_H - PAD_BOTTOM + 6}
            y2={VIEW_H - PAD_BOTTOM + 6}
            stroke="var(--line)"
            strokeWidth="1"
          />

          <motion.path
            d={areaPath}
            fill={`url(#${gradId})`}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
          />

          <motion.path
            d={linePath}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduced ? false : { pathLength: 0, opacity: 0.4 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.45, ease: EASE_EDITORIAL }}
          />

          {coords.map((c, idx) => {
            const isActive = activeIdx === idx;
            return (
              <g key={c.pt.sessionId}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={14}
                  fill="transparent"
                  className="cursor-pointer"
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') setActiveIdx(idx);
                  }}
                  onClick={() => setActiveIdx((prev) => (prev === idx ? null : idx))}
                />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isActive ? 4.5 : 3}
                  fill={isActive ? 'var(--accent)' : 'var(--bg-canvas)'}
                  stroke="var(--accent)"
                  strokeWidth={isActive ? 2.2 : 1.8}
                  className="pointer-events-none transition-all duration-150"
                />
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums text-[var(--ink-soft)]">
        <span>
          Mejor marca:{' '}
          <strong className="font-medium text-[var(--ink)]">
            {history.bestSet}
            {unit}
          </strong>
        </span>
        {lastPoint && (
          <span>
            Última sesión:{' '}
            <strong className="font-medium text-[var(--ink)]">
              {lastPoint.bestSet}
              {unit}
            </strong>
            {lastPoint.loadNote ? ` (${lastPoint.loadNote})` : ''}, {formatShortDateEs(lastPoint.date)}
          </span>
        )}
      </div>
    </section>
  );
}
