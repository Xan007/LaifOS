import type { ExerciseMotionSpec } from '../types';

/** Push Horizontal progression rigs (8 exercises). Torso ~30, arm 32.5, leg 42.5, floor y=136. */
export const PUSH_HORIZONTAL_MOTIONS: Readonly<Record<string, ExerciseMotionSpec>> = {
  'ex-wall-pushup': {
    id: 'ex-wall-pushup',
    straightLegs: true,
    view: 'side',
    tempo: 'rep',
    cycleMs: 2500,
    phaseLabel: 'Baja / Empuja',
    props: [{ kind: 'floor', y: 136 }, { kind: 'wall', x: 178, side: 'right' }],
    start: {
      hip: [130, 94], shoulder: [144, 67], handN: [176, 69], handF: [176, 66],
      footN: [116, 134], footF: [120, 134], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [139, 98], shoulder: [158, 75], handN: [176, 69], handF: [176, 66],
      footN: [116, 134], footF: [120, 134], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [{ kind: 'arrow', from: [146, 52], to: [164, 57], double: true }],
  },

  'ex-incline-pushup': {
    id: 'ex-incline-pushup',
    straightLegs: true,
    view: 'side',
    tempo: 'rep',
    cycleMs: 2500,
    phaseLabel: 'Apoyo alto',
    props: [{ kind: 'floor', y: 136 }, { kind: 'bench', x: 158, y: 104, w: 46, h: 32 }],
    start: {
      hip: [123, 102], shoulder: [144, 80], handN: [164, 104], handF: [168, 102],
      footN: [96, 134], footF: [100, 134], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [130, 112], shoulder: [156, 97], handN: [164, 104], handF: [168, 102],
      footN: [96, 134], footF: [100, 134], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [{ kind: 'arrow', from: [154, 72], to: [164, 86], double: true }],
  },

  'ex-knee-pushup': {
    id: 'ex-knee-pushup',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2500,
    phaseLabel: 'Rodillas en suelo',
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [119, 118], shoulder: [146, 104], handN: [154, 134], handF: [158, 133],
      kneeN: [100, 134], kneeF: [104, 133], footN: [81, 124], footF: [85, 122], elbowBendN: 1,
    },
    peak: {
      hip: [122, 126], shoulder: [152, 122], handN: [154, 134], handF: [158, 133],
      kneeN: [100, 134], kneeF: [104, 133], footN: [81, 124], footF: [85, 122], elbowBendN: 1,
    },
    contactAccents: ['handN', 'kneeN'],
    guides: [{ kind: 'arrow', from: [170, 104], to: [170, 122], double: true }],
  },

  'ex-pushup': {
    id: 'ex-pushup',
    straightLegs: true,
    view: 'side',
    tempo: 'rep',
    cycleMs: 2600,
    phaseLabel: 'Cuerpo en bloque',
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [121, 116], shoulder: [149, 104], handN: [156, 134], handF: [160, 133],
      footN: [83, 134], footF: [87, 134], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [123, 125], shoulder: [153, 122], handN: [156, 134], handF: [160, 133],
      footN: [83, 134], footF: [87, 134], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [{ kind: 'arrow', from: [174, 104], to: [174, 124], double: true }],
  },

  'ex-diamond-pushup': {
    id: 'ex-diamond-pushup',
    straightLegs: true,
    view: 'side',
    tempo: 'rep',
    cycleMs: 2600,
    phaseLabel: 'Manos en diamante bajo el pecho',
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [120, 116], shoulder: [148, 104], handN: [148, 134], handF: [148, 134],
      footN: [82, 134], footF: [86, 134], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [122, 125], shoulder: [152, 122], handN: [148, 134], handF: [148, 134],
      footN: [82, 134], footF: [86, 134], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [
      { kind: 'diamondInset', x: 220, y: 34 },
      { kind: 'arrow', from: [172, 104], to: [172, 124], double: true },
    ],
  },

  'ex-decline-pushup': {
    id: 'ex-decline-pushup',
    straightLegs: true,
    view: 'side',
    tempo: 'rep',
    cycleMs: 2600,
    phaseLabel: 'Pies elevados',
    props: [{ kind: 'floor', y: 136 }, { kind: 'bench', x: 54, y: 104, w: 38, h: 32 }],
    start: {
      hip: [127, 103], shoulder: [157, 103], handN: [162, 134], handF: [166, 133],
      footN: [86, 103], footF: [90, 103], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [127, 112], shoulder: [156, 121], handN: [162, 134], handF: [166, 133],
      footN: [86, 103], footF: [90, 103], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['footN', 'handN'],
    guides: [{ kind: 'arrow', from: [180, 103], to: [180, 123], double: true }],
  },

  'ex-archer-pushup': {
    id: 'ex-archer-pushup',
    view: 'front',
    tempo: 'alternate',
    cycleMs: 4200,
    phaseLabel: 'Carga a un brazo',
    dimFrontLegs: true,
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [130, 114], shoulder: [130, 104], head: [130, 92],
      elbowN: [109, 119], elbowF: [151, 119], handN: [98, 134], handF: [162, 134],
      kneeN: [124, 124], kneeF: [136, 124], footN: [124, 134], footF: [136, 134],
      armLen: [19, 19], shoulderHalfW: 10, hipHalfW: 6,
    },
    peak: {
      hip: [119, 127], shoulder: [116, 123], head: [116, 111],
      elbowN: [96, 118], elbowF: [144, 128.5], handN: [98, 134], handF: [162, 134],
      kneeN: [121, 130], kneeF: [133, 130], footN: [124, 134], footF: [136, 134],
      armLen: [19, 19], shoulderHalfW: 10, hipHalfW: 6,
    },
    alt: {
      hip: [141, 127], shoulder: [144, 123], head: [144, 111],
      elbowN: [116, 128.5], elbowF: [164, 118], handN: [98, 134], handF: [162, 134],
      kneeN: [127, 130], kneeF: [139, 130], footN: [124, 134], footF: [136, 134],
      armLen: [19, 19], shoulderHalfW: 10, hipHalfW: 6,
    },
    contactAccents: ['handN', 'handF'],
    guides: [{ kind: 'arrow', from: [104, 76], to: [156, 76], double: true }],
  },

  'ex-pseudo-planche-pushup': {
    id: 'ex-pseudo-planche-pushup',
    straightLegs: true,
    view: 'side',
    tempo: 'rep',
    cycleMs: 2800,
    phaseLabel: 'Hombros adelantados',
    props: [{ kind: 'floor', y: 136 }],
    start: {
      hip: [121, 117], shoulder: [150, 107], handN: [132, 134], handF: [136, 133],
      footN: [83, 134], footF: [87, 134], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [123, 125], shoulder: [153, 122], handN: [132, 134], handF: [136, 133],
      footN: [83, 134], footF: [87, 134], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [
      { kind: 'line', from: [132, 92], to: [132, 134], dashed: true },
      { kind: 'arrow', from: [134, 95], to: [156, 95] },
    ],
  },
};
