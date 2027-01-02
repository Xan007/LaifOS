// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  buildQuickSession,
  computeMuscleReadiness,
  getWeekBounds,
  type CalisthenicsExercise,
} from '@laifos/core';
import { WeeklyQuotaStrip } from '../src/features/habits/WeeklyQuotaStrip';
import { HabitRow } from '../src/features/habits/HabitRow';
import { buildLinkedTrainingHabitBridge } from '../src/features/habits/linkedTrainingBridge';
import { WorkoutSummaryView } from '../src/features/training/WorkoutSummaryView';
import { PastDatePicker } from '../src/components/ui/PastDatePicker';
import { local, civil } from '../src/features/schedule/calendar';
import type { Habit } from '../src/features/habits/types';

const SAMPLE_EX: CalisthenicsExercise = {
  id: 'ex-pullup',
  name: 'Dominadas',
  pattern: 'pull_v',
  mode: 'reps',
  equipment: 'pullup_bar',
  primaryMuscles: ['upper-back', 'biceps'],
  secondaryMuscles: ['forearm'],
  mediaLinks: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  const today = civil();
  const bounds = getWeekBounds(today);
  return {
    id: 'h-calistenia',
    label: 'Calistenia',
    kind: 'positive',
    rhythm: 'free',
    days: [],
    weeklyTarget: 3,
    linkedTraining: { mode: 'any' },
    pinnedInHoy: true,
    paused: false,
    log: {
      [local(bounds.weekStart).toDateString()]: ['pos'],
    },
    ...overrides,
  };
}

describe('Trees & Training redesign integration', () => {
  it('renders PastDatePicker with Hoy, Ayer, and Otra fecha without native date inputs', () => {
    const html = renderToStaticMarkup(
      <PastDatePicker value="2026-12-15" onChange={() => {}} max="2026-12-20" />,
    );
    expect(html).toContain('Hoy');
    expect(html).toContain('Ayer');
    expect(html).toContain('15 dic');
    expect(html).not.toContain('type="date"');
    expect(html).not.toContain('<select');
  });

  it('renders WeeklyQuotaStrip with progress, warm alert, and pause-week control', () => {
    const habit = makeHabit({ weeklyTarget: 3 });
    const html = renderToStaticMarkup(
      <WeeklyQuotaStrip
        quota={{
          target: 3,
          completed: 2,
          full: 1,
          minimal: 1,
          remaining: 1,
          met: false,
          isWeekPaused: false,
          atRisk: true,
          warningEs: 'Falta 1 hoja antes del domingo para proteger tu árbol',
          labelEs: '2 de 3 esta semana',
          shortLabelEs: '2/3 esta semana',
          weekStart: '2026-12-14',
          weekEnd: '2026-12-20',
          daysLeft: 2,
          weekDates: ['2026-12-14', '2026-12-16'],
          burnedCount: 0,
          latestBurn: null,
        }}
        onChangeTarget={() => {}}
        onTogglePauseWeek={() => {}}
      />,
    );
    expect(html).toContain('2 de 3 esta semana');
    expect(html).toContain('Falta 1 hoja antes del domingo para proteger tu árbol');
    expect(html).toContain('Pausar esta semana');
    expect(habit.label).toBe('Calistenia');
  });

  it('renders streamlined HabitRow without <details> accordions and with Entreno bridge', () => {
    const habit = makeHabit();
    const html = renderToStaticMarkup(
      <HabitRow
        habit={habit}
        onEdit={() => {}}
        onPin={() => {}}
        onGoToTraining={() => {}}
        record={() => {}}
        update={() => {}}
      />,
    );
    expect(html).not.toContain('<details');
    expect(html).toContain('Conectado con Entreno');
    expect(html).toContain('Entrenar hoy');
    expect(html).toContain('Otro día');
    expect(html).toContain('Raíces');
    expect(html).toContain('Historial');
  });

  it('auto-plants full leaf for strength and minimal leaf for gentle workouts without duplicating', () => {
    const exercises = [SAMPLE_EX];
    const onRecord = vi.fn();
    const habit = makeHabit({ log: {} });
    const bridge = buildLinkedTrainingHabitBridge({
      activeHabits: [habit],
      onRecord,
    });
    expect(bridge).toBeDefined();

    const session = buildQuickSession({
      title: 'Tirón rápido',
      date: '2026-12-17',
      items: [
        {
          exerciseId: SAMPLE_EX.id,
          name: SAMPLE_EX.name,
          mode: 'reps',
          setsCount: 3,
          repsOrSec: 8,
          detailed: false,
          detailedSets: [],
          isAdHoc: false,
        },
      ],
      exercises,
      now: new Date(2026, 11, 18, 12, 0, 0),
    });

    const first = bridge!.onAutoPlant!(session, { gentle: false });
    expect(first?.leafKind).toBe('full');
    expect(first?.alreadyHadLeaf).toBe(false);
    expect(first?.date).toBe('2026-12-17');
    expect(onRecord).toHaveBeenCalledWith('h-calistenia', local('2026-12-17').toDateString(), 'pos');

    // Gentle workout plants minimal leaf
    const gentleRecord = vi.fn();
    const gentleBridge = buildLinkedTrainingHabitBridge({
      activeHabits: [makeHabit({ log: {} })],
      onRecord: gentleRecord,
    });
    const gentleRes = gentleBridge!.onAutoPlant!(session, { gentle: true });
    expect(gentleRes?.leafKind).toBe('minimal');
    expect(gentleRecord).toHaveBeenCalledWith('h-calistenia', local('2026-12-17').toDateString(), 'minimal');

    // Already existing leaf on that date does NOT duplicate
    const dupRecord = vi.fn();
    const dupBridge = buildLinkedTrainingHabitBridge({
      activeHabits: [makeHabit({ log: { [local('2026-12-17').toDateString()]: ['pos'] } })],
      onRecord: dupRecord,
    });
    const dupRes = dupBridge!.onAutoPlant!(session);
    expect(dupRes?.alreadyHadLeaf).toBe(true);
    expect(dupRecord).not.toHaveBeenCalled();

    // Summary renders automatic confirmation strip with adjust & undo
    const summaryHtml = renderToStaticMarkup(
      <WorkoutSummaryView
        session={session}
        muscleMap={computeMuscleReadiness([session], exercises, [])}
        autoPlantedLeaf={first}
        onAdjustPlantedLeaf={() => {}}
        onSaveFeel={() => {}}
        onDone={() => {}}
      />,
    );
    expect(summaryHtml).toContain('Hoja completa plantada en Calistenia');
    expect(summaryHtml).toContain('Cambiar a mínima');
    expect(summaryHtml).toContain('Deshacer');
  });
});
