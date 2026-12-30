import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { computeExerciseHistory, type ExerciseMode, type WorkoutSession } from '@laifos/core';

const metrics = [
  { key: 'bestSet', label: 'Mejor serie' },
  { key: 'totalVolume', label: 'Total por sesión' },
] as const;

type Metric = typeof metrics[number]['key'];

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short' });
}

export function ExerciseProgressChart({
  exerciseId, mode, sessions,
}: {
  exerciseId: string;
  mode: ExerciseMode;
  sessions: readonly WorkoutSession[];
}) {
  const gradient = useId();
  const history = useMemo(() => computeExerciseHistory(exerciseId, sessions), [exerciseId, sessions]);
  const [selectedId, setSelectedId] = useState<string>();
  const [metric, setMetric] = useState<Metric>('bestSet');
  const unit = mode === 'hold' ? ' s' : ' reps';
  const { points } = history;
  const first = points[0];
  const last = history.lastSession;
  if (!first || !last) return null;

  const selected = points.find(point => point.sessionId === selectedId) ?? last;
  const index = points.indexOf(selected);
  const previous = points[index - 1];
  const change = previous ? selected[metric] - previous[metric] : 0;
  const peak = Math.max(...points.map(point => point[metric]));
  const path = points.map((point, i) =>
    (i ? 'L' : 'M') + (i + 0.5) * 100 / points.length + ' ' + (96 - 84 * point[metric] / peak),
  ).join(' ');
  const margin = 50 / points.length;

  return (
    <details key={exerciseId} className="space-y-3 border-t border-[var(--line)] tabular-nums">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Tu progreso</summary>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs text-[var(--ink-soft)]">Mejor marca en una serie <strong className="text-[var(--ink)]">{history.bestSet}{unit}</strong></p>
      </div>
      {points.length > 1 && (
        <div role="group" aria-label="Qué comparar" className="inline-flex rounded-full bg-[var(--bg-inset)] p-1">
          {metrics.map(({ key, label }) => (
            <button key={key} type="button" onClick={() => setMetric(key)} aria-pressed={metric === key}
              className="min-h-9 cursor-pointer rounded-full px-3 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--bg-canvas)] aria-pressed:text-[var(--ink)]">
              {label}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite" aria-atomic="true" className="space-y-1 text-xs text-[var(--ink-soft)]">
        <div className="flex items-center justify-between gap-1">
          <div className="flex flex-wrap items-baseline gap-x-3">
          <strong className="text-xl font-medium text-[var(--ink)]">{selected[metric]}{unit}</strong>
          <span>{shortDate(selected.date)}{selected === last && (previous ? ', última sesión' : ', primera sesión')}</span>
          </div>
          {points.length > 1 && (
            <div className="flex shrink-0">
              {([-1, 1] as const).map(step => {
                const point = points[index + step];
                const Icon = step === -1 ? ChevronLeft : ChevronRight;
                return (
                  <button type="button" key={step} disabled={!point} onClick={() => setSelectedId(point?.sessionId)}
                    aria-label={step === -1 ? 'Sesión anterior' : 'Sesión siguiente'}
                    className="grid size-11 cursor-pointer place-items-center rounded-full enabled:hover:bg-[var(--bg-inset)] disabled:opacity-35">
                    <Icon size={18} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {previous && (
          <p>{change === 0 ? 'Igual que el ' + shortDate(previous.date) :
            (change > 0 ? '+' : '') + change + (mode === 'reps' && Math.abs(change) === 1 ? ' rep' : unit) + ' respecto al ' + shortDate(previous.date)}</p>
        )}
        {selected.loadNote && <p className="break-words">Carga de la mejor serie ({selected.loadNote})</p>}
        {previous && previous.loadNote !== selected.loadNote && (
          <p>La carga anotada cambió. Tenlo en cuenta al comparar.</p>
        )}
      </div>
      {points.length > 1 && (
        <div>
          <div className="relative flex h-32 border-b border-[var(--line)]">
            <svg className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                  <stop stopColor="var(--accent)" stopOpacity=".22" />
                  <stop offset="1" stopColor="var(--accent)" stopOpacity=".02" />
                </linearGradient>
              </defs>
              <path d={path + ' L' + (100 - margin) + ' 96 H' + margin + ' Z'} fill={'url(#' + gradient + ')'} />
              <path d={path} stroke="var(--accent)" fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
            {points.map((point, i) => (
              <button key={point.sessionId} type="button" onClick={() => setSelectedId(point.sessionId)}
                aria-pressed={point === selected}
                aria-label={'Sesión ' + (i + 1) + ', ' + shortDate(point.date) + ', ' + point[metric] + unit}
                className="group relative min-w-0! flex-1 cursor-pointer rounded-lg hover:bg-[var(--bg-inset)]/30">
                <span style={{ top: (96 - 84 * point[metric] / peak) + '%' }}
                  className="absolute left-1/2 size-2.5 -translate-1/2 rounded-full border-2 border-[var(--accent)] bg-[var(--bg-canvas)] group-aria-pressed:size-3.5 group-aria-pressed:bg-[var(--accent)]" />
              </button>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-[var(--ink-soft)]">
            <span>{shortDate(first.date)}</span><span>{points.length} sesiones</span><span>{shortDate(last.date)}</span>
          </div>
        </div>
      )}
    </details>
  );
}
