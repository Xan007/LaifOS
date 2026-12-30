import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  createOptionalStarterLibrary,
  linkExerciseWithNext,
  type TimerPhase,
} from '@laifos/core';
import { RollingNumber } from '../src/components/ui/RollingNumber';
import { ActiveExerciseSets } from '../src/features/training/ActiveExerciseSets';
import { GentleDayOptions } from '../src/features/training/GentleDaySheet';
import { TrainingExercisePreviewList } from '../src/features/training/TrainingExercisePreviewList';
import { WorkoutRingClock } from '../src/features/training/WorkoutRingClock';

describe('Entreno simplification & clock precision', () => {
  it('renders RollingNumber digits inside strict overflow-hidden cells with static colon', () => {
    const html = renderToStaticMarkup(<RollingNumber value="00:05" />);
    expect(html).toContain('overflow-hidden');
    expect(html).toContain('h-[1em]');
    expect(html).toContain(':');
  });

  it('shows Prepárate and movement title prominently during prep phase in WorkoutRingClock', () => {
    const phase: TimerPhase = {
      index: 0,
      kind: 'prep',
      label: 'Círculos de muñecas',
      durationSec: 5,
      round: 1,
      totalRounds: 5,
      cycle: 1,
      totalCycles: 1,
    };
    const html = renderToStaticMarkup(
      <WorkoutRingClock phase={phase} displayMs={5000} progress={0} countdownTick={null} />,
    );
    expect(html).toContain('Prepárate');
    expect(html).toContain('Círculos de muñecas');
    expect(html).toContain('00:05');
  });

  it('renders exercise preview list with silent superset grouping line only when grouped', () => {
    const { exercises, templates } = createOptionalStarterLibrary('2026-12-20T00:00:00.000Z');
    const tpl = templates[0]!;

    const plainHtml = renderToStaticMarkup(
      <TrainingExercisePreviewList template={tpl} exercises={exercises} todayOverrides={{}} />,
    );
    expect(plainHtml).not.toContain('En pareja');
    expect(plainHtml).not.toContain('Circuito');

    if (tpl.exercises.length >= 2) {
      const groupedTpl = { ...tpl, exercises: linkExerciseWithNext(tpl.exercises, 0, 'g-test') };
      const groupedHtml = renderToStaticMarkup(
        <TrainingExercisePreviewList template={groupedTpl} exercises={exercises} todayOverrides={{}} />,
      );
      expect(groupedHtml).toContain('En pareja');
      expect(groupedHtml).toContain('border-l-2');
    }
  });

  it('renders GentleDayOptions with the 3 one-tap gentle options', () => {
    const html = renderToStaticMarkup(
      <GentleDayOptions
        onLightSession={() => {}}
        onMobility={() => {}}
        onRestDay={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toContain('Versión corta (10 min)');
    expect(html).toContain('Movilidad (6 min)');
    expect(html).toContain('Descansar hoy');
  });

  it('truncates TrainingExercisePreviewList to 5 items on mobile and offers expand link', () => {
    const { exercises, templates } = createOptionalStarterLibrary('2026-12-20T00:00:00.000Z');
    const longTpl = {
      ...templates[0]!,
      exercises: exercises.slice(0, 6).map((ex) => ({
        exerciseId: ex.id,
        targetSets: 3,
        targetRepsOrSec: 10,
        restSeconds: 90,
      })),
    };
    const mobileHtml = renderToStaticMarkup(
      <TrainingExercisePreviewList template={longTpl} exercises={exercises} todayOverrides={{}} isDesktop={false} />,
    );
    expect(mobileHtml).toContain('Ver los 6 ejercicios');
  });

  it('renders 1 focused set control by default in ActiveExerciseSets and shows optional effort chips when last set is done', () => {
    const { exercises } = createOptionalStarterLibrary('2026-12-20T00:00:00.000Z');
    const ex = exercises[0]!;
    const pendingHtml = renderToStaticMarkup(
      <ActiveExerciseSets
        exerciseId={ex.id}
        exercise={ex}
        targetRepsOrSec={10}
        activeSetIdx={0}
        showAllSets={false}
        onToggleShowAllSets={() => {}}
        sets={[
          { repsOrSec: 10, completed: false },
          { repsOrSec: 10, completed: false },
          { repsOrSec: 10, completed: false },
        ]}
        sessions={[]}
        holdState={null}
        loadNote=""
        exerciseNote=""
        onChangeLoadNote={() => {}}
        onChangeExerciseNote={() => {}}
        onChangeEffort={() => {}}
        onToggleHold={() => {}}
        onAdjustSet={() => {}}
        onToggleSetDone={() => {}}
      />,
    );
    expect(pendingHtml).toContain('reps');
    expect(pendingHtml).toContain('Ver series');
    expect(pendingHtml).toContain('+ Nota');
    expect(pendingHtml).not.toContain('Objetivo actual');
    expect(pendingHtml).not.toContain('Marcar serie');
    expect(pendingHtml).not.toContain('¿Cómo la sentiste?');

    const doneHtml = renderToStaticMarkup(
      <ActiveExerciseSets
        exerciseId={ex.id}
        exercise={ex}
        targetRepsOrSec={10}
        activeSetIdx={1}
        showAllSets={false}
        onToggleShowAllSets={() => {}}
        sets={[
          { repsOrSec: 10, completed: true },
          { repsOrSec: 10, completed: true },
        ]}
        sessions={[]}
        holdState={null}
        loadNote=""
        exerciseNote=""
        effort="target"
        onChangeLoadNote={() => {}}
        onChangeExerciseNote={() => {}}
        onChangeEffort={() => {}}
        onToggleHold={() => {}}
        onAdjustSet={() => {}}
        onToggleSetDone={() => {}}
      />,
    );
    expect(doneHtml).toContain('¿Cómo la sentiste?');
    expect(doneHtml).toContain('Sobrado');
    expect(doneHtml).toContain('En punto');
    expect(doneHtml).toContain('Al límite');
  });
});
