import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { exerciseMotionSpecSchema, getMotionAnimationGuide, type MotionPropSpec } from '@laifos/core';
import { ExerciseMotionDemo, evaluateMotionFrame, motionViewBox } from '../src/features/training/motion';
import { computeEquipmentGeometry } from '../src/features/training/motion/equipmentGeometry';
import type { ExerciseMotionSpec } from '../src/features/training/motion/types';

function makeSpecWithProps(id: string, props: readonly MotionPropSpec[]): ExerciseMotionSpec {
  return {
    id,
    view: 'side',
    tempo: 'rep',
    cycleMs: 2400,
    phaseLabel: 'Prueba de prop',
    props: [{ kind: 'floor', y: 136 }, ...props],
    start: { hip: [128, 94], shoulder: [128, 64], handN: [130, 94], handF: [134, 92], footN: [128, 134], footF: [132, 134] },
    peak: { hip: [128, 94], shoulder: [128, 64], handN: [144, 72], handF: [148, 70], footN: [128, 134], footF: [132, 134] },
  };
}

describe('native training props rendering & dynamic geometry', () => {
  it('renders every new calisthenics, home, and gym native prop cleanly via SSR', () => {
    const propCases: Array<[string, MotionPropSpec]> = [
      ['rings', { kind: 'rings', anchorY: 12, tone: 'accent' }],
      ['mat', { kind: 'mat', x: 64, y: 136, w: 120, thickness: 3.5, tone: 'accent' }],
      ['jumpRope', { kind: 'jumpRope', floorY: 136, tone: 'accent' }],
      ['backpack', { kind: 'backpack', attachTo: 'torsoMid', tone: 'accent' }],
      ['weightedStick', { kind: 'weightedStick', from: 'handN', to: 'handF', load: 'backpack', tone: 'accent' }],
      ['ledge', { kind: 'ledge', x: 60, y: 108, w: 40, tone: 'inkSoft' }],
      ['box', { kind: 'box', x: 60, y: 104, w: 38, h: 32, tone: 'inkSoft' }],
      ['chair', { kind: 'chair', x: 62, y: 104, w: 34, backSide: 'left', tone: 'inkSoft' }],
      ['abWheel', { kind: 'abWheel', attachTo: 'handN', radius: 7.5, floorY: 136, tone: 'accent' }],
      ['doorAnchor', { kind: 'doorAnchor', x: 64, y: 78, side: 'left', tone: 'accent' }],
      ['towel', { kind: 'towel', from: [64, 78], to: 'handN', sag: 4, tone: 'accent' }],
      ['dumbbell', { kind: 'dumbbell', attachTo: 'handN', rotateWith: 'elbowN', tone: 'accent' }],
      ['kettlebell', { kind: 'kettlebell', attachTo: 'handN', swing: true, tone: 'accent' }],
      ['barbell-side', { kind: 'barbell', attachTo: 'handN', plateRadius: 9.5, tone: 'accent' }],
      ['barbell-front', { kind: 'barbell', from: 'handN', to: 'handF', overhang: 16, tone: 'accent' }],
      ['plate', { kind: 'plate', attachTo: 'handN', radius: 8.5, tone: 'accent' }],
      ['medicineBall', { kind: 'medicineBall', attachTo: 'handN', radius: 8.5, tone: 'accent' }],
      ['swissBall', { kind: 'swissBall', x: 168, y: 136, radius: 18, tone: 'accent' }],
      ['foamRoller', { kind: 'foamRoller', x: 112, y: 136, radius: 6.5, tone: 'accent' }],
      ['pullupAssistBand', { kind: 'pullupAssistBand', barAnchor: [130, 28], target: 'footN', tone: 'accent' }],
      ['curved-band', { kind: 'band', anchor: [66, 78], target: 'handN', sag: 6, tone: 'accent' }],
      ['curved-tether', { kind: 'tether', from: [66, 78], to: 'handN', sag: 5, tone: 'accent' }],
    ];

    for (const [label, prop] of propCases) {
      const spec = makeSpecWithProps(`prop-${label}`, [prop]);
      const vb = motionViewBox(spec);
      expect(vb.split(' ').every((n) => Number.isFinite(Number(n))), `${label} viewBox`).toBe(true);
      const html = renderToStaticMarkup(<ExerciseMotionDemo spec={spec} exerciseName={label} />);
      expect(html, `${label} svg`).toContain('<svg');
      expect(html, `${label} no NaN`).not.toContain('NaN');
    }
  });

  it('animates jumpRope arc over head vs under feet and rotates abWheel with travel', () => {
    const guide = getMotionAnimationGuide();
    const ropeSpec: ExerciseMotionSpec = { ...exerciseMotionSpecSchema.parse(guide.examples.jumpRope!), id: 'rope' };
    const ropeProp = ropeSpec.props.find((p) => p.kind === 'jumpRope')!;
    const gStart = computeEquipmentGeometry(ropeProp as Extract<MotionPropSpec, { kind: 'jumpRope' }>, evaluateMotionFrame(ropeSpec, 0), 0, 136);
    const gPeak = computeEquipmentGeometry(ropeProp as Extract<MotionPropSpec, { kind: 'jumpRope' }>, evaluateMotionFrame(ropeSpec, 0.5), 0.5, 136);
    expect(gStart.paths.arc).not.toBe(gPeak.paths.arc);

    const wheelSpec: ExerciseMotionSpec = { ...exerciseMotionSpecSchema.parse(guide.examples.abWheelRollout!), id: 'wheel' };
    const wheelProp = wheelSpec.props.find((p) => p.kind === 'abWheel')!;
    const w0 = computeEquipmentGeometry(wheelProp as Extract<MotionPropSpec, { kind: 'abWheel' }>, evaluateMotionFrame(wheelSpec, 0), 0, 136);
    const w5 = computeEquipmentGeometry(wheelProp as Extract<MotionPropSpec, { kind: 'abWheel' }>, evaluateMotionFrame(wheelSpec, 0.5), 0.5, 136);
    expect(w0.transforms.wheel).not.toBe(w5.transforms.wheel);
  });
});
