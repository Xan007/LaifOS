import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  computeMuscleReadiness,
  createOptionalStarterLibrary,
  pickNextSession,
} from '@laifos/core';
import {
  WorkspaceShellContext,
  createWorkspaceHeaderStore,
} from '../src/components/layout/WorkspaceHeaderContext';
import { TrainingHomeSection } from '../src/features/training/TrainingHomeSection';
import { collectTemplateMuscles } from '../src/features/training/muscleMapHelpers';
import type { TrainingStore } from '../src/features/training/types';

const NOW = '2026-12-27T18:00:00.000Z';

function makeStore(): TrainingStore {
  const { exercises, templates } = createOptionalStarterLibrary(NOW);
  const muscleMap = computeMuscleReadiness([], exercises, [], new Date(NOW));
  const settings = {
    id: 'training-settings' as const,
    equipment: ['none' as const],
    schedulingMode: 'rotation' as const,
    bodyModel: 'male' as const,
    updatedAt: NOW,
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
    nextSession: pickNextSession(templates, [], exercises, muscleMap, settings, new Date(NOW)),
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

describe('TrainingHomeSection desktop 2-column layout', () => {
  it('renders horizontal routine pills, Empezar above exercises, and readiness beside the body map', () => {
    const store = makeStore();
    const selected = store.templates[0]!;
    const firstExerciseName = store.exercises.find((e) => e.id === selected.exercises[0]!.exerciseId)!.name;

    const html = renderToStaticMarkup(
      <WorkspaceShellContext.Provider
        value={{
          isDesktop: true,
          collapsed: false,
          effectiveCollapsed: false,
          immersive: false,
          toggleCollapsed: () => {},
          setTempAutoCollapsed: () => {},
          headerStore: createWorkspaceHeaderStore(),
        }}
      >
        <TrainingHomeSection
          store={store}
          selectedTemplate={selected}
          routineMuscles={collectTemplateMuscles(selected, store.exercises)}
          focusedMuscles={null}
          todayWellbeing="normal"
          todayEquipment={null}
          todayOverrides={{}}
          warmupChecked={false}
          onToggleWarmup={() => {}}
          onOpenWarmup={() => {}}
          onClearTodayEquipment={() => {}}
          desktopSelection={null}
          onClearDesktopMuscle={() => {}}
          onOpenEquipment={() => {}}
          onOpenSwap={() => {}}
          onSelectTemplate={() => {}}
          onStartWorkout={() => {}}
          onOpenGentleDay={() => {}}
          onStartMobilityQuick={() => {}}
          onClearRestDay={() => {}}
          onEditTemplate={() => {}}
          onRequestDeleteTemplate={() => {}}
          onNewTemplate={() => {}}
          onSelectMuscle={() => {}}
          onSaveMuscleFeel={() => {}}
          onOpenHistory={() => {}}
        />
      </WorkspaceShellContext.Provider>,
    );

    expect(html).toContain('aria-orientation="horizontal"');
    expect(html).toContain('lg:grid-cols-');
    expect(html).toContain('tr-context-col');

    const startIdx = html.indexOf('Empezar</button>');
    const firstExIdx = html.indexOf(firstExerciseName);
    const contextIdx = html.indexOf('tr-context-col');
    const readinessIdx = html.indexOf('Frescura muscular estimada');

    expect(startIdx).toBeGreaterThan(-1);
    expect(firstExIdx).toBeGreaterThan(-1);
    expect(startIdx).toBeLessThan(firstExIdx);
    expect(readinessIdx).toBeGreaterThan(contextIdx);
  });
});
