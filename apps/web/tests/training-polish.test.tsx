import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildWarmupSequence, computeMuscleReadiness, computeWeeklyPatternBalance, createMobilityPresetData, createOptionalStarterLibrary, type WorkoutSession } from '@laifos/core';
import { AnatomicalBodyMap } from '../src/features/training/AnatomicalBodyMap';
import { ExerciseCatalogList, groupExercisesByCategory } from '../src/features/training/ExerciseCatalogList';
import { buildAnatomicalBodyData, collectTemplateMuscles } from '../src/features/training/muscleMapHelpers';
import {
  WarmupStepRow,
  resolveWarmupSubtitle,
  warmupMatchesSuggested,
} from '../src/features/training/WarmupStepRow';
import { WeeklyBalanceStrip } from '../src/features/training/WeeklyBalanceStrip';

const NOW = new Date('2026-12-25T20:00:00.000Z');
const daysAgoIso = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe('Entreno 4-point surgical polish', () => {
  const { exercises, templates } = createOptionalStarterLibrary(daysAgoIso(30));
  const pushTemplate = templates[0]!;

  it('highlights routine primary/secondary muscles, preserves fatigue color with accent stroke, and dims non-focused muscles on exercise hover', () => {
    const routineMuscles = collectTemplateMuscles(pushTemplate, exercises);
    expect(routineMuscles.primary).toContain('chest');
    expect(routineMuscles.primary).toContain('triceps');
    expect(routineMuscles.secondary).not.toContain('chest');

    const recentPush: WorkoutSession = {
      id: 'ses-1',
      templateId: pushTemplate.id,
      templateName: pushTemplate.name,
      kind: 'strength',
      startedAt: daysAgoIso(0.5),
      finishedAt: daysAgoIso(0.4),
      entries: [
        {
          exerciseId: 'ex-pushup',
          sets: [
            { repsOrSec: 12, completed: true, effort: 'hard' },
            { repsOrSec: 12, completed: true, effort: 'hard' },
            { repsOrSec: 12, completed: true, effort: 'hard' },
          ],
        },
      ],
      updatedAt: daysAgoIso(0.4),
    };
    const muscleMap = computeMuscleReadiness([recentPush], exercises, [], NOW);

    // Readiness mode (default): pure 100% fatigue map without routine dimming or borders
    const readinessData = buildAnatomicalBodyData({
      muscleMap,
      mode: 'readiness',
      routineMuscles,
    });
    const chestReadiness = readinessData.find((d) => d.slug === 'chest');
    expect(chestReadiness?.color).not.toBe('var(--tr-muscle-primary)');
    expect(chestReadiness?.styles?.stroke).toBeUndefined();

    // Hovering a muscle adds the subtle border only on hover
    const hoveredData = buildAnatomicalBodyData({
      muscleMap,
      mode: 'readiness',
      routineMuscles,
      hoveredMuscle: 'chest',
    });
    expect(hoveredData.find((d) => d.slug === 'chest')?.styles?.stroke).toBe('var(--tr-routine-ring)');

    // Routine mode: pure routine footprint (primary/secondary accent, rest neutral fresh, zero fatigue noise)
    const legsTemplate = templates.find((t) => t.id === 'tpl-starter-legs')!;
    const legsMuscles = collectTemplateMuscles(legsTemplate, exercises);
    const legsRoutineData = buildAnatomicalBodyData({
      muscleMap,
      mode: 'routine',
      routineMuscles: legsMuscles,
    });
    expect(legsRoutineData.find((d) => d.slug === 'quadriceps')?.color).toBe('var(--tr-muscle-primary)');
    expect(legsRoutineData.find((d) => d.slug === 'calves')?.color).toBe('var(--tr-muscle-secondary)');
    expect(legsRoutineData.find((d) => d.slug === 'chest')?.color).toBe('var(--tr-muscle-fresh)');

    // Hovering a specific exercise highlights its muscles with a subtle border and dims the rest
    const focusedData = buildAnatomicalBodyData({
      muscleMap,
      mode: 'routine',
      routineMuscles: legsMuscles,
      focusedMuscles: { primary: ['gluteal', 'hamstring'], secondary: ['lower-back'] },
    });
    expect(focusedData.find((d) => d.slug === 'gluteal')?.color).toBe('var(--tr-muscle-primary)');
    expect(focusedData.find((d) => d.slug === 'gluteal')?.styles?.stroke).toBe('var(--tr-routine-ring)');
    expect(focusedData.find((d) => d.slug === 'quadriceps')?.color).toContain('16%');

    const readinessHtml = renderToStaticMarkup(
      <AnatomicalBodyMap muscleMap={muscleMap} routineMuscles={legsMuscles} />,
    );
    expect(readinessHtml).toContain('Mi estado');
    expect(readinessHtml).toContain('Esta rutina');
    expect(readinessHtml).toContain('Listo');
    expect(readinessHtml).toContain('Recuperando');
    expect(readinessHtml).toContain('Cansado');
    expect(readinessHtml).toContain('Molestia');

    const routineHtml = renderToStaticMarkup(
      <AnatomicalBodyMap muscleMap={muscleMap} routineMuscles={legsMuscles} defaultMode="routine" />,
    );
    expect(routineHtml).toContain('Principal');
    expect(routineHtml).toContain('Apoyo');
  });

  it('renders WarmupStepRow accordion cleanly (collapsed readable row vs expanded textarea) and human subtitles', () => {
    expect(resolveWarmupSubtitle('routine', 'auto', false)).toBe('Se adapta automáticamente a esta rutina');
    expect(resolveWarmupSubtitle('routine', 'global', true)).toBe('Usando tu calentamiento global');
    expect(resolveWarmupSubtitle('routine', 'routine', false)).toBe('Personalizado para esta rutina');

    const suggested = buildWarmupSequence(pushTemplate, exercises).steps;
    expect(warmupMatchesSuggested(suggested, suggested)).toBe(true);
    expect(warmupMatchesSuggested(suggested.slice(1), suggested)).toBe(false);

    const collapsedHtml = renderToStaticMarkup(
      <ul>
        <WarmupStepRow
          step={suggested[0]!}
          index={0}
          total={suggested.length}
          expanded={false}
          onToggleExpand={() => {}}
          onUpdate={() => {}}
          onMove={() => {}}
          onRemove={() => {}}
        />
      </ul>,
    );
    expect(collapsedHtml).toContain('Círculos de muñecas');
    expect(collapsedHtml).toContain('line-clamp-2');
    expect(collapsedHtml).toContain('35 s');
    expect(collapsedHtml).not.toContain('<input');
    expect(collapsedHtml).not.toContain('<textarea');

    const expandedHtml = renderToStaticMarkup(
      <ul>
        <WarmupStepRow
          step={suggested[0]!}
          index={0}
          total={suggested.length}
          expanded
          onToggleExpand={() => {}}
          onUpdate={() => {}}
          onMove={() => {}}
          onRemove={() => {}}
        />
      </ul>,
    );
    expect(expandedHtml).toContain('<textarea');
    expect(expandedHtml).toContain('Indicación breve (opcional)');
    expect(expandedHtml).toContain('Eliminar paso');
  });

  it('shows discreet Historial link in WeeklyBalanceStrip header and empty footer when handler is provided', () => {
    const emptyBalance = computeWeeklyPatternBalance([], exercises, NOW);
    const emptyWithHistory = renderToStaticMarkup(
      <WeeklyBalanceStrip balance={emptyBalance} onOpenHistory={() => {}} />,
    );
    expect(emptyWithHistory).toContain('Historial');
    expect(emptyWithHistory).toContain('lucide-arrow-right');
    expect(emptyWithHistory).not.toContain('→');

    const activeBalance = computeWeeklyPatternBalance(
      [
        {
          id: 's-1',
          templateName: 'Empuje',
          kind: 'strength',
          startedAt: daysAgoIso(1),
          finishedAt: daysAgoIso(1),
          entries: [{ exerciseId: 'ex-pushup', sets: [{ repsOrSec: 10, completed: true }] }],
          updatedAt: daysAgoIso(1),
        },
      ],
      exercises,
      NOW,
    );
    const activeHtml = renderToStaticMarkup(
      <WeeklyBalanceStrip balance={activeBalance} onOpenHistory={() => {}} />,
    );
    expect(activeHtml).toContain('Series en los últimos 7 días');
    expect(activeHtml).toContain('Historial');
  });

  it('sections ExerciseCatalogList by category with collapsed categories, primary muscles, and Tiempo micro-tag only on holds', () => {
    const mobility = createMobilityPresetData('mob-full-8', daysAgoIso(10));
    const allExercises = [...exercises, ...mobility.exercises];

    const groups = groupExercisesByCategory(allExercises);
    expect(groups.map((g) => g.label)).toEqual(['Empuje', 'Tirón', 'Pierna', 'Core', 'Movilidad']);

    const html = renderToStaticMarkup(
      <ExerciseCatalogList exercises={allExercises} onSelectExercise={() => {}} />,
    );
    expect(html.match(/aria-expanded="false"/g)).toHaveLength(groups.length);
    expect(html).not.toContain('Todos');
    expect(html).toContain('Empuje');
    expect(html).toContain('Tirón');
    expect(html).toContain('Pierna');
    expect(html).toContain('Core');
    expect(html).toContain('Movilidad');
    expect(html).not.toContain('>Otros<');
    expect(html).toContain('Pecho, Tríceps');
    expect(html).toContain('Tiempo');
    expect(html).toContain('lg:grid-cols-3');
    expect(html).not.toContain('Repeticiones');
  });
});
