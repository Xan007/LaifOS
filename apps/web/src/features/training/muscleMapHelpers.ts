import type { ExtendedBodyPart, Slug } from 'react-muscle-highlighter';
import {
  MUSCLE_GROUPS,
  type CalisthenicsExercise,
  type MuscleGroup,
  type MuscleReadinessMap,
  type MuscleReadinessState,
  type WorkoutTemplate,
} from '@laifos/core';

export interface RoutineMuscleHighlight {
  primary: readonly MuscleGroup[];
  secondary: readonly MuscleGroup[];
}

export const VALID_MUSCLES = new Set<string>(MUSCLE_GROUPS);

export const SILHOUETTE_SLUGS: readonly Slug[] = [
  'head',
  'hair',
  'neck',
  'hands',
  'feet',
  'knees',
  'ankles',
  'tibialis',
  'adductors',
];

export function colorForState(state: MuscleReadinessState): string {
  if (state === 'pain') return 'var(--tr-muscle-pain)';
  if (state === 'fatigued') return 'var(--tr-muscle-fatigued)';
  if (state === 'recovering') return 'var(--tr-muscle-recovering)';
  return 'var(--tr-muscle-fresh)';
}

export function stateLabelEs(state: MuscleReadinessState): string {
  if (state === 'pain') return 'Molestia';
  if (state === 'fatigued') return 'Cansado';
  if (state === 'recovering') return 'Recuperando';
  return 'Listo';
}

export function collectTemplateMuscles(
  template: WorkoutTemplate | null | undefined,
  exercises: readonly CalisthenicsExercise[],
  overrides?: Readonly<Record<number, string>>,
): RoutineMuscleHighlight {
  if (!template || template.exercises.length === 0) {
    return { primary: [], secondary: [] };
  }
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const primary = new Set<MuscleGroup>();
  const secondary = new Set<MuscleGroup>();

  template.exercises.forEach((item, idx) => {
    const resolvedId = overrides?.[idx] ?? item.exerciseId;
    const ex = byId.get(resolvedId);
    if (!ex) return;
    for (const m of ex.primaryMuscles) primary.add(m);
    for (const m of ex.secondaryMuscles) secondary.add(m);
  });

  for (const m of primary) secondary.delete(m);
  return { primary: [...primary], secondary: [...secondary] };
}

function recededFatigueColor(baseColor: string, strengthPct: number): string {
  // Cartesian OKLAB interpolation avoids polar rainbow hue swings (amber -> green, orange -> purple)
  return `color-mix(in oklab, ${baseColor} ${strengthPct}%, var(--tr-muscle-fresh))`;
}

export function buildAnatomicalBodyData({
  muscleMap,
  routineMuscles,
  focusedMuscles,
  previewMuscles = [],
  activeMuscle = null,
  hoveredMuscle = null,
}: {
  muscleMap: MuscleReadinessMap;
  routineMuscles?: RoutineMuscleHighlight;
  focusedMuscles?: RoutineMuscleHighlight | null;
  previewMuscles?: readonly MuscleGroup[];
  activeMuscle?: MuscleGroup | null;
  hoveredMuscle?: MuscleGroup | null;
}): ExtendedBodyPart[] {
  const silhouette = SILHOUETTE_SLUGS.map<ExtendedBodyPart>((slug) => ({
    slug,
    color: 'var(--tr-silhouette-base)',
    styles: { stroke: 'none', strokeWidth: 0 },
  }));

  const routinePrimary = new Set<MuscleGroup>([
    ...(routineMuscles?.primary ?? []),
    ...previewMuscles,
  ]);
  const routineSecondary = new Set<MuscleGroup>(
    (routineMuscles?.secondary ?? []).filter((m) => !routinePrimary.has(m)),
  );
  const hasRoutine = routinePrimary.size > 0 || routineSecondary.size > 0;

  const focusPrimary = new Set<MuscleGroup>(focusedMuscles?.primary ?? []);
  const focusSecondary = new Set<MuscleGroup>(
    (focusedMuscles?.secondary ?? []).filter((m) => !focusPrimary.has(m)),
  );
  const hasFocus = focusPrimary.size > 0 || focusSecondary.size > 0;

  const muscles = MUSCLE_GROUPS.map<ExtendedBodyPart>((slug) => {
    const state = muscleMap[slug].state;
    const baseColor = colorForState(state);
    const isFatigued = state !== 'fresh';
    const isActive = activeMuscle === slug;
    const isHovered = hoveredMuscle === slug;
    const inRoutinePrimary = routinePrimary.has(slug);
    const inRoutineSecondary = !inRoutinePrimary && routineSecondary.has(slug);
    const inRoutine = inRoutinePrimary || inRoutineSecondary;

    let color = baseColor;
    let stroke: string | undefined;
    let strokeWidth: number | undefined;

    if (hasFocus) {
      const inFocusPrimary = focusPrimary.has(slug);
      const inFocusSecondary = !inFocusPrimary && focusSecondary.has(slug);
      if (inFocusPrimary) {
        color = isFatigued ? baseColor : 'var(--tr-muscle-primary)';
        stroke = 'var(--tr-routine-ring)';
        strokeWidth = 1.75;
      } else if (inFocusSecondary) {
        color = isFatigued ? recededFatigueColor(baseColor, 68) : 'var(--tr-muscle-secondary)';
        stroke = 'color-mix(in oklab, var(--tr-routine-ring) 70%, var(--bg-canvas))';
        strokeWidth = 1.15;
      } else if (inRoutine) {
        color = isFatigued
          ? recededFatigueColor(baseColor, 32)
          : 'color-mix(in oklab, var(--accent) 16%, var(--tr-muscle-fresh))';
      } else if (isFatigued) {
        color = recededFatigueColor(baseColor, 26);
      }
    } else if (hasRoutine) {
      if (inRoutinePrimary) {
        color = isFatigued ? baseColor : 'var(--tr-muscle-primary)';
      } else if (inRoutineSecondary) {
        color = isFatigued ? recededFatigueColor(baseColor, 66) : 'var(--tr-muscle-secondary)';
      } else if (isFatigued) {
        // Non-routine fatigued zones recede calmly in pure OKLAB so active routine muscles read first
        color = recededFatigueColor(baseColor, 34);
      }
    }

    if (isHovered && !isActive) {
      color = isFatigued ? baseColor : `color-mix(in oklab, var(--accent) 76%, ${color})`;
      stroke = 'var(--tr-routine-ring)';
      strokeWidth = 1.65;
    }

    if (isActive) {
      color = isFatigued ? baseColor : `color-mix(in oklab, var(--accent) 84%, ${baseColor})`;
      stroke = 'var(--tr-routine-ring)';
      strokeWidth = 1.9;
    }

    return {
      slug: slug as Slug,
      color,
      ...(stroke ? { styles: { stroke, strokeWidth: strokeWidth ?? 1.4 } } : {}),
    };
  });

  return [...silhouette, ...muscles];
}
