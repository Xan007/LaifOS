import type { ExtendedBodyPart, Slug } from 'react-muscle-highlighter';
import {
  MUSCLE_GROUPS,
  type CalisthenicsExercise,
  type MuscleGroup,
  type MuscleReadinessMap,
  type MuscleReadinessState,
  type WorkoutTemplate,
} from '@laifos/core';

export type BodyMapMode = 'readiness' | 'routine';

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

function recededColor(baseColor: string, strengthPct: number): string {
  return `color-mix(in oklab, ${baseColor} ${strengthPct}%, var(--tr-muscle-fresh))`;
}

export function buildAnatomicalBodyData({
  muscleMap,
  mode = 'readiness',
  routineMuscles,
  focusedMuscles,
  previewMuscles = [],
  activeMuscle = null,
  hoveredMuscle = null,
}: {
  muscleMap: MuscleReadinessMap;
  mode?: BodyMapMode;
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

  const focusPrimary = new Set<MuscleGroup>(focusedMuscles?.primary ?? []);
  const focusSecondary = new Set<MuscleGroup>(
    (focusedMuscles?.secondary ?? []).filter((m) => !focusPrimary.has(m)),
  );
  const hasFocus = focusPrimary.size > 0 || focusSecondary.size > 0;

  const muscles = MUSCLE_GROUPS.map<ExtendedBodyPart>((slug) => {
    const state = muscleMap[slug].state;
    const fatigueColor = colorForState(state);
    const isFatigued = state !== 'fresh';
    const isActive = activeMuscle === slug;
    const isHovered = hoveredMuscle === slug;
    const inRoutinePrimary = routinePrimary.has(slug);
    const inRoutineSecondary = !inRoutinePrimary && routineSecondary.has(slug);
    const inRoutine = inRoutinePrimary || inRoutineSecondary;

    let color = mode === 'readiness' ? fatigueColor : 'var(--tr-muscle-fresh)';
    let stroke: string | undefined;
    let strokeWidth: number | undefined;

    if (hasFocus) {
      const inFocusPrimary = focusPrimary.has(slug);
      const inFocusSecondary = !inFocusPrimary && focusSecondary.has(slug);
      if (inFocusPrimary) {
        color = mode === 'readiness' && isFatigued ? fatigueColor : 'var(--tr-muscle-primary)';
        stroke = 'var(--tr-routine-ring)';
        strokeWidth = 1.75;
      } else if (inFocusSecondary) {
        color =
          mode === 'readiness' && isFatigued
            ? recededColor(fatigueColor, 72)
            : 'var(--tr-muscle-secondary)';
        stroke = 'color-mix(in oklab, var(--tr-routine-ring) 70%, var(--bg-canvas))';
        strokeWidth = 1.15;
      } else if (mode === 'routine' && inRoutine) {
        color = 'color-mix(in oklab, var(--accent) 16%, var(--tr-muscle-fresh))';
      } else if (mode === 'readiness' && isFatigued) {
        color = recededColor(fatigueColor, 34);
      }
    } else if (mode === 'routine') {
      if (inRoutinePrimary) color = 'var(--tr-muscle-primary)';
      else if (inRoutineSecondary) color = 'var(--tr-muscle-secondary)';
    }

    if (isHovered && !isActive) {
      color =
        mode === 'readiness' && isFatigued
          ? fatigueColor
          : `color-mix(in oklab, var(--accent) 76%, ${color})`;
      stroke = 'var(--tr-routine-ring)';
      strokeWidth = 1.65;
    }

    if (isActive) {
      color =
        mode === 'readiness' && isFatigued
          ? fatigueColor
          : `color-mix(in oklab, var(--accent) 84%, ${color})`;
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
