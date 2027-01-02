import { MOTION_PROP_KINDS, type ExerciseMotionSpecInput } from "../../schemas/training-motion.ts";
import { BUILT_IN_MOTION_CATALOG } from "../builtin-motions.ts";

export interface MotionAnimationGuide {
  workflow: readonly string[];
  stage: {
    width: number;
    height: number;
    floorY: number;
    torsoLen: number;
    neckLen: number;
    armLen: readonly [number, number];
    armMaxReach: number;
    legLen: readonly [number, number];
    legMaxReach: number;
  };
  biomechanicsRules: readonly string[];
  nativeProps: Readonly<Record<string, string>>;
  builtInCatalogCount: number;
  examples: Readonly<Record<string, ExerciseMotionSpecInput>>;
}

const GUIDE_EXAMPLES: Readonly<Record<string, ExerciseMotionSpecInput>> = {
  floorCoreWithMat: {
    view: "side",
    tempo: "rep",
    cycleMs: 2800,
    phaseLabel: "Eleva y controla en colchoneta",
    footMode: "floor",
    props: [
      { kind: "floor", y: 136 },
      { kind: "mat", x: 64, y: 136, w: 132, thickness: 3.5, tone: "accent" },
    ],
    start: {
      hip: [128, 129],
      shoulder: [98, 129],
      handN: [122, 128],
      footN: [164, 132],
      elbowBendN: 1,
      kneeBendN: 1,
    },
    peak: {
      hip: [128, 118],
      shoulder: [98, 129],
      handN: [122, 128],
      footN: [164, 132],
      elbowBendN: 1,
      kneeBendN: 1,
    },
  },
  ringsRow: {
    view: "side",
    tempo: "rep",
    cycleMs: 2600,
    phaseLabel: "Tira el pecho hacia las anillas",
    footMode: "heels",
    straightLegs: true,
    props: [
      { kind: "floor", y: 136 },
      { kind: "rings", anchorY: 14, tone: "inkSoft", layer: "front" },
    ],
    start: {
      hip: [134, 118],
      shoulder: [106, 107],
      handN: [120, 79],
      handF: [124, 77],
      footN: [169, 134],
      footF: [172, 134],
      elbowBendN: 1,
    },
    peak: {
      hip: [139, 107],
      shoulder: [115, 89],
      handN: [120, 79],
      handF: [124, 77],
      footN: [169, 134],
      footF: [172, 134],
      elbowBendN: 1,
    },
  },
  jumpRope: {
    view: "front",
    tempo: "rep",
    cycleMs: 900,
    phaseLabel: "Salto ligero de puntas",
    footMode: "free",
    props: [
      { kind: "floor", y: 136 },
      { kind: "jumpRope", floorY: 136, tone: "accent", layer: "front" },
    ],
    start: {
      hip: [130, 95],
      shoulder: [130, 65],
      handN: [104, 88],
      handF: [156, 88],
      footN: [123, 135],
      footF: [137, 135],
      elbowBendN: -1,
      elbowBendF: 1,
      kneeBendN: -1,
      kneeBendF: 1,
    },
    peak: {
      hip: [130, 84],
      shoulder: [130, 54],
      handN: [102, 77],
      handF: [158, 77],
      footN: [123, 124],
      footF: [137, 124],
      elbowBendN: -1,
      elbowBendF: 1,
      kneeBendN: -1,
      kneeBendF: 1,
    },
  },
  homeWeightedStickRow: {
    view: "side",
    tempo: "rep",
    cycleMs: 2600,
    phaseLabel: "Remo con palo y mochila",
    footMode: "floor",
    swingLimbs: ["handN", "handF"],
    props: [
      { kind: "floor", y: 136 },
      { kind: "weightedStick", from: "handN", to: "handF", load: "backpack", tone: "accent", layer: "front" },
    ],
    start: {
      hip: [118, 97],
      shoulder: [143, 81],
      neckTilt: 8,
      handN: [147, 111],
      handF: [151, 109],
      footN: [124, 135],
      footF: [128, 134],
      elbowBendN: -1,
      kneeBendN: -1,
    },
    peak: {
      hip: [118, 97],
      shoulder: [143, 81],
      neckTilt: 8,
      handN: [132, 92],
      handF: [136, 90],
      footN: [124, 135],
      footF: [128, 134],
      elbowBendN: -1,
      kneeBendN: -1,
    },
  },
  dumbbellCurl: {
    view: "side",
    tempo: "rep",
    cycleMs: 2400,
    phaseLabel: "Flexiona sin balancear el torso",
    footMode: "floor",
    swingLimbs: ["handN", "handF"],
    props: [
      { kind: "floor", y: 136 },
      { kind: "dumbbell", attachTo: "handN", rotateWith: "elbowN", tone: "accent", layer: "front" },
    ],
    start: {
      hip: [128, 94],
      shoulder: [128, 64],
      handN: [130, 95],
      handF: [134, 93],
      footN: [128, 135],
      elbowBendN: -1,
      kneeBendN: -1,
    },
    peak: {
      hip: [128, 94],
      shoulder: [128, 64],
      handN: [142, 72],
      handF: [146, 70],
      footN: [128, 135],
      elbowBendN: -1,
      kneeBendN: -1,
    },
  },
  abWheelRollout: {
    view: "side",
    tempo: "rep",
    cycleMs: 3000,
    phaseLabel: "Extiende con abdomen firme",
    footMode: "free",
    props: [
      { kind: "floor", y: 136 },
      { kind: "mat", x: 56, y: 136, w: 66, thickness: 3, tone: "line" },
      { kind: "abWheel", attachTo: "handN", radius: 7.5, floorY: 136, tone: "accent", layer: "front" },
    ],
    start: {
      hip: [98, 113],
      shoulder: [124, 98],
      handN: [136, 127],
      handF: [140, 126],
      kneeN: [92, 132],
      kneeF: [96, 131],
      footN: [72, 132],
      footF: [76, 131],
      elbowBendN: 1,
    },
    peak: {
      hip: [112, 121],
      shoulder: [140, 111],
      handN: [167, 127],
      handF: [171, 126],
      kneeN: [92, 132],
      kneeF: [96, 131],
      footN: [72, 132],
      footF: [76, 131],
      elbowBendN: 1,
    },
  },
};

