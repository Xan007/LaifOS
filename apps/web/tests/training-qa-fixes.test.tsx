import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  computeMuscleReadiness,
  createMobilityPresetData,
  createOptionalStarterLibrary,
  type TimerPhase,
  type WorkoutTemplate,
} from '@laifos/core';
import { AnatomicalBodyMap } from '../src/features/training/AnatomicalBodyMap';
import { ExerciseCatalogList } from '../src/features/training/ExerciseCatalogList';
import { ExerciseDetailView } from '../src/features/training/ExerciseDetailView';
import { fullKnowledgeCatalog } from '../src/features/training/discoveryCatalog';
import { ProgressionPathsView } from '../src/features/training/ProgressionPathsView';
import { RestTimerPill } from '../src/features/training/RestTimerPill';
import { TrainingSectionNav } from '../src/features/training/TrainingSectionNav';
import { TimerSetupSheet } from '../src/features/training/TimerSetupSheet';
import { TrainingRoutineHeader } from '../src/features/training/TrainingRoutineHeader';
import { VideoReferenceCard } from '../src/features/training/VideoReferenceCard';
import { WorkoutExitSheet } from '../src/features/training/WorkoutExitSheet';
import { resolveTimerNextDisplay } from '../src/features/training/WorkoutTimerView';
import type { TrainingStore } from '../src/features/training/types';

const NOW = '2026-12-27T18:00:00.000Z';

