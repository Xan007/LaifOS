import type { ExerciseMotionSpec } from '../types';

/** Pull Horizontal progression rigs (5 exercises). Torso ~30, arm 32.5, leg 42.5, floor y=136. */
export const PULL_HORIZONTAL_MOTIONS: Readonly<Record<string, ExerciseMotionSpec>> = {
  'ex-band-row': {
    id: 'ex-band-row',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2500,
    phaseLabel: 'Codos atrás',
    props: [
      { kind: 'floor', y: 136 },
      { kind: 'wall', x: 64, side: 'left' },
      { kind: 'band', anchor: [66, 78] },
    ],
    start: {
      hip: [154, 94], shoulder: [148, 65], handN: [117, 74], handF: [121, 72],
      footN: [146, 134], footF: [160, 134], elbowBendN: -1, kneeBendN: 1,
    },
    peak: {
      hip: [154, 94], shoulder: [150, 65], handN: [145, 81], handF: [149, 79],
      footN: [146, 134], footF: [160, 134], elbowBendN: -1, kneeBendN: 1,
    },
    contactAccents: ['handN'],
    guides: [{ kind: 'arrow', from: [116, 56], to: [142, 56], double: true }],
  },

  'ex-high-australian-row': {
    id: 'ex-high-australian-row',
    straightLegs: true,
    view: 'side',
    tempo: 'rep',
    cycleMs: 2500,
    phaseLabel: 'Barra alta',
    props: [{ kind: 'floor', y: 136 }, { kind: 'bar', x1: 92, x2: 146, y: 68, uprights: true }],
    start: {
      hip: [130, 109], shoulder: [105.5, 91.5], handN: [124, 68], handF: [128, 68],
      footN: [159, 134], footF: [162, 134], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [136, 98.5], shoulder: [116, 76], handN: [124, 68], handF: [128, 68],
      footN: [159, 134], footF: [162, 134], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [{ kind: 'arrow', from: [94, 88], to: [106, 74], double: true }],
  },

  'ex-australian-row': {
    id: 'ex-australian-row',
    straightLegs: true,
    view: 'side',
    tempo: 'rep',
    cycleMs: 2600,
    phaseLabel: 'Pecho a barra',
    props: [{ kind: 'floor', y: 136 }, { kind: 'bar', x1: 88, x2: 146, y: 82, uprights: true }],
    start: {
      hip: [130, 120], shoulder: [101.5, 110], handN: [118, 82], handF: [122, 82],
      footN: [167, 134], footF: [171, 134], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [134.5, 107], shoulder: [111, 87], handN: [118, 82], handF: [122, 82],
      footN: [167, 134], footF: [171, 134], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [{ kind: 'arrow', from: [90, 108], to: [100, 88], double: true }],
  },

  'ex-elevated-australian-row': {
    id: 'ex-elevated-australian-row',
    straightLegs: true,
    view: 'side',
    tempo: 'rep',
    cycleMs: 2700,
    phaseLabel: 'Paralelo al suelo',
    props: [
      { kind: 'floor', y: 136 },
      { kind: 'bar', x1: 82, x2: 138, y: 76, uprights: true },
      { kind: 'bench', x: 164, y: 104, w: 40, h: 32 },
    ],
    start: {
      hip: [134, 105], shoulder: [104, 106], handN: [116, 76], handF: [120, 76],
      footN: [175, 103], footF: [179, 103], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [135, 92], shoulder: [108, 79.5], handN: [116, 76], handF: [120, 76],
      footN: [175, 103], footF: [179, 103], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN', 'footN'],
    guides: [{ kind: 'arrow', from: [74, 106], to: [74, 82], double: true }],
  },

  'ex-archer-row': {
    id: 'ex-archer-row',
    view: 'front',
    tempo: 'alternate',
    cycleMs: 4200,
    phaseLabel: 'Tira a un lado',
    dimFrontLegs: true,
    props: [{ kind: 'floor', y: 136 }, { kind: 'bar', x1: 68, x2: 192, y: 68, uprights: true }],
    start: {
      hip: [130, 115], shoulder: [130, 96], head: [130, 85],
      handN: [96, 68], handF: [164, 68], kneeN: [123, 124], kneeF: [137, 124],
      footN: [121, 134], footF: [139, 134], elbowBendN: -1, elbowBendF: 1,
      armLen: [18.8, 18.4], shoulderHalfW: 10, hipHalfW: 6,
    },
    peak: {
      hip: [120, 97], shoulder: [117, 77], head: [117, 66],
      handN: [96, 68], handF: [164, 68], kneeN: [121, 115], kneeF: [134, 115],
      footN: [121, 134], footF: [139, 134], elbowBendN: -1, elbowBendF: 1,
      armLen: [18.8, 18.4], shoulderHalfW: 10, hipHalfW: 6,
    },
    alt: {
      hip: [140, 97], shoulder: [143, 77], head: [143, 66],
      handN: [96, 68], handF: [164, 68], kneeN: [126, 115], kneeF: [139, 115],
      footN: [121, 134], footF: [139, 134], elbowBendN: -1, elbowBendF: 1,
      armLen: [18.8, 18.4], shoulderHalfW: 10, hipHalfW: 6,
    },
    contactAccents: ['handN', 'handF'],
    guides: [{ kind: 'arrow', from: [104, 54], to: [156, 54], double: true }],
  },
};
