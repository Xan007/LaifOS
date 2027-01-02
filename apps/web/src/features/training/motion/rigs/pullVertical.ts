import type { ExerciseMotionSpec } from '../types';

/** Pull Vertical progression rigs (7 exercises). Neutral cervical spine, constant torso ~30. */
export const PULL_VERTICAL_MOTIONS: Readonly<Record<string, ExerciseMotionSpec>> = {
  'ex-dead-hang': {
    id: 'ex-dead-hang',
    view: 'front',
    tempo: 'hold',
    cycleMs: 3200,
    phaseLabel: 'Hombros firmes',
    props: [{ kind: 'floor', y: 136 }, { kind: 'bar', x1: 74, x2: 186, y: 24, uprights: true }],
    start: {
      hip: [130, 86], shoulder: [130, 56], handN: [116, 24], handF: [144, 24],
      footN: [124.5, 128.5], footF: [135.5, 128.5], elbowBendN: -1, elbowBendF: 1,
      kneeBendN: 1, kneeBendF: -1, shoulderHalfW: 9.5, hipHalfW: 5.5,
    },
    peak: {
      hip: [130, 84], shoulder: [130, 54], handN: [116, 24], handF: [144, 24],
      footN: [124.5, 126.5], footF: [135.5, 126.5], elbowBendN: -1, elbowBendF: 1,
      kneeBendN: 1, kneeBendF: -1, shoulderHalfW: 9.5, hipHalfW: 5.5,
    },
    contactAccents: ['handN', 'handF'],
    guides: [{ kind: 'arrow', from: [102, 50], to: [102, 62] }],
  },

  'ex-scapular-pull': {
    id: 'ex-scapular-pull',
    view: 'front',
    tempo: 'rep',
    cycleMs: 2400,
    phaseLabel: 'Brazos rectos',
    props: [{ kind: 'floor', y: 136 }, { kind: 'bar', x1: 74, x2: 186, y: 24, uprights: true }],
    start: {
      hip: [130, 87], shoulder: [130, 57], head: [130, 48.4],
      handN: [116, 24], handF: [144, 24], footN: [124.5, 129.5], footF: [135.5, 129.5],
      elbowBendN: -1, elbowBendF: 1, kneeBendN: 1, kneeBendF: -1,
      armLen: [17, 16.5], shoulderHalfW: 9.5, hipHalfW: 5.5,
    },
    peak: {
      hip: [130, 81], shoulder: [130, 51], head: [130, 40.2],
      handN: [116, 24], handF: [144, 24], footN: [124.5, 123.5], footF: [135.5, 123.5],
      elbowBendN: -1, elbowBendF: 1, kneeBendN: 1, kneeBendF: -1,
      armLen: [14, 13.5], shoulderHalfW: 9.5, hipHalfW: 5.5,
    },
    contactAccents: ['handN', 'handF'],
    guides: [{ kind: 'arrow', from: [162, 60], to: [162, 46], double: true }],
  },

  'ex-assisted-pullup': {
    id: 'ex-assisted-pullup',
    view: 'side',
    tempo: 'rep',
    cycleMs: 2600,
    phaseLabel: 'Con apoyo de pies',
    props: [
      { kind: 'floor', y: 136 },
      { kind: 'bar', x1: 100, x2: 162, y: 34, uprights: true },
      { kind: 'bench', x: 112, y: 116, w: 38, h: 20 },
    ],
    start: {
      hip: [128, 96], shoulder: [129, 66], handN: [133, 34], handF: [137, 34],
      footN: [128, 115], footF: [132, 115], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [128, 72], shoulder: [128, 42], handN: [133, 34], handF: [137, 34],
      footN: [128, 114], footF: [132, 114], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN', 'footN'],
    guides: [{ kind: 'arrow', from: [154, 70], to: [154, 42], double: true }],
  },

  'ex-negative-pullup': {
    id: 'ex-negative-pullup',
    view: 'side',
    tempo: 'eccentric',
    cycleMs: 6250,
    phaseLabel: 'Bajada lenta 4 s',
    props: [
      { kind: 'floor', y: 136 },
      { kind: 'bar', x1: 96, x2: 164, y: 28, uprights: true },
      { kind: 'bench', x: 152, y: 116, w: 28, h: 20 },
    ],
    start: {
      hip: [128, 90], shoulder: [129, 60], handN: [133, 28], handF: [137, 28],
      footN: [128, 131.5], footF: [132, 131.5], elbowBendN: 1, kneeBendN: -1,
    },
    peak: {
      hip: [128, 66], shoulder: [128, 36], handN: [133, 28], handF: [137, 28],
      footN: [128, 107.5], footF: [132, 107.5], elbowBendN: 1, kneeBendN: -1,
    },
    contactAccents: ['handN'],
    guides: [{ kind: 'arrow', from: [104, 38], to: [104, 76] }],
  },

  'ex-chinup': {
    id: 'ex-chinup',
    view: 'front',
    tempo: 'rep',
    cycleMs: 2600,
    phaseLabel: 'Agarre estrecho supino',
    props: [{ kind: 'floor', y: 136 }, { kind: 'bar', x1: 74, x2: 186, y: 28, uprights: true }],
    start: {
      hip: [130, 90], shoulder: [130, 60], handN: [121, 28], handF: [139, 28],
      footN: [124.5, 132], footF: [135.5, 132], elbowBendN: -1, elbowBendF: 1,
      kneeBendN: 1, kneeBendF: -1, armLen: [16.5, 16], shoulderHalfW: 9.5, hipHalfW: 5.5,
    },
    peak: {
      hip: [130, 66], shoulder: [130, 36], handN: [121, 28], handF: [139, 28],
      footN: [124.5, 108], footF: [135.5, 108], elbowBendN: -1, elbowBendF: 1,
      kneeBendN: 1, kneeBendF: -1, armLen: [11.5, 11], shoulderHalfW: 9.5, hipHalfW: 5.5,
    },
    contactAccents: ['handN', 'handF'],
    guides: [{ kind: 'line', from: [117, 19], to: [143, 19], dashed: true }],
  },

  'ex-pullup': {
    id: 'ex-pullup',
    view: 'front',
    tempo: 'rep',
    cycleMs: 2700,
    phaseLabel: 'Barbilla sobre barra',
    props: [{ kind: 'floor', y: 136 }, { kind: 'bar', x1: 74, x2: 186, y: 28, uprights: true }],
    start: {
      hip: [130, 88], shoulder: [130, 58], handN: [108, 28], handF: [152, 28],
      footN: [124.5, 130], footF: [135.5, 130], elbowBendN: -1, elbowBendF: 1,
      kneeBendN: 1, kneeBendF: -1, shoulderHalfW: 9.5, hipHalfW: 5.5,
    },
    peak: {
      hip: [130, 65], shoulder: [130, 35], handN: [108, 28], handF: [152, 28],
      footN: [124.5, 107], footF: [135.5, 107], elbowBendN: -1, elbowBendF: 1,
      kneeBendN: 1, kneeBendF: -1, shoulderHalfW: 9.5, hipHalfW: 5.5,
    },
    contactAccents: ['handN', 'handF'],
    guides: [{ kind: 'arrow', from: [168, 60], to: [168, 34], double: true }],
  },

  'ex-chest-to-bar': {
    id: 'ex-chest-to-bar',
    view: 'front',
    tempo: 'rep',
    cycleMs: 2700,
    phaseLabel: 'Pecho alto a barra',
    props: [{ kind: 'floor', y: 136 }, { kind: 'bar', x1: 74, x2: 186, y: 36, uprights: true }],
    start: {
      hip: [130, 92], shoulder: [130, 62.5], handN: [106, 36], handF: [154, 36],
      footN: [124.5, 134], footF: [135.5, 134], elbowBendN: -1, elbowBendF: 1,
      kneeBendN: 1, kneeBendF: -1, shoulderHalfW: 9.5, hipHalfW: 5.5,
    },
    peak: {
      hip: [130, 60.5], shoulder: [130, 31], handN: [106, 36], handF: [154, 36],
      footN: [124.5, 102.5], footF: [135.5, 102.5], elbowBendN: -1, elbowBendF: 1,
      kneeBendN: 1, kneeBendF: -1, shoulderHalfW: 9.5, hipHalfW: 5.5,
    },
    contactAccents: ['handN', 'handF'],
    guides: [{ kind: 'arrow', from: [168, 66], to: [168, 28], double: true }],
  },
};
