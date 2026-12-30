import type { Stage, StageKind } from '@laifos/core';

const DAY_MS = 86_400_000;

export function diffDays(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

export function stageProgress({ start, end }: Pick<Stage, 'start' | 'end'>, today: string) {
  const total = diffDays(start, end) + 1;
  const day = Math.min(total, Math.max(0, diffDays(start, today) + 1));
  return { day, total, week: Math.ceil(day / 7), weeks: Math.ceil(total / 7), percent: (100 * day) / total };
}

export type StageState = 'upcoming' | 'active' | 'today' | 'ended';

export interface StageMetrics {
  day: number;
  total: number;
  week: number;
  weeks: number;
  percent: number;
  daysLeft: number;
  daysUntilStart: number;
  state: StageState;
  headline: string;
  sublabel: string;
  heroNumber: string;
  heroUnit: string;
}

export function stageMetrics(
  stage: Pick<Stage, 'start' | 'end'> & { kind?: StageKind },
  today: string,
): StageMetrics {
  const kind: StageKind = stage.kind ?? 'stage';
  const progress = stageProgress(stage, today);
  const daysLeft = diffDays(today, stage.end);
  const daysUntilStart = Math.max(0, diffDays(today, stage.start));

  if (daysLeft < 0) {
    const ago = Math.abs(daysLeft);
    return {
      ...progress,
      daysLeft,
      daysUntilStart: 0,
      state: 'ended',
      headline: kind === 'countdown'
        ? (ago === 1 ? 'Fue ayer' : `Pasó hace ${ago} días`)
        : (ago === 1 ? 'Terminó ayer' : `Terminó hace ${ago} días`),
      sublabel: kind === 'countdown' ? 'Completado' : 'Finalizada',
      heroNumber: 'Fin',
      heroUnit: '',
    };
  }

  if (daysLeft === 0) {
    return {
      ...progress,
      daysLeft: 0,
      daysUntilStart: 0,
      state: 'today',
      headline: kind === 'countdown' ? 'Es hoy' : 'Último día',
      sublabel: kind === 'countdown' ? 'Llegó el día' : `Día ${progress.day} de ${progress.total}`,
      heroNumber: 'Hoy',
      heroUnit: '',
    };
  }

  if (daysUntilStart > 0) {
    return {
      ...progress,
      daysLeft,
      daysUntilStart,
      state: 'upcoming',
      headline: daysUntilStart === 1 ? 'Empieza mañana' : `Empieza en ${daysUntilStart} días`,
      sublabel: kind === 'countdown' ? (daysLeft === 1 ? 'Falta 1 día' : `Faltan ${daysLeft} días`)
        : progress.total === 1 ? '1 día en total' : `${progress.total} días en total`,
      heroNumber: String(daysUntilStart),
      heroUnit: daysUntilStart === 1 ? 'día' : 'días',
    };
  }

  const remainingText = daysLeft === 1 ? 'Mañana' : `Faltan ${daysLeft} días`;
  const stagePeriod = progress.total > 14
    ? `Semana ${progress.week} de ${progress.weeks}`
    : `Día ${progress.day} de ${progress.total}`;

  return {
    ...progress,
    daysLeft,
    daysUntilStart,
    state: 'active',
    headline: remainingText,
    sublabel: kind === 'countdown' ? `${Math.round(progress.percent)}% transcurrido` : stagePeriod,
    heroNumber: String(daysLeft),
    heroUnit: daysLeft === 1 ? 'día' : 'días',
  };
}

export function stageToneColor(colorHue?: number): string {
  return colorHue === undefined ? 'var(--accent)' : `oklch(0.68 0.14 ${colorHue})`;
}
