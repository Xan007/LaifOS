import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  buildQuickSession,
  computeMuscleReadiness,
  computeWeeklyPatternBalance,
  createOptionalStarterLibrary,
  pickNextSession,
} from '@laifos/core';
import { QuickSessionItemRow } from '../src/features/training/QuickSessionItemRow';
import { TrainingRoutineHeader } from '../src/features/training/TrainingRoutineHeader';
import { WorkoutSummaryView } from '../src/features/training/WorkoutSummaryView';
import type { TrainingStore } from '../src/features/training/types';

vi.mock('../src/components/ui/MotionSheet', () => ({
  MotionSheet: ({ children, label }: { children: React.ReactNode; label: string }) => (
    <div role="dialog" aria-label={label}>
      {children}
    </div>
  ),
}));

import { QuickSessionSheet } from '../src/features/training/QuickSessionSheet';
import { TrainingHistorySheet } from '../src/features/training/TrainingHistorySheet';

function makeStore(exercises: ReturnType<typeof createOptionalStarterLibrary>['exercises'], templates: ReturnType<typeof createOptionalStarterLibrary>['templates']): TrainingStore {
  const muscleMap = computeMuscleReadiness([], exercises, []);
  const settings = {
    id: 'training-settings' as const,
    equipment: ['none' as const],
    schedulingMode: 'rotation' as const,
    bodyModel: 'male' as const,
    updatedAt: '2026-12-27T12:00:00.000Z',
  };
  return {
    loading: false,
    loadFailed: false,
    writeFailed: false,
    exercises,
    templates,
    sessions: [],
    feelLogs: [],
    wikiNotes: [],
    timers: [],
    settings,
    muscleMap,
    nextSession: pickNextSession(templates, [], exercises, muscleMap, settings),
    saveExercise: () => {},
    deleteExercise: () => {},
    saveTemplate: () => {},
    deleteTemplate: () => {},
    reorderTemplates: () => {},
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

describe('Sesión libre UI', () => {
  const { exercises, templates } = createOptionalStarterLibrary('2026-12-01T10:00:00.000Z');
  const store = makeStore(exercises, templates);

  it('renders discrete Sesión libre access on TrainingRoutineHeader without competing with Empezar', () => {
    const html = renderToStaticMarkup(
      <TrainingRoutineHeader
        store={store}
        template={templates[0]!}
        isDesktop={false}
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
        onOpenQuickSession={() => {}}
        onOpenGuide={() => {}}
      />,
    );
    expect(html).toContain('Empezar');
    expect(html).toContain('Sesión libre');
    expect(html).toContain('Ajustar hoy');
  });

  it('renders + Registrar button in TrainingHistorySheet header and lists free sessions', () => {
    const free = buildQuickSession({
      id: 'free-ui-1',
      title: 'Pecho improvisado',
      day: 'today',
      items: [
        {
          exerciseId: exercises[0]!.id,
          name: exercises[0]!.name,
          mode: 'reps',
          setsCount: 3,
          repsOrSec: 12,
          detailed: false,
          detailedSets: [],
          isAdHoc: false,
        },
      ],
      exercises,
    });
    const html = renderToStaticMarkup(
      <TrainingHistorySheet
        sessions={[free]}
        onDeleteSession={() => {}}
        onOpenQuickSession={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toContain('Registrar');
    expect(html).toContain('Pecho improvisado');
    expect(html).toContain('3 series');
  });

  it('renders QuickSessionSheet with editable title, Hoy/Ayer/Otra fecha, suggestions strip, feel chips, and disabled empty CTA', () => {
    const html = renderToStaticMarkup(
      <QuickSessionSheet
        exercises={exercises}
        sessions={[]}
        onSave={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toContain('Sesión libre');
    expect(html.match(/<h2>Sesión libre<\/h2>/g)).toHaveLength(1);
    expect(html).not.toContain('aria-label="Título de la sesión"');
    expect(html).toContain('aria-label="Cambiar nombre"');
    expect(html).not.toContain('Árbol vinculado');
    expect(html).toContain('Hoy');
    expect(html).toContain('Ayer');
    expect(html).toContain('Otra fecha');
    expect(html).toContain('data-no-swipe="true"');
    expect(html).toContain('Con energía');
    expect(html).toContain('Bien');
    expect(html).toContain('Cansado');
    expect(html).toContain('Exigido');
    expect(html).toContain('Guardar sesión');
    expect(html).toContain('disabled=""');
  });

  it('renders QuickSessionItemRow in compact mode (series × reps/seg) and detailed mode', () => {
    const compactHtml = renderToStaticMarkup(
      <QuickSessionItemRow
        item={{
          exerciseId: 'ex-pushup',
          name: 'Flexiones normales',
          mode: 'reps',
          setsCount: 3,
          repsOrSec: 12,
          detailed: false,
          detailedSets: [],
          isAdHoc: false,
        }}
        onUpdate={() => {}}
        onRemove={() => {}}
      />,
    );
    expect(compactHtml).toContain('Flexiones normales');
    expect(compactHtml).toContain('series');
    expect(compactHtml).toContain('reps');
    expect(compactHtml).toContain('Detallar series');

    const detailedHoldHtml = renderToStaticMarkup(
      <QuickSessionItemRow
        item={{
          exerciseId: 'adhoc-plank',
          name: 'Plancha con peso',
          mode: 'hold',
          setsCount: 3,
          repsOrSec: 30,
          detailed: true,
          detailedSets: [45, 35, 30],
          isAdHoc: true,
          quickPattern: 'core',
        }}
        onUpdate={() => {}}
        onRemove={() => {}}
      />,
    );
    expect(detailedHoldHtml).toContain('Core');
    expect(detailedHoldHtml).toContain('Serie 1');
    expect(detailedHoldHtml).toContain('Serie 2');
    expect(detailedHoldHtml).toContain('Serie 3');
    expect(detailedHoldHtml).toContain('seg');
    expect(detailedHoldHtml).toContain('Vista compacta');
  });

  it('shows Sesión guardada with Plantar hoja and zero template suggestions for a free session', () => {
    const now = new Date('2026-12-27T18:00:00.000Z');
    const free = buildQuickSession({
      day: 'today',
      items: [
        {
          exerciseId: 'ex-pushup',
          name: 'Flexiones normales',
          mode: 'reps',
          setsCount: 3,
          repsOrSec: 12,
          detailed: false,
          detailedSets: [],
          isAdHoc: false,
        },
      ],
      exercises,
      now,
    });
    const muscleMap = computeMuscleReadiness([free], exercises, [], now);
    const balance = computeWeeklyPatternBalance([free], exercises, now);
    expect(balance.push).toBe(3);

    const html = renderToStaticMarkup(
      <WorkoutSummaryView
        session={free}
        muscleMap={muscleMap}
        linkedHabitLabel="Calistenia"
        suggestions={[]}
        onSaveFeel={() => {}}
        onPlantHabitLeaf={() => {}}
        onDone={() => {}}
      />,
    );
    expect(html).toContain('Sesión guardada');
    expect(html).toContain('Plantar hoja en Calistenia');
    expect(html).not.toContain('Para la próxima');
    expect(html).not.toContain('1 min');
  });
});
