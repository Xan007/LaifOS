import type { ExerciseMotionSpec } from '../types';

/** Lower-body & posterior-chain progression rigs (9 exercises). Fixed shrimp reach, bridge head, calf step. */
export const LEGS_POSTERIOR_MOTIONS: Readonly<Record<string, ExerciseMotionSpec>> = {
  'ex-chair-squat': {
    id: 'ex-chair-squat',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2600,
    phaseLabel: 'Toca y sube',
    swingLimbs: ['handN', 'handF'],
    props: [{ kind: 'floor', y: 136 }, { kind: 'bench', x: 76, y: 104, w: 36, h: 32 }],
    start: {
      hip: [132, 92], shoulder: [134, 62], handN: [136, 93], handF: [138, 91],
      footN: [132, 134], footF: [135, 134], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [107, 103], shoulder: [120, 76], handN: [150, 76], handF: [152, 74],
      footN: [132, 134], footF: [135, 134], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['footN'],
    guides: [{ kind: 'dot', at: [107, 104] }],
  },

  'ex-squat': {
    id: 'ex-squat',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2600,
    phaseLabel: 'Profundidad cómoda',
    swingLimbs: ['handN', 'handF'],
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [128, 92], shoulder: [130, 62], handN: [132, 93], handF: [134, 91],
      footN: [128, 134], footF: [131, 134], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [108, 114], shoulder: [124, 88], handN: [154, 88], handF: [156, 86],
      footN: [128, 134], footF: [131, 134], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['footN'],
    guides: [{ kind: 'arrow', from: [96, 92], to: [96, 116], double: true }],
  },

  'ex-reverse-lunge': {
    id: 'ex-reverse-lunge',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2700,
    phaseLabel: 'Paso atrás',
    swingLimbs: ['handN', 'handF'],
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [132, 92], shoulder: [134, 62], handN: [134, 93], handF: [138, 91],
      footN: [133, 134], footF: [129, 134], elbowBendN: 1, kneeBendN: -1, kneeBendF: -1,
    },
    peak: {
      hip: [120, 111], shoulder: [124, 81], handN: [132, 108], handF: [140, 102],
      footN: [133, 134], footF: [93, 134], elbowBendN: 1, kneeBendN: -1, kneeBendF: -1,
    },
    contactAccents: ['footN', 'footF'],
    guides: [{ kind: 'arrow', from: [122, 128], to: [98, 128] }],
  },

  'ex-bulgarian-split-squat': {
    id: 'ex-bulgarian-split-squat',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2700,
    phaseLabel: 'Pie atrás en banco',
    props: [{ kind: 'floor', y: 136 }, { kind: 'bench', x: 64, y: 108, w: 34, h: 28 }],
    start: {
      hip: [132, 94], shoulder: [135, 64], handN: [134, 95], handF: [138, 93],
      footN: [142, 134], footF: [95, 107], elbowBendN: 1, kneeBendN: -1, kneeBendF: -1,
    },
    peak: {
      hip: [128, 113], shoulder: [133, 83], handN: [139, 108], handF: [143, 106],
      footN: [142, 134], footF: [95, 107], elbowBendN: 1, kneeBendN: -1, kneeBendF: -1,
    },
    contactAccents: ['footN', 'footF'],
    guides: [{ kind: 'arrow', from: [158, 86], to: [158, 114], double: true }],
  },

  'ex-shrimp-squat': {
    id: 'ex-shrimp-squat',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2900,
    phaseLabel: 'Sujeta el pie atrás',
    swingLimbs: ['handN'],
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [130, 92], shoulder: [134, 62], handN: [163, 71], handF: [115, 84],
      footN: [131, 134], footF: [115, 85], elbowBendN: 1, elbowBendF: 1, kneeBendN: -1, kneeBendF: -1,
    },
    peak: {
      hip: [118, 114], shoulder: [133, 88], handN: [164, 89], handF: [113, 108],
      footN: [131, 134], footF: [113, 109], elbowBendN: 1, elbowBendF: 1, kneeBendN: -1, kneeBendF: -1,
    },
    contactAccents: ['footN', 'handF'],
    guides: [{ kind: 'dot', at: [114, 134] }],
  },

  'ex-assisted-pistol': {
    id: 'ex-assisted-pistol',
    view: 'side',
    tempo: 'rep',
    cycleMs: 3000,
    phaseLabel: 'Pierna libre al frente',
    swingLimbs: ['footF'],
    props: [{ kind: 'floor', y: 136 }, { kind: 'frame', x: 162, yTop: 36 }],
    start: {
      hip: [122, 92], shoulder: [126, 62], handN: [157, 70], handF: [148, 80],
      footN: [122, 134], footF: [154, 118], elbowBendN: 1, kneeBendN: -1, kneeBendF: -1,
    },
    peak: {
      hip: [110, 118], shoulder: [126, 92], handN: [157, 92], handF: [150, 98],
      footN: [122, 134], footF: [152, 123], elbowBendN: 1, kneeBendN: -1, kneeBendF: -1,
    },
    contactAccents: ['footN', 'handN'],
    guides: [{ kind: 'arrow', from: [96, 92], to: [96, 120], double: true }],
  },

  'ex-glute-bridge': {
    id: 'ex-glute-bridge',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2600,
    phaseLabel: 'Línea hombro, cadera y rodilla',
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [125, 131], shoulder: [95, 131], handN: [127, 134], handF: [123, 133],
      footN: [148, 134], footF: [152, 134], elbowBendN: -1, kneeBendN: -1,
    },
    peak: {
      hip: [122.7, 119.5], shoulder: [95, 131], handN: [127, 134], handF: [123, 133],
      footN: [148, 134], footF: [152, 134], elbowBendN: -1, kneeBendN: -1,
    },
    contactAccents: ['footN'],
    guides: [
      { kind: 'line', from: [95, 131], to: [146, 111], dashed: true },
      { kind: 'arrow', from: [123, 130], to: [123, 112], double: true },
    ],
  },

  'ex-single-leg-bridge': {
    id: 'ex-single-leg-bridge',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2800,
    phaseLabel: 'Una pierna en línea',
    swingLimbs: ['footF'],
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [123, 131], shoulder: [93, 131], handN: [125, 134], handF: [121, 133],
      footN: [146, 134], footF: [162, 114], elbowBendN: -1, kneeBendN: -1, kneeBendF: -1,
    },
    peak: {
      hip: [120.7, 119.5], shoulder: [93, 131], handN: [125, 134], handF: [121, 133],
      footN: [146, 134], footF: [160, 103], elbowBendN: -1, kneeBendN: -1, kneeBendF: -1,
    },
    contactAccents: ['footN', 'footF'],
    guides: [{ kind: 'arrow', from: [121, 130], to: [121, 111], double: true }],
  },

  'ex-calf-raise': {
    id: 'ex-calf-raise',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2500,
    phaseLabel: 'Pausa arriba',
    props: [
      { kind: 'floor', y: 136 },
      { kind: 'wall', x: 164, side: 'right' },
      { kind: 'step', x: 122, y: 124, w: 28 },
    ],
    start: {
      hip: [128, 83], shoulder: [130, 53], handN: [161, 60], handF: [161, 63],
      footN: [128, 124], footF: [132, 124], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [130, 75], shoulder: [132, 45], handN: [161, 53], handF: [161, 56],
      footN: [130, 116], footF: [134, 116], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['footN'],
    guides: [{ kind: 'arrow', from: [104, 126], to: [104, 112], double: true }],
  },
};