export function getMotionAnimationGuide(): MotionAnimationGuide {
  return {
    workflow: [
      "1. Revisa primero builtInMotionCatalog (44 ejercicios ya animados de fábrica). Si el ejercicio ya existe ahí, NO crees motionSpec redundante.",
      "2. Si es un ejercicio nuevo o variante con otro equipo (ej. Casa vs Universidad), diseña el JSON con props nativos y pruébalo con laifos_training_animation({ motionSpec }).",
      "3. Corrige cualquier error que reporte el validador y guarda el motionSpec validado con laifos_training_mutate (en el ejercicio o en exercises[i].motionSpec para variantes de rutina).",
    ],
    stage: {
      width: 260,
      height: 156,
      floorY: 136,
      torsoLen: 30,
      neckLen: 10.6,
      armLen: [16.5, 16],
      armMaxReach: 32.5,
      legLen: [21.5, 21],
      legMaxReach: 42.5,
    },
    biomechanicsRules: [
      "Omite 'head' y 'headOffset' por defecto: el motor deriva el cuello neutro exacto (10.6px) siguiendo el vector hip→shoulder y evita hundimientos o cuellos rotos.",
      "Si el ejercicio requiere mirar levemente abajo o arriba, usa 'neckTilt' en grados (-28 extensión a +34 flexión) en lugar de coordenadas absolutas de cabeza.",
      "Mantén dist(hip, shoulder) constante (~29–31px) entre start, peak y alt. El solver preserva la rigidez del torso en arcos.",
      "Respeta los alcances reales: dist(shoulder, hand) <= 32.5px y dist(hip, foot) <= 42.5px (<= 100% ideal, nunca > 105%).",
      "Usa swingLimbs (['handN','handF'] o ['footN','footF']) para trayectorias circulares (curls, elevaciones, swings, patadas).",
      "Mantén todos los contactos en y <= 136 (suelo) y usa footMode ('floor'|'toes'|'heels'|'free'|'auto'). En vista lateral (facing:1), elbowBendN: 1 dobla atrás/abajo y -1 dobla adelante/arriba; kneeBendN: -1 dobla adelante.",
    ],
    nativeProps: {
      environment: "floor, wall, bench, bar, parallettes, frame, step, mat, box, ledge, chair, doorAnchor, swissBall, foamRoller",
      calisthenicsAndHome: "rings (correas dinámicas a handN/handF), jumpRope (arco sincronizado), backpack, weightedStick (palo con mochila colgante), abWheel (rueda giratoria en suelo), towel, pullupAssistBand",
      gymAndStrength: "dumbbell, kettlebell (péndulo natural), barbell (entre ambas manos o attachTo lateral), plate, medicineBall, band (curva elástica con sag opcional), tether (con sag opcional), custom",
      totalNativeKinds: `${MOTION_PROP_KINDS.length} props nativos disponibles`,
    },
    builtInCatalogCount: BUILT_IN_MOTION_CATALOG.length,
    examples: GUIDE_EXAMPLES,
  };
}
