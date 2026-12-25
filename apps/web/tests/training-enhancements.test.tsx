import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  computeMuscleReadiness,
  computeWeeklyPatternBalance,
  createMobilityPresetData,
  createOptionalStarterLibrary,
  type WorkoutSession,
} from '@laifos/core';
import { ExerciseProgressChart } from '../src/features/training/ExerciseProgressChart';
import { WeeklyBalanceStrip } from '../src/features/training/WeeklyBalanceStrip';
import { WorkoutSummaryView } from '../src/features/training/WorkoutSummaryView';

const NOW = new Date('2026-12-24T20:00:00.000Z');
const daysAgoIso = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe('Training quiet enhancements UI', () => {
  const { exercises } = createOptionalStarterLibrary(daysAgoIso(30));

  it('renders SVG progress chart when >= 2 sessions exist and single-line summary for 1 session', () => {
    const oneSession: WorkoutSession[] = [
      {
        id: 's1',
        templateName: 'Empuje',
        kind: 'strength',
        startedAt: daysAgoIso(5),
        finishedAt: daysAgoIso(5),
        entries: [{ exerciseId: 'ex-pushup', sets: [{ repsOrSec: 8, completed: true }] }],
        updatedAt: daysAgoIso(5),
      },
    ];
    const singleHtml = renderToStaticMarkup(
      <ExerciseProgressChart exerciseId="ex-pushup" mode="reps" sessions={oneSession} />,
    );
    expect(singleHtml).toContain('Mejor marca');
    expect(singleHtml).not.toContain('<svg');

    const twoSessions: WorkoutSession[] = [
      ...oneSession,
      {
        id: 's2',
        templateName: 'Empuje',
        kind: 'strength',
        startedAt: daysAgoIso(1),
        finishedAt: daysAgoIso(1),
        entries: [{ exerciseId: 'ex-pushup', loadNote: '+5 kg', sets: [{ repsOrSec: 10, completed: true }] }],
        updatedAt: daysAgoIso(1),
      },
    ];
    const chartHtml = renderToStaticMarkup(
      <ExerciseProgressChart exerciseId="ex-pushup" mode="reps" sessions={twoSessions} />,
    );
    expect(chartHtml).toContain('Tu progreso');
    expect(chartHtml).toContain('<svg');
    expect(chartHtml).toContain('+5 kg');
  });

  it('renders WeeklyBalanceStrip only when activity exists in the last 7 days', () => {
    const emptyBalance = computeWeeklyPatternBalance([], exercises, NOW);
    expect(renderToStaticMarkup(<WeeklyBalanceStrip balance={emptyBalance} />)).toBe('');

    const sessions: WorkoutSession[] = [
      {
        id: 's-push',
        templateName: 'Empuje',
        kind: 'strength',
        startedAt: daysAgoIso(1),
        finishedAt: daysAgoIso(1),
        entries: [{ exerciseId: 'ex-pushup', sets: [{ repsOrSec: 10, completed: true }] }],
        updatedAt: daysAgoIso(1),
      },
      {
        id: 's-mob',
        templateName: 'Movilidad completa suave',
        kind: 'mobility',
        startedAt: daysAgoIso(1),
        finishedAt: daysAgoIso(1),
        entries: [],
        updatedAt: daysAgoIso(1),
      },
    ];
    const activeBalance = computeWeeklyPatternBalance(sessions, exercises, NOW);
    const html = renderToStaticMarkup(<WeeklyBalanceStrip balance={activeBalance} />);
    expect(html).toContain('Series en los últimos 7 días');
    expect(html).toContain('Empuje');
    expect(html).toContain('1 sesión de movilidad');
  });

  it('renders serene mobility completion summary without fatigue question', () => {
    const { template } = createMobilityPresetData('mob-full-8', daysAgoIso(1));
    const mobSession: WorkoutSession = {
      id: 's-mob-done',
      templateId: template.id,
      templateName: template.name,
      kind: 'mobility',
      startedAt: daysAgoIso(0.15),
      finishedAt: daysAgoIso(0),
      entries: [],
      updatedAt: daysAgoIso(0),
    };
    const muscleMap = computeMuscleReadiness([mobSession], exercises, [], NOW);
    const html = renderToStaticMarkup(
      <WorkoutSummaryView
        session={mobSession}
        muscleMap={muscleMap}
        onSaveFeel={() => {}}
        onDone={() => {}}
      />,
    );
    expect(html).toContain('Movilidad completada');
    expect(html).not.toContain('¿Cómo te dejó la sesión?');
  });
});
