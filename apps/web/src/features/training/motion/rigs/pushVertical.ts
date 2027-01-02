import type { ExerciseMotionSpec } from '../types';

/** Push Vertical progression rigs (5 exercises). Torso ~30, arm 32.5, leg 42.5, floor y=136. */
export const PUSH_VERTICAL_MOTIONS: Readonly<Record<string, ExerciseMotionSpec>> = {
  'ex-bench-dip': {
    id: 'ex-bench-dip',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2500,
    phaseLabel: 'Baja vertical',
    props: [{ kind: 'floor', y: 136 }, { kind: 'bench', x: 58, y: 104, w: 42, h: 32 }],
    start: {
      hip: [108, 104], shoulder: [105, 74], handN: [98, 104], handF: [94, 102],
      footN: [138, 134], footF: [142, 134], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [110, 122], shoulder: [107, 92], handN: [98, 104], handF: [94, 102],
      footN: [138, 134], footF: [142, 134], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [{ kind: 'arrow', from: [126, 76], to: [126, 98], double: true }],
  },

  'ex-pike-pushup': {
    id: 'ex-pike-pushup',
    straightLegs: true,
    view: 'side',
    tempo: 'rep',
    cycleMs: 2700,
    phaseLabel: 'Cabeza adelante en trípode',
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [112, 93], shoulder: [139, 107], neckTilt: 6,
      handN: [154, 134], handF: [158, 133], footN: [99, 134], footF: [103, 134],
      elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [129, 105], shoulder: [156, 120], neckTilt: 6,
      handN: [154, 134], handF: [158, 133], footN: [99, 134], footF: [103, 134],
      elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [{ kind: 'arrow', from: [152, 104], to: [168, 122], double: true }],
  },

  'ex-parallel-dip': {
    id: 'ex-parallel-dip',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2600,
    phaseLabel: 'Codos a 90°',
    props: [{ kind: 'floor', y: 136 }, { kind: 'parallettes', x: 96, y: 84, w: 68, h: 52 }],
    start: {
      hip: [124, 83], shoulder: [130, 53], handN: [128, 84], handF: [132, 82],
      footN: [110, 118], footF: [114, 117], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [124, 103], shoulder: [133, 74], handN: [128, 84], handF: [132, 82],
      footN: [110, 127], footF: [114, 126], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [{ kind: 'arrow', from: [150, 54], to: [150, 76], double: true }],
  },

  'ex-elevated-pike-pushup': {
    id: 'ex-elevated-pike-pushup',
    straightLegs: true,
    view: 'side',
    tempo: 'rep',
    cycleMs: 2800,
    phaseLabel: 'Torso vertical',
    props: [{ kind: 'floor', y: 136 }, { kind: 'bench', x: 56, y: 86, w: 44, h: 50 }],
    start: {
      hip: [138, 75], shoulder: [145, 104.5], neckTilt: 4,
      handN: [149, 134], handF: [153, 133], footN: [97, 85], footF: [101, 85],
      elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [139, 88], shoulder: [150, 116.5], neckTilt: 4,
      handN: [149, 134], handF: [153, 133], footN: [97, 85], footF: [101, 85],
      elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['footN', 'handN'],
    guides: [{ kind: 'arrow', from: [168, 98], to: [168, 122], double: true }],
  },

  'ex-wall-handstand': {
    id: 'ex-wall-handstand',
    straightLegs: true,
    view: 'side',
    tempo: 'hold',
    cycleMs: 3200,
    phaseLabel: 'Sostén invertido',
    props: [{ kind: 'floor', y: 136 }, { kind: 'wall', x: 162, side: 'right' }],
    start: {
      hip: [145, 73], shoulder: [140, 103], handN: [138, 134], handF: [142, 134],
      footN: [158, 32], footF: [160, 34], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [145, 71.5], shoulder: [140, 101.5], handN: [138, 134], handF: [142, 134],
      footN: [158, 30.5], footF: [160, 32.5], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [{ kind: 'arrow', from: [122, 110], to: [122, 86] }],
  },
};
