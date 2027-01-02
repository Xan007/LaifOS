import type { ExerciseMotionSpec } from '../types';

/** Core & stability progression rigs (10 exercises). Fixed side-plank neck, bird-dog reach, L-sit torso. */
export const CORE_MOTIONS: Readonly<Record<string, ExerciseMotionSpec>> = {
  'ex-bird-dog': {
    id: 'ex-bird-dog',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2900,
    phaseLabel: 'Brazo y pierna contrarios',
    swingLimbs: ['handN', 'footF'],
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [113, 113], shoulder: [143, 108], handN: [143, 134], handF: [147, 133],
      kneeN: [111, 134], kneeF: [115, 133], footN: [90, 134], footF: [94, 133],
      elbowBendN: 1, elbowBendF: 1,
    },
    peak: {
      hip: [113, 113], shoulder: [143, 108], handN: [175, 106], handF: [147, 133],
      kneeN: [111, 134], footN: [90, 134], footF: [73, 111],
      elbowBendN: 1, elbowBendF: 1, kneeBendF: -1,
    },
    contactAccents: ['handN', 'footF'],
    guides: [
      { kind: 'arrow', from: [164, 98], to: [182, 98] },
      { kind: 'arrow', from: [86, 102], to: [68, 102] },
    ],
  },

  'ex-dead-bug': {
    id: 'ex-dead-bug',
    view: 'side',
    tempo: 'rep',
    cycleMs: 3000,
    phaseLabel: 'Lumbar pegada',
    swingLimbs: ['handN', 'footF'],
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [129, 130], shoulder: [99, 130], handN: [99, 98], handF: [103, 98],
      footN: [152, 109], footF: [156, 109], elbowBendN: -1, elbowBendF: -1, kneeBendN: -1, kneeBendF: -1,
    },
    peak: {
      hip: [129, 130], shoulder: [99, 130], handN: [68, 123], handF: [103, 98],
      footN: [152, 109], footF: [171, 123], elbowBendN: -1, elbowBendF: -1, kneeBendN: -1, kneeBendF: -1,
    },
    contactAccents: ['handN', 'footF'],
    guides: [
      { kind: 'arrow', from: [84, 102], to: [68, 114], double: true },
      { kind: 'arrow', from: [162, 108], to: [176, 120], double: true },
    ],
  },

  'ex-incline-plank': {
    id: 'ex-incline-plank',
    straightLegs: true,
    view: 'side',
    tempo: 'hold',
    cycleMs: 3200,
    phaseLabel: 'Sostén inclinado',
    props: [{ kind: 'floor', y: 136 }, { kind: 'bench', x: 158, y: 102, w: 46, h: 34 }],
    start: {
      hip: [123, 110], shoulder: [149, 93], elbowN: [163, 101], elbowF: [167, 100],
      handN: [178, 101], handF: [182, 100], footN: [89, 134], footF: [93, 134], kneeBendN: -1,
    },
    peak: {
      hip: [123, 108.5], shoulder: [149, 91.5], elbowN: [163, 101], elbowF: [167, 100],
      handN: [178, 101], handF: [182, 100], footN: [89, 134], footF: [93, 134], kneeBendN: -1,
    },
    contactAccents: ['elbowN'],
    guides: [{ kind: 'line', from: [89, 134], to: [149, 93], dashed: true }],
  },

  'ex-plank': {
    id: 'ex-plank',
    straightLegs: true,
    view: 'side',
    tempo: 'hold',
    cycleMs: 3200,
    phaseLabel: 'Pelvis neutra',
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [125, 119], shoulder: [155, 117.5], elbowN: [155, 134], elbowF: [159, 133],
      handN: [171, 134], handF: [175, 133], footN: [86, 134], footF: [90, 134], kneeBendN: -1,
    },
    peak: {
      hip: [125, 117.5], shoulder: [155, 116], elbowN: [155, 134], elbowF: [159, 133],
      handN: [171, 134], handF: [175, 133], footN: [86, 134], footF: [90, 134], kneeBendN: -1,
    },
    contactAccents: ['elbowN'],
    guides: [{ kind: 'line', from: [86, 126], to: [161, 110], dashed: true }],
  },

  'ex-side-plank': {
    id: 'ex-side-plank',
    straightLegs: true,
    view: 'front',
    tempo: 'hold',
    cycleMs: 3200,
    phaseLabel: 'De costado, mano en cadera',
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [134, 115], shoulder: [105, 107], shoulderN: [102, 116], shoulderF: [108, 100],
      hipN: [132, 121], hipF: [136, 110], elbowN: [101, 134], handN: [93, 134],
      elbowF: [124, 94], handF: [135, 109], footN: [172, 134], footF: [173, 127],
      kneeBendN: 1, kneeBendF: 1,
    },
    peak: {
      hip: [134, 113], shoulder: [105, 105.5], shoulderN: [102, 115], shoulderF: [108, 98.5],
      hipN: [132, 119], hipF: [136, 108], elbowN: [101, 134], handN: [93, 134],
      elbowF: [124, 92.5], handF: [135, 107], footN: [172, 134], footF: [173, 127],
      kneeBendN: 1, kneeBendF: 1,
    },
    contactAccents: ['elbowN', 'footN'],
    guides: [{ kind: 'arrow', from: [132, 133], to: [132, 124] }],
  },

  'ex-hollow-hold': {
    id: 'ex-hollow-hold',
    straightLegs: true,
    view: 'side',
    tempo: 'hold',
    cycleMs: 3200,
    phaseLabel: 'Curva firme',
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [129, 130], shoulder: [100, 122], neckTilt: -8,
      handN: [70, 111], handF: [74, 109], footN: [170, 122], footF: [173, 120],
      elbowBendN: -1, kneeBendN: -1,
    },
    peak: {
      hip: [129, 130], shoulder: [100.8, 119.5], neckTilt: -8,
      handN: [71, 108], handF: [75, 106], footN: [170, 119], footF: [173, 117],
      elbowBendN: -1, kneeBendN: -1,
    },
    contactAccents: [],
    guides: [{ kind: 'dot', at: [120, 134] }],
  },

  'ex-hanging-knee-raise': {
    id: 'ex-hanging-knee-raise',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2600,
    phaseLabel: 'Rodillas al pecho',
    swingLimbs: ['footN', 'footF'],
    props: [{ kind: 'floor', y: 136 }, { kind: 'bar', x1: 98, x2: 162, y: 24, uprights: true }],
    start: {
      hip: [124, 86], shoulder: [124, 56], handN: [124, 24], handF: [128, 24],
      footN: [124, 127.5], footF: [128, 127.5], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [126, 85.8], shoulder: [124, 56], handN: [124, 24], handF: [128, 24],
      footN: [140, 102], footF: [144, 100], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [{ kind: 'arrow', from: [146, 120], to: [156, 84], double: true }],
  },

  'ex-tuck-lsit': {
    id: 'ex-tuck-lsit',
    view: 'side',
    tempo: 'hold',
    cycleMs: 3200,
    phaseLabel: 'Rodillas recogidas',
    props: [{ kind: 'floor', y: 136 }, { kind: 'parallettes', x: 96, y: 118, w: 66, h: 18 }],
    start: {
      hip: [121, 114], shoulder: [127, 86.5], handN: [131, 118], handF: [135, 117],
      footN: [131, 118], footF: [135, 116], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [121, 112.5], shoulder: [127, 85], handN: [131, 118], handF: [135, 117],
      footN: [131, 116], footF: [135, 114], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [{ kind: 'arrow', from: [104, 116], to: [104, 102] }],
  },

  'ex-hanging-leg-raise': {
    id: 'ex-hanging-leg-raise',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2800,
    phaseLabel: 'Piernas rectas',
    swingLimbs: ['footN', 'footF'],
    props: [{ kind: 'floor', y: 136 }, { kind: 'bar', x1: 92, x2: 158, y: 24, uprights: true }],
    start: {
      hip: [118, 86], shoulder: [118, 56], handN: [118, 24], handF: [122, 24],
      footN: [118, 127.5], footF: [122, 127.5], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [120, 85.8], shoulder: [118, 56], handN: [118, 24], handF: [122, 24],
      footN: [161, 82], footF: [164, 80], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN', 'footN'],
    guides: [{ kind: 'arrow', from: [136, 122], to: [164, 92], double: true }],
  },

  'ex-full-lsit': {
    id: 'ex-full-lsit',
    straightLegs: true,
    view: 'side',
    tempo: 'hold',
    cycleMs: 3200,
    phaseLabel: 'Escuadra a 90°',
    props: [{ kind: 'floor', y: 136 }, { kind: 'parallettes', x: 86, y: 118, w: 66, h: 18 }],
    start: {
      hip: [109, 113.5], shoulder: [115, 87], handN: [119, 118], handF: [122, 117],
      footN: [150.5, 113], footF: [153.5, 112], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [109, 112.5], shoulder: [115, 86], handN: [119, 118], handF: [122, 117],
      footN: [150.5, 112], footF: [153.5, 111], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN', 'footN'],
    guides: [{ kind: 'line', from: [109, 113], to: [153, 113], dashed: true }],
  },
};
