import { useId } from 'react';
import type { Stage, StageKind, StageVisual } from '@laifos/core';
import { shortDate } from '../schedule/calendar';
import { visibleRange } from './stageSchedule';
import { ProgressLine } from './ProgressLine';
import { stageMetrics, stageToneColor, type StageMetrics } from './stageProgress';

export type StagePreviewData = Pick<Stage, 'start' | 'end' | 'title' | 'kind' | 'visual' | 'colorHue' | 'repeat'>;

export const STAGE_VISUAL_OPTIONS: readonly { id: StageVisual; label: string }[] = [
  { id: 'bar', label: 'Barra' },
  { id: 'ring', label: 'Anillo' },
  { id: 'orb', label: 'Esfera' },
  { id: 'dots', label: 'Puntos' },
  { id: 'hourglass', label: 'Reloj' },
  { id: 'flip', label: 'Número' },
];

export const STAGE_TONES: readonly { name: string; hue?: number }[] = [
  { name: 'Tema', hue: undefined },
  { name: 'Arcilla', hue: 24 },
  { name: 'Miel', hue: 65 },
  { name: 'Salvia', hue: 155 },
  { name: 'Cielo', hue: 235 },
  { name: 'Lavanda', hue: 290 },
  { name: 'Rosa', hue: 345 },
];

function dateFooter(stage: StagePreviewData, today: string): string {
  const kind: StageKind = stage.kind ?? 'stage';
  if (kind === 'countdown') return shortDate(stage.end, today);
  return `${shortDate(stage.start, today)} – ${shortDate(stage.end, today)}`;
}

function RingVisual({ stage, metrics, today, tone }: VisualProps) {
  const r = 21;
  const c = 2 * Math.PI * r;
  const ratio = Math.max(0.03, Math.min(1, metrics.percent / 100));
  const offset = c * (1 - ratio);
  const centerLabel = metrics.state === 'today' ? 'Hoy' : metrics.state === 'ended' ? '0' : `${metrics.heroNumber}d`;

  return (
    <span className="flex min-w-0 items-center gap-3.5 text-left">
      <span className="relative grid size-[52px] shrink-0 place-items-center">
        <svg viewBox="0 0 52 52" className="size-full -rotate-90" aria-hidden>
          <circle cx="26" cy="26" r={r} fill="none" stroke="var(--bg-inset)" strokeWidth="4.5" />
          <circle
            cx="26"
            cy="26"
            r={r}
            fill="none"
            stroke={tone}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-500"
          />
        </svg>
        <span className="absolute text-xs font-semibold tabular-nums text-[var(--ink)]">{centerLabel}</span>
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[15px] font-semibold tracking-tight text-[var(--ink)]">
            {stage.title || 'Sin título'}
          </span>
          <span className="shrink-0 text-xs font-medium tabular-nums" style={{ color: tone }}>
            {Math.round(metrics.percent)}%
          </span>
        </span>
        <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-[var(--ink-soft)]">
          <span>{metrics.headline}</span>
          <span className="tabular-nums">{dateFooter(stage, today)}</span>
        </span>
      </span>
    </span>
  );
}

function OrbVisual({ stage, metrics, today, tone }: VisualProps) {
  const clipId = useId();
  const clamped = Math.max(8, Math.min(96, metrics.percent));
  const fillY = 52 - (52 * clamped) / 100;
  const centerLabel = metrics.state === 'today' ? 'Hoy' : metrics.state === 'ended' ? '0' : metrics.heroNumber;

  return (
    <span className="flex min-w-0 items-center gap-3.5 text-left">
      <span className="relative grid size-[54px] shrink-0 place-items-center">
        <svg viewBox="0 0 52 52" className="size-full" aria-hidden>
          <defs>
            <clipPath id={clipId}>
              <circle cx="26" cy="26" r="23.5" />
            </clipPath>
          </defs>
          <circle cx="26" cy="26" r="24" fill="var(--bg-inset)" />
          <g clipPath={`url(#${clipId})`}>
            <g transform={`translate(0, ${fillY})`}>
              <path
                className="stage-orb-wave-back"
                d="M -52 2 Q -39 -2 -26 2 T 0 2 T 26 2 T 52 2 T 78 2 T 104 2 V 60 H -52 Z"
                fill={tone}
                opacity="0.34"
              />
              <path
                className="stage-orb-wave-front"
                d="M -52 4 Q -39 8 -26 4 T 0 4 T 26 4 T 52 4 T 78 4 T 104 4 V 60 H -52 Z"
                fill={tone}
                opacity="0.72"
              />
            </g>
          </g>
          <circle cx="26" cy="26" r="23.5" fill="none" stroke="var(--line)" strokeWidth="1.25" />
        </svg>
        <span className="absolute flex flex-col items-center leading-none">
          <span className="text-sm font-semibold tabular-nums text-[var(--ink)]">{centerLabel}</span>
          {metrics.heroUnit && metrics.state !== 'today' && metrics.state !== 'ended' && (
            <span className="mt-0.5 text-[9px] font-medium text-[var(--ink)] opacity-80">{metrics.heroUnit}</span>
          )}
        </span>
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="truncate text-[15px] font-semibold tracking-tight text-[var(--ink)]">
          {stage.title || 'Sin título'}
        </span>
        <span className="text-xs font-medium" style={{ color: tone }}>{metrics.headline}</span>
        <span className="text-xs tabular-nums text-[var(--ink-soft)]">{dateFooter(stage, today)}</span>
      </span>
    </span>
  );
}

