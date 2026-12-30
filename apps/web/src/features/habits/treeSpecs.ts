import type { CubicBezier, Vec2 } from './treeMath';

export type BranchLayer = 'back' | 'front';
export type TreeStageId = 'sprout' | 'sapling' | 'young' | 'lush' | 'mature';

export interface TreeBranchNode {
  id: string;
  parentId: string | null;
  depth: 0 | 1 | 2;
  layer: BranchLayer;
  attachT: number;
  pivotX: number;
  pivotY: number;
  tipX: number;
  tipY: number;
  midX: number;
  midY: number;
  rStart: number;
  rEnd: number;
  curve: CubicBezier;
  path: string;
  highlightPath: string;
  swayDeg: number;
  swayDuration: number;
  swayDelay: number;
  flexDir: 1 | -1;
  children: TreeBranchNode[];
}

export interface TreeSlot {
  id: string;
  branchId: string;
  layer: BranchLayer;
  t: number;
  anchorX: number;
  anchorY: number;
  x: number;
  y: number;
  stemStartX: number;
  stemStartY: number;
  petiolePath: string;
  angle: number;
  scale: number;
  variant: 0 | 1 | 2;
}

export interface TreeBlossom {
  id: string;
  branchId: string;
  x: number;
  y: number;
  threshold: number;
}

export interface TreeSkeleton {
  hitsCrown: (x: number, y: number) => boolean;
  seed: string;
  trunk: TreeBranchNode;
  branches: readonly TreeBranchNode[];
  branchMap: ReadonlyMap<string, TreeBranchNode>;
  slots: readonly TreeSlot[];
  blossoms: readonly TreeBlossom[];
}

export interface TreeStageInfo {
  id: TreeStageId;
  label: string;
  haloRadius: number;
  haloOpacity: number;
  blossomCount: number;
  moteCount: number;
}

export interface PlacedLeaf {
  ordinal?: number;
  latest?: boolean;
  matured?: boolean;
  fruit?: boolean;
  fruitIndex?: number;
  date: string;
  type: 'full' | 'minimal';
  slot: TreeSlot;
  stem: string;
  transform: string;
}

export const LEAF_PATHS: readonly string[] = [
  'M0 2 C-12.5 -4 -10.5 -17.5 0.8 -27 C10.5 -15.5 13.5 -4.5 0 2 Z',
  'M0 2 C-10.8 -5.5 -11.5 -18.5 -0.8 -26.5 C11.5 -16.5 11.5 -3.8 0 2 Z',
  'M0 2 C-13.2 -3 -9.8 -15.8 1.6 -26 C9.8 -14.8 12.6 -5.5 0 2 Z',
];

export interface LimbSpec {
  id: string;
  prefix: string;
  layer: BranchLayer;
  attachT: number;
  dx: number;
  dy: number;
  ctrl1: Vec2;
  ctrl2: Vec2;
  rFactor: number;
  rEnd: number;
  flexDir: 1 | -1;
  swayDeg: number;
  swayDuration: number;
  swayDelay: number;
  twigs: readonly { attachT: number; angleOffset: number; len: number; curveBend: number }[];
}

export const LIMB_SPECS: readonly LimbSpec[] = [
  {
    id: 'b-back-left',
    prefix: 'bl',
    layer: 'back',
    attachT: 0.56,
    dx: -100,
    dy: -78,
    ctrl1: { x: -30, y: -12 },
    ctrl2: { x: -76, y: -32 },
    rFactor: 0.72,
    rEnd: 1.25,
    flexDir: -1,
    swayDeg: 0.65,
    swayDuration: 6.8,
    swayDelay: 0.4,
    twigs: [
      { attachT: 0.38, angleOffset: 0.52, len: 46, curveBend: 12 },
      { attachT: 0.64, angleOffset: -0.46, len: 38, curveBend: -10 },
      { attachT: 0.82, angleOffset: 0.38, len: 26, curveBend: 7 },
    ],
  },
  {
    id: 'b-back-right',
    prefix: 'br',
    layer: 'back',
    attachT: 0.64,
    dx: 104,
    dy: -84,
    ctrl1: { x: 34, y: -14 },
    ctrl2: { x: 78, y: -34 },
    rFactor: 0.72,
    rEnd: 1.25,
    flexDir: 1,
    swayDeg: 0.68,
    swayDuration: 7.2,
    swayDelay: 1.1,
    twigs: [
      { attachT: 0.36, angleOffset: -0.56, len: 44, curveBend: -12 },
      { attachT: 0.66, angleOffset: 0.48, len: 38, curveBend: 10 },
      { attachT: 0.84, angleOffset: -0.36, len: 27, curveBend: -7 },
    ],
  },
  {
    id: 'b-back-crown',
    prefix: 'c',
    layer: 'back',
    attachT: 0.94,
    dx: 6,
    dy: -78,
    ctrl1: { x: -14, y: -26 },
    ctrl2: { x: 14, y: -54 },
    rFactor: 0.8,
    rEnd: 1.15,
    flexDir: 1,
    swayDeg: 0.52,
    swayDuration: 6.2,
    swayDelay: 0.8,
    twigs: [
      { attachT: 0.34, angleOffset: -0.68, len: 46, curveBend: -11 },
      { attachT: 0.5, angleOffset: 0.66, len: 44, curveBend: 11 },
      { attachT: 0.74, angleOffset: -0.46, len: 28, curveBend: -7 },
    ],
  },
  {
    id: 'b-front-left',
    prefix: 'fl',
    layer: 'front',
    attachT: 0.37,
    dx: -110,
    dy: -54,
    ctrl1: { x: -32, y: -26 },
    ctrl2: { x: -78, y: -18 },
    rFactor: 0.68,
    rEnd: 1.35,
    flexDir: -1,
    swayDeg: 0.74,
    swayDuration: 5.9,
    swayDelay: 0,
    twigs: [
      { attachT: 0.51, angleOffset: 0.54, len: 42, curveBend: 11 },
      { attachT: 0.62, angleOffset: -0.54, len: 36, curveBend: -10 },
      { attachT: 0.82, angleOffset: 0.36, len: 26, curveBend: 7 },
    ],
  },
  {
    id: 'b-front-right',
    prefix: 'fr',
    layer: 'front',
    attachT: 0.51,
    dx: 110,
    dy: -66,
    ctrl1: { x: 32, y: -26 },
    ctrl2: { x: 80, y: -20 },
    rFactor: 0.68,
    rEnd: 1.35,
    flexDir: 1,
    swayDeg: 0.72,
    swayDuration: 6.4,
    swayDelay: 0.9,
    twigs: [
      { attachT: 0.42, angleOffset: -0.56, len: 42, curveBend: -11 },
      { attachT: 0.64, angleOffset: 0.5, len: 35, curveBend: 9 },
      { attachT: 0.82, angleOffset: -0.38, len: 26, curveBend: -7 },
    ],
  },
  {
    id: 'b-front-top',
    prefix: 'ft',
    layer: 'front',
    attachT: 0.78,
    dx: -54,
    dy: -72,
    ctrl1: { x: -12, y: -26 },
    ctrl2: { x: -42, y: -44 },
    rFactor: 0.76,
    rEnd: 1.2,
    flexDir: -1,
    swayDeg: 0.62,
    swayDuration: 5.6,
    swayDelay: 1.5,
    twigs: [
      { attachT: 0.36, angleOffset: 0.72, len: 44, curveBend: 11 },
      { attachT: 0.62, angleOffset: -0.58, len: 34, curveBend: -9 },
      { attachT: 0.82, angleOffset: 0.44, len: 26, curveBend: 7 },
    ],
  },
];
