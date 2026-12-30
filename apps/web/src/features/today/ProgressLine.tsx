import type { Stage } from '@laifos/core';
import { shortDate } from '../schedule/calendar';
import { stageProgress } from './stageProgress';

type Range = Pick<Stage, 'start' | 'end'>;
export function ProgressLine({ range, today, parts, color }: { range: Range; today: string; parts?: Range[]; color?: string }) {
  const p = stageProgress(range, today);
  const total = p.total;
  const steps = total <= 14 ? total : Math.min(28, p.weeks);
  const bars = parts ?? Array.from({ length: steps }, () => range);
  return <span role="progressbar" aria-label="Tiempo transcurrido" aria-valuenow={Math.round(p.percent)}
    className="flex h-2 items-stretch gap-[3px]">
    {bars.map((part, i) => {
      const current = parts ? stageProgress(part, today) : p;
      const fill = parts ? current.percent : Math.max(0, Math.min(100, p.percent * steps - 100 * i));
      return <span key={i} className="origin-left overflow-hidden rounded-sm bg-[var(--bg-inset)]" style={{ flex: current.total }}>
        <span className="block h-full origin-left rounded-sm motion-safe:transition-transform"
          style={{ background: color ?? 'var(--accent)', transform: 'scaleX(' + fill / 100 + ')' }} />
      </span>;
    })}
  </span>;
}

export function StageSummary({ stage, today }: { stage: Range & { title: string }; today: string }) {
  const p = stageProgress(stage, today);
  const label = today < stage.start ? 'Por empezar' : today > stage.end ? 'Terminó'
    : p.total > 14 ? 'Semana ' + p.week + ' de ' + p.weeks : 'Día ' + p.day + ' de ' + p.total;
  return <span className="grid min-w-0 gap-2.5 text-left">
    <span className="flex items-baseline justify-between gap-3">
      <span className="min-w-0 truncate text-base font-semibold tracking-tight">{stage.title || 'Mi etapa'}</span>
      <span className="shrink-0 text-sm font-medium tabular-nums text-[var(--accent)]">{Math.round(p.percent)}%</span>
    </span>
    <ProgressLine range={stage} today={today} />
    <span className="flex flex-wrap justify-between gap-x-2 text-xs tabular-nums text-[var(--ink-soft)]">
      <span>{label}</span><span>{shortDate(stage.start, today)} – {shortDate(stage.end, today)}</span>
    </span>
  </span>;
}