function DotsVisual({ stage, metrics, today, tone }: VisualProps) {
  const count = metrics.total <= 30 ? Math.max(1, metrics.total) : Math.min(28, metrics.weeks);
  const doneCount = metrics.weeks > count ? Math.round(count * metrics.percent / 100) : metrics.total <= 30 ? metrics.day : metrics.week;
  const activeIndex = metrics.state === 'active' || metrics.state === 'today' ? Math.max(0, doneCount - 1) : -1;

  return (
    <span className="grid min-w-0 gap-2 text-left">
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate text-[15px] font-semibold tracking-tight text-[var(--ink)]">
          {stage.title || 'Sin título'}
        </span>
        <span className="shrink-0 text-xs font-medium tabular-nums" style={{ color: tone }}>
          {metrics.headline}
        </span>
      </span>
      <span
        role="progressbar"
        aria-label="Progreso por puntos"
        aria-valuenow={Math.round(metrics.percent)}
        className="flex flex-wrap gap-1.5"
      >
        {Array.from({ length: count }, (_, idx) => {
          const filled = idx < doneCount;
          const isCurrent = idx === activeIndex;
          return (
            <span
              key={idx}
              aria-hidden
              className="size-2.5 rounded-full transition-transform"
              style={{
                background: filled ? tone : 'var(--bg-inset)',
                opacity: filled && !isCurrent ? 0.85 : 1,
                boxShadow: isCurrent ? `0 0 0 2px var(--bg-canvas), 0 0 0 3.5px ${tone}` : undefined,
              }}
            />
          );
        })}
      </span>
      <span className="flex flex-wrap justify-between gap-x-2 text-xs tabular-nums text-[var(--ink-soft)]">
        <span>{metrics.sublabel}</span>
        <span>{dateFooter(stage, today)}</span>
      </span>
    </span>
  );
}

