import { renderToStaticMarkup } from 'react-dom/server';
import { BUILT_IN_MOTION_CATALOG } from '@laifos/core';
import { describe, expect, it } from 'vitest';
import { ActiveExerciseHeading } from '../src/features/training/ActiveExerciseHeading';
import {
  PROGRESSION_PATHS,
  fullKnowledgeCatalog,
  resolveKnowledgeExerciseId,
} from '../src/features/training/discoveryCatalog';
import { ExerciseDetailView } from '../src/features/training/ExerciseDetailView';
import {
  EXERCISE_TECHNIQUE_GUIDES,
  getExerciseTechnique,
} from '../src/features/training/exerciseTechniqueGuides';
import {
  ALL_EXERCISE_MOTIONS,
  ExerciseMotionDemo,
  evaluateMotionFrame,
  getExerciseMotion,
  motionViewBox,
} from '../src/features/training/motion';
import { footPose } from '../src/features/training/motion/footPose';
import { ProgressionInspector } from '../src/features/training/ProgressionInspector';

describe('exercise biomechanical motion engine', () => {
  it('covers every progression exercise with valid in-bounds geometry across the full cycle', () => {
    const allIds = PROGRESSION_PATHS.flatMap((path) => path.exerciseIds);
    expect(allIds.length).toBe(44);

    for (const id of allIds) {
      const spec = ALL_EXERCISE_MOTIONS[id];
      expect(spec, `Missing motion rig for ${id}`).toBeDefined();

      for (const u of [0, 0.25, 0.5, 0.75]) {
        const pose = evaluateMotionFrame(spec!, u);
        const pts = [
          pose.head,
          pose.shoulderN,
          pose.shoulderF,
          pose.elbowN,
          pose.elbowF,
          pose.handN,
          pose.handF,
          pose.hipN,
          pose.hipF,
          pose.kneeN,
          pose.kneeF,
          pose.footN,
          pose.footF,
        ];
        for (const [x, y] of pts) {
          expect(Number.isFinite(x), `${id} x finite at u=${u}`).toBe(true);
          expect(Number.isFinite(y), `${id} y finite at u=${u}`).toBe(true);
          expect(x, `${id} x in stage bounds at u=${u}`).toBeGreaterThanOrEqual(8);
          expect(x, `${id} x in stage bounds at u=${u}`).toBeLessThanOrEqual(252);
          expect(y, `${id} y in stage bounds at u=${u}`).toBeGreaterThanOrEqual(6);
          expect(y, `${id} y in stage bounds at u=${u}`).toBeLessThanOrEqual(150);
        }
      }
    }
  });

  it('keeps fixed contacts planted and avoids sudden joint snaps near extension', () => {
    for (const spec of Object.values(ALL_EXERCISE_MOTIONS)) {
      let previous = evaluateMotionFrame(spec, 0);
      let largestJump = 0;
      let slip = 0;
      for (let i = 1; i <= 500; i++) {
        const pose = evaluateMotionFrame(spec, i / 500);
        for (const key of ['elbowN', 'elbowF', 'kneeN', 'kneeF'] as const) {
          largestJump = Math.max(largestJump, Math.hypot(
            pose[key][0] - previous[key][0], pose[key][1] - previous[key][1],
          ));
        }
        for (const key of ['handN', 'handF', 'footN', 'footF'] as const) {
          const start = spec.start[key];
          const end = spec.peak[key];
          if (!start || !end || start[0] !== end[0] || start[1] !== end[1] || spec.alt) continue;
          slip = Math.max(slip, Math.hypot(pose[key][0] - start[0], pose[key][1] - start[1]));
        }
        previous = pose;
      }
      expect(largestJump, spec.id).toBeLessThan(1.6);
      expect(slip, spec.id).toBeLessThan(0.01);
    }
  });

  it('pivots on the step and keeps the supporting foot still during a reverse lunge', () => {
    const calf = ALL_EXERCISE_MOTIONS['ex-calf-raise']!;
    const lunge = ALL_EXERCISE_MOTIONS['ex-reverse-lunge']!;
    for (let i = 0; i <= 60; i++) {
      const frame = evaluateMotionFrame(calf, i / 60);
      for (const side of ['N', 'F'] as const) {
        const { ankle, tilt } = footPose(calf, frame, side);
        const radians = tilt * Math.PI / 180;
        expect(ankle[0] + 5.8 * Math.cos(radians) - 1.8 * Math.sin(radians))
          .toBeCloseTo(calf.start[`foot${side}`]![0] + 5.8);
        expect(ankle[1] + 5.8 * Math.sin(radians) + 1.8 * Math.cos(radians)).toBeCloseTo(124);
      }
      const pose = evaluateMotionFrame(lunge, i / 60);
      expect(footPose(lunge, pose, 'N').contact).toEqual([lunge.start.footN[0], 136]);
    }
    expect(footPose(lunge, evaluateMotionFrame(lunge, 0.5), 'F').tilt).toBeGreaterThan(60);
  });

  it('resolves custom saved exercises by normalized Spanish name, natural variants, or alias without guessing unrelated ones', () => {
    expect(
      getExerciseMotion({ id: 'custom-1', name: 'Plancha frontal' })?.id,
    ).toBe('ex-plank');
    expect(
      getExerciseMotion({ id: 'custom-2', name: 'Mi ejercicio', alias: 'Chest-to-bar pull-up' })?.id,
    ).toBe('ex-chest-to-bar');
    expect(
      resolveKnowledgeExerciseId({ id: 'u1', name: 'Flexiones' }),
    ).toBe('ex-pushup');
    expect(
      resolveKnowledgeExerciseId({ id: 'u2', name: 'Fondos en silla' }),
    ).toBe('ex-bench-dip');
    expect(
      resolveKnowledgeExerciseId({ id: 'u3', name: 'Sentadillas' }),
    ).toBe('ex-squat');
    expect(
      resolveKnowledgeExerciseId({ id: 'u4', name: 'Plancha' }),
    ).toBe('ex-plank');
    expect(
      getExerciseMotion({ id: 'custom-3', name: 'Curl de bíceps con palo y maleta' }),
    ).toBeUndefined();
    expect(
      getExerciseMotion({ id: 'custom-4', name: 'Remo inclinado con maleta y palo' }),
    ).toBeUndefined();
  });

  it('connects Mis ejercicios ExerciseDetailView to animation, technique, and progression ladder', () => {
    const customPushup = {
      id: 'user-ex-1',
      name: 'Flexiones',
      pattern: 'push_h' as const,
      mode: 'reps' as const,
      equipment: 'none' as const,
      primaryMuscles: ['chest' as const, 'triceps' as const],
      secondaryMuscles: ['deltoids' as const],
      mediaLinks: [],
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      deletedAt: null,
    };

    const html = renderToStaticMarkup(
      <ExerciseDetailView
        exercise={customPushup}
        allExercises={[customPushup]}
        onEdit={() => {}}
        onQuickAdd={() => {}}
        onSelectExercise={() => {}}
      />,
    );

    expect(html).toContain('Demostración visual de Flexiones');
    expect(html).toContain('Cómo hacerlo bien');
    expect(html).toContain('Progresión');
    expect(html).toContain('Flexiones diamante');
  });

  it('renders toggleable animated demo and technique trigger inside ActiveExerciseHeading', () => {
    const html = renderToStaticMarkup(
      <ActiveExerciseHeading
        name="Plancha lateral"
        cue="Codo debajo del hombro."
        vaultLocked={false}
        showGuide={false}
        onToggleGuide={() => {}}
        onSwapExercise={() => {}}
      />,
    );

    expect(html).not.toContain('Demostración visual de Plancha lateral');
    expect(html).toContain('Cómo hacerlo');
    const expanded = renderToStaticMarkup(
      <ActiveExerciseHeading
        name="Plancha lateral" cue="Codo debajo del hombro." vaultLocked={false}
        showGuide onToggleGuide={() => {}} onSwapExercise={() => {}}
      />,
    );
    expect(expanded).toContain('Demostración visual de Plancha lateral');
    expect(expanded).toContain('Ocultar forma');
  });

  it('renders accessible motion demo SVG with phase cue and pause control', () => {
    const spec = ALL_EXERCISE_MOTIONS['ex-pushup']!;
    const html = renderToStaticMarkup(
      <ExerciseMotionDemo spec={spec} exerciseName="Flexiones normales" />,
    );

    expect(html).toContain('role="img"');
    expect(html).toContain('Demostración visual de Flexiones normales');
    expect(html).toContain('Cuerpo en bloque');
    expect(html).toContain('Pausar demostración');
  });

  it('defaults ProgressionInspector to Movimiento and includes Músculos switch', () => {
    const catalog = fullKnowledgeCatalog();
    const byId = new Map(catalog.map((ex) => [ex.id, ex]));
    const chestToBar = byId.get('ex-chest-to-bar')!;

    const html = renderToStaticMarkup(
      <ProgressionInspector
        exercise={chestToBar}
        byId={byId}
        onOpenSaved={() => {}}
        onSelectById={() => {}}
      />,
    );

    expect(html).toContain('Movimiento');
    expect(html).toContain('Músculos');
    expect(html).toContain('Demostración visual de Dominada pecho a barra');
    expect(html).toContain('Pecho alto a barra');
    expect(html).toContain('Cómo hacerlo bien');
  });

  it('provides clean technique steps for all 44 progression exercises with zero forbidden punctuation', () => {
    const allIds = PROGRESSION_PATHS.flatMap((path) => path.exerciseIds);
    expect(allIds.length).toBe(44);

    for (const id of allIds) {
      const guide = EXERCISE_TECHNIQUE_GUIDES[id];
      expect(guide, `Missing technique guide for ${id}`).toBeDefined();
      expect(guide!.steps).toHaveLength(3);
      for (const line of [...guide!.steps, guide!.watchFor]) {
        expect(line.trim().length).toBeGreaterThan(15);
        expect(line).not.toMatch(/[—–·]/);
      }
    }

    expect(getExerciseTechnique({ id: 'custom', name: 'Plancha lateral' })).toBeDefined();
    expect(getExerciseTechnique({ id: 'custom', name: 'Curl con maleta' })).toBeUndefined();
  });

  it('maintains consistent rigid upper-arm and forearm lengths throughout the rep cycle', () => {
    const dist = (a: readonly [number, number], b: readonly [number, number]) =>
      Math.hypot(a[0] - b[0], a[1] - b[1]);

    for (const [id, spec] of Object.entries(ALL_EXERCISE_MOTIONS)) {
      // Intentional front-view 3D foreshortening (elbows tucking backward/forward along camera axis) or scapular glide
      if (id === 'ex-scapular-pull' || id === 'ex-chinup' || id === 'ex-archer-pushup') continue;
      const frames = [0, 0.25, 0.5, 0.75, 1].map((u) => evaluateMotionFrame(spec, u));
      const uaN = frames.map((p) => dist(p.shoulderN, p.elbowN));
      const faN = frames.map((p) => dist(p.elbowN, p.handN));
      expect(Math.max(...uaN) - Math.min(...uaN), `${id} upper arm drift`).toBeLessThanOrEqual(2.5);
      if (id !== 'ex-side-plank') {
        expect(Math.max(...faN) - Math.min(...faN), `${id} forearm drift`).toBeLessThanOrEqual(2.5);
      }
    }
  });

  it('keeps @laifos/core BUILT_IN_MOTION_CATALOG strictly in sync with ALL_EXERCISE_MOTIONS', () => {
    const coreIds = BUILT_IN_MOTION_CATALOG.map((entry) => entry.id).sort();
    const webIds = Object.keys(ALL_EXERCISE_MOTIONS).sort();
    expect(coreIds).toEqual(webIds);
    expect(coreIds).toHaveLength(44);
  });

  it('renders custom motionSpec with tether, attached front props, facing, and footMode for non-catalog exercises', () => {
    const customSpec = {
      view: 'side' as const,
      tempo: 'rep' as const,
      cycleMs: 2400,
      phaseLabel: 'Sube y controla',
      facing: -1 as const,
      footMode: 'floor' as const,
      props: [
        { kind: 'floor' as const, y: 136 },
        { kind: 'tether' as const, from: 'handN' as const, to: 'handF' as const, tone: 'inkSoft' as const, layer: 'front' as const },
        {
          kind: 'custom' as const,
          layer: 'front' as const,
          attachTo: 'handN' as const,
          shapes: [
            { type: 'rect' as const, x: -7, y: 2, w: 14, h: 12, rx: 2, fill: 'surface' as const, stroke: 'accent' as const },
            { type: 'path' as const, d: 'M -3 2 Q 0 -3 3 2', stroke: 'inkSoft' as const },
            { type: 'label' as const, x: 0, y: 22, text: 'Maleta', tone: 'inkSoft' as const },
          ],
        },
      ],
      start: { hip: [130, 92] as [number, number], shoulder: [130, 62] as [number, number], handN: [128, 94] as [number, number], footN: [130, 134] as [number, number] },
      peak: { hip: [130, 92] as [number, number], shoulder: [130, 62] as [number, number], handN: [112, 74] as [number, number], footN: [130, 134] as [number, number] },
    };

    const customExercise = {
      id: 'custom-suitcase-curl',
      name: 'Curl de bíceps con palo y maleta',
      pattern: 'pull_h' as const,
      mode: 'reps' as const,
      equipment: 'other' as const,
      primaryMuscles: ['biceps' as const],
      secondaryMuscles: ['forearm' as const],
      mediaLinks: [],
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      deletedAt: null,
      motionSpec: customSpec,
    };

    // Without motionSpec it remains undefined; with motionSpec it resolves cleanly
    expect(getExerciseMotion({ id: 'custom-suitcase-curl', name: customExercise.name })).toBeUndefined();
    const resolved = getExerciseMotion(customExercise);
    expect(resolved?.id).toBe('custom-suitcase-curl');
    expect(resolved?.facing).toBe(-1);

    const vbNumbers = motionViewBox(resolved!).split(' ').map(Number);
    expect(vbNumbers).toHaveLength(4);
    for (const n of vbNumbers) {
      expect(Number.isFinite(n)).toBe(true);
    }

    const demoHtml = renderToStaticMarkup(
      <ExerciseMotionDemo spec={resolved!} exerciseName={customExercise.name} />,
    );
    expect(demoHtml).toContain('Demostración visual de Curl de bíceps con palo y maleta');
    expect(demoHtml).toContain('Sube y controla');
    expect(demoHtml).toContain('Maleta');
    expect(demoHtml).toContain('M -3 2 Q 0 -3 3 2');

    const detailHtml = renderToStaticMarkup(
      <ExerciseDetailView
        exercise={customExercise}
        allExercises={[customExercise]}
        onEdit={() => {}}
        onQuickAdd={() => {}}
        onSelectExercise={() => {}}
      />,
    );
    expect(detailHtml).toContain('Demostración visual de Curl de bíceps con palo y maleta');

    const headingHtml = renderToStaticMarkup(
      <ActiveExerciseHeading
        name={customExercise.name}
        cue="Codos pegados al tronco."
        exercise={customExercise}
        vaultLocked={false}
        showGuide
        onToggleGuide={() => {}}
        onSwapExercise={() => {}}
      />,
    );
    expect(headingHtml).toContain('Demostración visual de Curl de bíceps con palo y maleta');
  });

  it('prefers explicit custom motionSpec over built-in rig when attached to a catalog exercise', () => {
    const customOverride = {
      view: 'side' as const,
      tempo: 'hold' as const,
      cycleMs: 2000,
      phaseLabel: 'Variante propia',
      props: [{ kind: 'floor' as const, y: 136 }],
      start: { hip: [130, 92] as [number, number], shoulder: [130, 62] as [number, number], handN: [130, 94] as [number, number], footN: [130, 134] as [number, number] },
      peak: { hip: [130, 92] as [number, number], shoulder: [130, 62] as [number, number], handN: [130, 94] as [number, number], footN: [130, 134] as [number, number] },
    };
    const pushupOverride = getExerciseMotion({
      id: 'ex-pushup',
      name: 'Flexiones',
      motionSpec: customOverride,
    });
    expect(pushupOverride?.phaseLabel).toBe('Variante propia');
    expect(getExerciseMotion({ id: 'ex-pushup', name: 'Flexiones' })?.id).toBe('ex-pushup');
  });
});
