import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createOptionalStarterLibrary, type WorkoutTemplate } from '@laifos/core';
import { nextPendingExercise } from '../src/features/training/trainingSessionHelpers';
import { ActiveWorkoutView } from '../src/features/training/ActiveWorkoutView';
import { RoutineExecutionStylePicker } from '../src/features/training/RoutineExecutionStylePicker';
import { TrainingRoutineHeader } from '../src/features/training/TrainingRoutineHeader';
import type { TrainingStore } from '../src/features/training/types';

const NOW = '2026-12-25T20:00:00.000Z';

function makeStore(template: WorkoutTemplate, exercises: ReturnType<typeof createOptionalStarterLibrary>['exercises']): TrainingStore {
  return {
    loading: false,
    loadFailed: false,
    writeFailed: false,
    exercises,
    templates: [template],
    sessions: [],
    muscleFeels: [],
    wikiNotes: [],
    savedTimers: [],
    settings: {
      id: 'training-settings',
      equipment: ['none'],
      schedulingMode: 'rotation',
      bodyModel: 'male',
      updatedAt: NOW,
    },
    muscleMap: {} as TrainingStore['muscleMap'],
    nextSession: { template, reasonEs: '', whisperEs: null },
    saveExercise: () => {},
    deleteExercise: () => {},
    saveTemplate: () => {},
    deleteTemplate: () => {},
    saveSession: () => {},
    deleteSession: () => {},
    logMuscleFeel: () => {},
    saveWikiNote: () => {},
    deleteWikiNote: () => {},
    saveTimer: () => {},
    deleteTimer: () => {},
    updateSettings: () => {},
    loadOptionalStarterLibrary: () => {},
  };
}

describe('ActiveWorkoutView radical simplification & Uno a uno vs Rotando', () => {
  const { exercises, templates } = createOptionalStarterLibrary(NOW);
  const pushSets: WorkoutTemplate = { ...templates[0]!, executionStyle: 'sets' };
  const pushCircuit: WorkoutTemplate = { ...templates[0]!, executionStyle: 'circuit' };

  it('prunes all redundant controls in Uno a uno mode while keeping clean reps control and primary CTA', () => {
    const html = renderToStaticMarkup(
      <ActiveWorkoutView
        template={pushSets}
        exercises={exercises}
        sessions={[]}
        persistScratchpad={false}
        onComplete={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(html).not.toContain('Uno a uno');
    expect(html).toContain('Serie');
    expect(html).toContain('Ejercicio 1 de');
    expect(html).toContain('Serie hecha');
    expect(html).toContain('aria-label="Más opciones de la sesión"');
    expect(html).not.toContain('aria-label="Modo de ejecución"');
    expect(html).toContain('min-h-14');
    expect(html).toContain('+ Nota');
    expect(html).toContain('Ver series');
    // Pruned clutter must be absent
    expect(html).not.toContain('Objetivo actual');
    expect(html).not.toContain('Restar serie');
    expect(html).not.toContain('Sumar serie');
    expect(html).not.toContain('Marcar serie');
    expect(html).not.toContain('Añadir serie');
  });

  it('shows Vuelta counter, exercise sequence, and contextual next-exercise CTA in Rotando mode', () => {
    const html = renderToStaticMarkup(
      <ActiveWorkoutView
        template={pushCircuit}
        exercises={exercises}
        sessions={[]}
        persistScratchpad={false}
        onComplete={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(html).not.toContain('Uno a uno');
    expect(html).toContain('Vuelta');
    expect(html).toContain('Orden de la vuelta');
    expect(html).toContain('Sigue:');
    expect(html).not.toContain('→');
    expect(html).not.toContain('—');
    expect(html).not.toContain('–');
  });

  it('RoutineExecutionStylePicker explains Uno a uno vs Rotando clearly and shows Vueltas stepper only in Rotando', () => {
    const setsHtml = renderToStaticMarkup(
      <RoutineExecutionStylePicker
        value="sets"
        rounds={3}
        showRoundsStepper
        onChange={() => {}}
        onChangeRounds={() => {}}
      />,
    );
    expect(setsHtml).toContain('Uno a uno');
    expect(setsHtml).toContain('Rotando');
    expect(setsHtml).toContain('Terminas todas las series de un ejercicio antes de pasar al siguiente.');
    expect(setsHtml).not.toContain('Cantidad de vueltas');

    const circuitHtml = renderToStaticMarkup(
      <RoutineExecutionStylePicker
        value="circuit"
        rounds={4}
        showRoundsStepper
        onChange={() => {}}
        onChangeRounds={() => {}}
      />,
    );
    expect(circuitHtml).toContain('Haces 1 serie de cada ejercicio en orden y repites la vuelta.');
    expect(circuitHtml).toContain('Cantidad de vueltas');
    expect(circuitHtml).toContain('>4<');
  });

  it('TrainingRoutineHeader shows "vueltas rotando" chip only for Rotando routines', () => {
    const setsHtml = renderToStaticMarkup(
      <TrainingRoutineHeader
        store={makeStore(pushSets, exercises)}
        template={pushSets}
        isDesktop
        todayWellbeing="normal"
        todayEquipment={null}
        todayOverrides={{}}
        warmupChecked={false}
        onToggleWarmup={() => {}}
        onOpenWarmup={() => {}}
        onClearTodayEquipment={() => {}}
        onOpenEquipment={() => {}}
        onOpenSwap={() => {}}
        onStartWorkout={() => {}}
        onOpenGentleDay={() => {}}
        onStartMobilityQuick={() => {}}
        onClearRestDay={() => {}}
        onEditTemplate={() => {}}
        onRequestDeleteTemplate={() => {}}
        onOpenTimerSetup={() => {}}
      />,
    );
    expect(setsHtml).not.toContain('vueltas');

    const circuitHtml = renderToStaticMarkup(
      <TrainingRoutineHeader
        store={makeStore(pushCircuit, exercises)}
        template={pushCircuit}
        isDesktop
        todayWellbeing="normal"
        todayEquipment={null}
        todayOverrides={{}}
        warmupChecked={false}
        onToggleWarmup={() => {}}
        onOpenWarmup={() => {}}
        onClearTodayEquipment={() => {}}
        onOpenEquipment={() => {}}
        onOpenSwap={() => {}}
        onStartWorkout={() => {}}
        onOpenGentleDay={() => {}}
        onStartMobilityQuick={() => {}}
        onClearRestDay={() => {}}
        onEditTemplate={() => {}}
        onRequestDeleteTemplate={() => {}}
        onOpenTimerSetup={() => {}}
      />,
    );
    expect(circuitHtml).toContain('vueltas');
  });
});

it('rests on the current exercise, skips finished ones and wraps to unfinished sets', () => {
  const done = { sets: [{ completed: true }] };
  const pending = { sets: [{ completed: false }] };
  expect(nextPendingExercise([pending, done, pending], 0)).toBe(0);
  expect(nextPendingExercise([done, done, pending], 0)).toBe(2);
  expect(nextPendingExercise([pending, done, done], 2)).toBe(0);
  expect(nextPendingExercise([done, done], 1)).toBe(-1);
});