function HourglassVisual({ stage, metrics, today, tone }: VisualProps) {
  const topClipId = useId();
  const botClipId = useId();
  const elapsed = Math.max(0, Math.min(1, metrics.percent / 100));
  const remaining = 1 - elapsed;
  const topHeight = 19 * remaining;
  const topY = 25 - topHeight;
  const bottomHeight = 19 * elapsed;
  const bottomY = 44 - bottomHeight;
  const trickling = metrics.state === 'active' && remaining > 0.02;

  return (
    <span className="flex min-w-0 items-center gap-3.5 text-left">
      <span className="grid size-[48px] shrink-0 place-items-center">
        <svg viewBox="0 0 40 50" className="h-12 w-10" aria-hidden>
          <defs>
            <clipPath id={topClipId}>
              <path d="M11 6 C11 16 18 22 20 25 C22 22 29 16 29 6 Z" />
            </clipPath>
            <clipPath id={botClipId}>
              <path d="M11 44 C11 34 18 28 20 25 C22 28 29 34 29 44 Z" />
            </clipPath>
          </defs>
          <path d="M9 5 H31 M9 45 H31" stroke="var(--ink-soft)" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
          <path
            d="M11 6 C11 16 18 22 20 25 C22 22 29 16 29 6 Z M11 44 C11 34 18 28 20 25 C22 28 29 34 29 44 Z"
            fill="var(--bg-inset)"
            stroke="var(--line)"
            strokeWidth="1.2"
          />
          {topHeight > 0.5 && (
            <rect x="10" y={topY} width="20" height={topHeight + 1} fill={tone} opacity="0.82" clipPath={`url(#${topClipId})`} />
          )}
          {bottomHeight > 0.5 && (
            <rect x="10" y={bottomY} width="20" height={bottomHeight + 1} fill={tone} clipPath={`url(#${botClipId})`} />
          )}
          {trickling && (
            <line
              x1="20"
              y1="25"
              x2="20"
              y2={Math.max(26, bottomY)}
              stroke={tone}
              strokeWidth="1.5"
              strokeDasharray="2 2.5"
              className="stage-sand-stream"
            />
          )}
        </svg>
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[15px] font-semibold tracking-tight text-[var(--ink)]">
            {stage.title || 'Sin título'}
          </span>
          <span className="shrink-0 text-xs tabular-nums text-[var(--ink-soft)]">{dateFooter(stage, today)}</span>
        </span>
        <span className="text-sm font-semibold" style={{ color: tone }}>{metrics.headline}</span>
        <span className="text-xs text-[var(--ink-soft)]">{metrics.sublabel}</span>
      </span>
    </span>
  );
}

function FlipVisual({ stage, metrics, today, tone }: VisualProps) {
  return (
    <span className="grid min-w-0 gap-2 text-left">
      <span className="flex items-end justify-between gap-3">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold tracking-tight text-[var(--ink)]">
            {stage.title || 'Sin título'}
          </span>
          <span className="mt-0.5 block text-xs tabular-nums text-[var(--ink-soft)]">
            {dateFooter(stage, today)}
          </span>
        </span>
        <span className="flex shrink-0 items-baseline gap-1">
          <span
            className="text-[28px] leading-none font-medium tracking-tight tabular-nums"
            style={{ fontFamily: 'var(--font-serif)', color: tone }}
          >
            {metrics.heroNumber}
          </span>
          {metrics.heroUnit && (
            <span className="text-xs font-medium text-[var(--ink-soft)]">{metrics.heroUnit}</span>
          )}
        </span>
      </span>
      <span className="block h-[3px] w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
        <span
          className="block h-full origin-left rounded-full motion-safe:transition-transform"
          style={{ background: tone, transform: `scaleX(${Math.max(0.02, Math.min(1, metrics.percent / 100))})` }}
        />
      </span>
    </span>
  );
}

function BarVisual({ stage, metrics, today, tone }: VisualProps) {
  const isCountdown = stage.kind === 'countdown';
  return (
    <span className="grid min-w-0 gap-2 text-left">
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-[15px] font-semibold tracking-tight text-[var(--ink)]">
          {stage.title || 'Sin título'}
        </span>
        <span className="shrink-0 text-xs font-medium tabular-nums" style={{ color: tone }}>
          {isCountdown || metrics.state !== 'active' ? metrics.headline : `${Math.round(metrics.percent)}%`}
        </span>
      </span>
      <ProgressLine range={stage} today={today} color={tone} />
      <span className="flex flex-wrap justify-between gap-x-2 text-xs tabular-nums text-[var(--ink-soft)]">
        <span>{metrics.sublabel}</span>
        <span>{dateFooter(stage, today)}</span>
      </span>
    </span>
  );
}

interface VisualProps {
  stage: StagePreviewData;
  metrics: StageMetrics;
  today: string;
  tone: string;
}

export function StageItemView({ stage: source, today }: { stage: StagePreviewData; today: string }) {
  const stage = { ...source, ...visibleRange(source, today) };
  const metrics = stageMetrics(stage, today);
  const tone = stageToneColor(stage.colorHue);
  const visual: StageVisual = stage.visual ?? 'bar';
  const props: VisualProps = { stage, metrics, today, tone };

  switch (visual) {
    case 'ring':
      return <RingVisual {...props} />;
    case 'orb':
      return <OrbVisual {...props} />;
    case 'dots':
      return <DotsVisual {...props} />;
    case 'hourglass':
      return <HourglassVisual {...props} />;
    case 'flip':
      return <FlipVisual {...props} />;
    case 'bar':
    default:
      return <BarVisual {...props} />;
  }
}