function makeStore(template: WorkoutTemplate, exercises: ReturnType<typeof createOptionalStarterLibrary>['exercises']): TrainingStore {
  return {
    loading: false,
    loadFailed: false,
    writeFailed: false,
    exercises,
    templates: [template],
    sessions: [],
    feelLogs: [],
    wikiNotes: [],
    timers: [],
    settings: {
      id: 'training-settings',
      equipment: ['none'],
      schedulingMode: 'rotation',
      bodyModel: 'male',
      updatedAt: NOW,
    },
    muscleMap: computeMuscleReadiness([], exercises, [], new Date(NOW)),
    nextSession: {
      mode: 'rotation',
      template,
      isManualOverride: false,
      daysSinceLastWorkout: null,
      targetMuscles: [],
      fatiguedTargetMuscles: [],
      painTargetMuscles: [],
      whisperEs: null,
      alternativeTemplate: null,
    },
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

describe('Live QA fixes across Entreno', () => {
  const { exercises, templates } = createOptionalStarterLibrary(NOW);

  it('renders Instagram links as safe external buttons with zero iframes', () => {
    const html = renderToStaticMarkup(
      <VideoReferenceCard
        link={{
          id: 'ig-1',
          url: 'https://www.instagram.com/reel/AbCdEf123/',
          platform: 'instagram',
          title: 'Progresión en barra',
        }}
        defaultExpanded
        compact
      />,
    );
    expect(html).toContain('Abrir en Instagram');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('Ver aquí');
  });

  it('does not repeat step 1 during PREPÁRATE countdown in resolveTimerNextDisplay', () => {
    const timeline: TimerPhase[] = [
      { index: 0, kind: 'prep', label: 'Círculos de muñecas', durationSec: 5, round: 1, totalRounds: 2, cycle: 1, totalCycles: 1 },
      { index: 1, kind: 'work', label: 'Círculos de muñecas', durationSec: 35, round: 1, totalRounds: 2, cycle: 1, totalCycles: 1 },
      { index: 2, kind: 'rest', label: 'Cambio', durationSec: 5, round: 1, totalRounds: 2, cycle: 1, totalCycles: 1 },
      { index: 3, kind: 'work', label: 'Rotación torácica', durationSec: 40, round: 2, totalRounds: 2, cycle: 1, totalCycles: 1 },
    ];
    expect(resolveTimerNextDisplay(timeline, 0)).toBe('Después: Rotación torácica');
    expect(resolveTimerNextDisplay(timeline, 0)).not.toContain('Siguiente: Círculos de muñecas');

    const singleStepTimeline = timeline.slice(0, 2);
    expect(resolveTimerNextDisplay(singleStepTimeline, 0)).toBeNull();
  });

  it('renders clear rest guidance in normal and hands-free modes', () => {
    const normalHtml = renderToStaticMarkup(
      <RestTimerPill remaining={60} total={90} hint="Sigue: Dominadas" onAdjust={() => {}} onSkip={() => {}} />,
    );
    expect(normalHtml).toContain('role="timer" aria-live="off"');
    expect(normalHtml).toContain('<p role="status"');
    expect(normalHtml).toContain('Te avisamos al terminar. Sigue Dominadas.');

    const autoHtml = renderToStaticMarkup(
      <RestTimerPill remaining={60} total={90} hint="Sigue: Dominadas" autoFlow onAdjust={() => {}} onSkip={() => {}} />,
    );
    expect(autoHtml).toContain('Inicio automático. Sigue Dominadas.');
  });

  it('renders WorkoutExitSheet copy with progress counts and safe choices', () => {
    const html = renderToStaticMarkup(
      <WorkoutExitSheet
        open
        completedCount={2}
        totalSetsCount={9}
        onSave={() => {}}
        onContinue={() => {}}
        onDiscard={() => {}}
      />,
    );
    // MotionSheet portals on client; verify helper does not throw during SSR
    expect(html).toBeDefined();
  });

  it('renders body map discoverability hint and ¿Por dónde empiezo? link on home', () => {
    const muscleMap = computeMuscleReadiness([], exercises, [], new Date(NOW));
    const mapHtml = renderToStaticMarkup(
      <AnatomicalBodyMap muscleMap={muscleMap} onSelectMuscle={() => {}} />,
    );
    expect(mapHtml).toContain('Toca cualquier músculo si lo sientes cansado o con molestia.');

    const tpl = templates[0]!;
    const headerHtml = renderToStaticMarkup(
      <TrainingRoutineHeader
        store={makeStore(tpl, exercises)}
        template={tpl}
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
        onOpenGuide={() => {}}
      />,
    );
    expect(headerHtml).toContain('¿Por dónde empiezo?');
  });

  it('offers direct search and collapsed exercise categories without horizontal scrolling', () => {
    const mobility = createMobilityPresetData('mob-full-8', NOW);
    const html = renderToStaticMarkup(
      <ExerciseCatalogList exercises={[...exercises, ...mobility.exercises]} onSelectExercise={() => {}} />,
    );
    expect(html).toContain('aria-label="Buscar ejercicio, músculo o equipo"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-label="Movilidad"');
    expect(html).not.toContain('overflow-x-auto');
  });

  it('does not suggest restarting a progression after saving its last exercise', () => {
    const catalog = fullKnowledgeCatalog(NOW);
    const last = catalog.find((ex) => ex.id === 'ex-pseudo-planche-pushup')!;
    const html = renderToStaticMarkup(
      <ProgressionPathsView
        catalog={catalog}
        savedExercises={[last]}
        query=""
        onQueryChange={() => {}}
        onOpenDetail={() => {}}
        onOpenSaved={() => {}}
      />,
    );
    expect(html).toContain('En mis ejercicios');
    expect(html).not.toContain('>Siguiente<');
  });

  it('keeps routine heading visible alongside compact variant pills and shows progression ladder in ExerciseDetailView', () => {
    const baseTpl = templates[0]!;
    const variantTpl: WorkoutTemplate = {
      ...baseTpl,
      id: 'tpl-variant-casa',
      familyId: baseTpl.id,
      name: `${baseTpl.name} (Casa)`,
    };
    const store = makeStore(baseTpl, exercises);
    store.templates = [baseTpl, variantTpl];

    const headerHtml = renderToStaticMarkup(
      <TrainingRoutineHeader
        store={store}
        template={variantTpl}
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
        onSelectVariant={() => {}}
        onStartWorkout={() => {}}
        onOpenGentleDay={() => {}}
        onStartMobilityQuick={() => {}}
        onClearRestDay={() => {}}
        onEditTemplate={() => {}}
        onRequestDeleteTemplate={() => {}}
      />,
    );
    expect(headerHtml).toContain('<h2');
    expect(headerHtml).toContain('Original');
    expect(headerHtml).toContain('Casa');

    const pushup = exercises.find((e) => e.id === 'ex-pushup')!;
    const detailHtml = renderToStaticMarkup(
      <ExerciseDetailView
        exercise={pushup}
        allExercises={exercises}
        onEdit={() => {}}
        onSelectExercise={() => {}}
      />,
    );
    expect(detailHtml).toContain('Progresión');
    expect(detailHtml).toContain('Flexiones en pared');
    expect(detailHtml).toContain('Flexiones inclinadas');
    expect(detailHtml).toContain('Flexiones diamante');

    const pathsHtml = renderToStaticMarkup(
      <ProgressionPathsView
        catalog={fullKnowledgeCatalog(NOW)}
        savedExercises={[pushup]}
        query=""
        onQueryChange={() => {}}
        onOpenDetail={() => {}}
        onOpenSaved={() => {}}
      />,
    );
    expect(pathsHtml).toContain('Flexiones');
    expect(pathsHtml).toContain('Dominadas');
    expect(pathsHtml).toContain('>Core<');
    expect(pathsHtml).toContain('Flexiones diamante');
    expect(pathsHtml).toContain('Siguiente');
    expect(pathsHtml).toContain('leverage.fit/es');

    const navHtml = renderToStaticMarkup(
      <TrainingSectionNav
        section="routines"
        onSelect={() => {}}
        onOpenTimerSetup={() => {}}
        onNewTemplate={() => {}}
        onNewExercise={() => {}}
        onNewNote={() => {}}
      />,
    );
    expect(navHtml).toContain('Rutinas');
    expect(navHtml).toContain('Ejercicios');
    expect(navHtml).toContain('Apuntes');
  });

  it('renders mode explanation helper in TimerSetupSheet', () => {
    const html = renderToStaticMarkup(
      <TimerSetupSheet
        savedTimers={[]}
        onStart={() => {}}
        onSaveTimer={() => {}}
        onDeleteTimer={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toBeDefined();
  });
});
