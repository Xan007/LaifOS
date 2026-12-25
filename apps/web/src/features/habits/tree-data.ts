export type BranchLayer = 'back' | 'front';

export interface TreeBranch {
  id: string;
  layer: BranchLayer;
  pivotX: number;
  pivotY: number;
  path: string;
  twigs: string[];
  swayDeg: number;
  swayDuration: number;
  swayDelay: number;
  flexDir: 1 | -1;
}

export interface TreeSlot {
  id: string;
  branchId: string;
  layer: BranchLayer;
  x: number;
  y: number;
  stemStartX: number;
  stemStartY: number;
  angle: number;
  scale: number;
  variant: 0 | 1 | 2;
}

export const TREE_BRANCHES: readonly TreeBranch[] = [
  {
    id: 'b-back-left',
    layer: 'back',
    pivotX: 175,
    pivotY: 160,
    path: 'M175 162 Q145 142 112 126 Q86 112 68 92 Q96 112 126 122 Q154 134 176 150',
    twigs: ['M114 124 Q96 106 82 82', 'M140 136 Q128 112 126 88', 'M92 112 Q68 106 48 110'],
    swayDeg: 1.15,
    swayDuration: 6.4,
    swayDelay: 0.4,
    flexDir: -1,
  },
  {
    id: 'b-back-right',
    layer: 'back',
    pivotX: 185,
    pivotY: 152,
    path: 'M184 154 Q216 134 250 116 Q278 100 296 76 Q272 106 244 124 Q212 140 185 166',
    twigs: ['M248 118 Q262 96 276 72', 'M220 134 Q228 108 238 88', 'M268 104 Q292 104 312 96'],
    swayDeg: 1.25,
    swayDuration: 6.9,
    swayDelay: 1.2,
    flexDir: 1,
  },
  {
    id: 'b-back-crown',
    layer: 'back',
    pivotX: 180,
    pivotY: 112,
    path: 'M177 116 Q172 86 178 52 Q184 82 182 114',
    twigs: ['M177 82 Q156 66 146 42', 'M181 86 Q204 70 214 48'],
    swayDeg: 0.95,
    swayDuration: 5.8,
    swayDelay: 0.8,
    flexDir: 1,
  },
  {
    id: 'b-front-left',
    layer: 'front',
    pivotX: 176,
    pivotY: 196,
    path: 'M177 202 Q156 174 122 162 Q86 150 66 128 Q94 150 128 156 Q160 162 178 186',
    twigs: ['M124 161 Q108 144 96 124', 'M144 166 Q128 180 102 174', 'M92 146 Q72 142 56 148'],
    swayDeg: 1.35,
    swayDuration: 5.6,
    swayDelay: 0,
    flexDir: -1,
  },
  {
    id: 'b-front-right',
    layer: 'front',
    pivotX: 184,
    pivotY: 198,
    path: 'M182 206 Q198 182 232 172 Q266 160 286 138 Q264 166 230 178 Q200 188 183 216',
    twigs: ['M232 173 Q246 156 262 138', 'M212 182 Q226 190 250 186', 'M262 158 Q282 154 298 158'],
    swayDeg: 1.3,
    swayDuration: 6.1,
    swayDelay: 0.9,
    flexDir: 1,
  },
  {
    id: 'b-front-top',
    layer: 'front',
    pivotX: 179,
    pivotY: 136,
    path: 'M178 142 Q164 118 140 104 Q118 92 108 72 Q124 92 146 100 Q168 110 180 130',
    twigs: ['M144 104 Q152 84 156 64', 'M178 124 Q198 106 206 86', 'M122 92 Q104 88 88 78'],
    swayDeg: 1.05,
    swayDuration: 5.3,
    swayDelay: 1.6,
    flexDir: -1,
  },
];

// 32 organic bud positions distributed across back & front branches.
export const TREE_SLOTS: readonly TreeSlot[] = [
  { id: 'c1', branchId: 'b-back-crown', layer: 'back', x: 178, y: 42, stemStartX: 178, stemStartY: 54, angle: -8, scale: 0.96, variant: 0 },
  { id: 'c2', branchId: 'b-back-crown', layer: 'back', x: 144, y: 38, stemStartX: 150, stemStartY: 48, angle: -28, scale: 0.92, variant: 1 },
  { id: 'c3', branchId: 'b-back-crown', layer: 'back', x: 216, y: 44, stemStartX: 210, stemStartY: 54, angle: 24, scale: 0.94, variant: 2 },
  { id: 'c4', branchId: 'b-back-crown', layer: 'back', x: 162, y: 66, stemStartX: 170, stemStartY: 74, angle: -22, scale: 0.88, variant: 1 },
  { id: 'c5', branchId: 'b-back-crown', layer: 'back', x: 196, y: 68, stemStartX: 188, stemStartY: 76, angle: 20, scale: 0.9, variant: 0 },
  { id: 'ft1', branchId: 'b-front-top', layer: 'front', x: 106, y: 68, stemStartX: 112, stemStartY: 76, angle: -38, scale: 0.96, variant: 0 },
  { id: 'ft2', branchId: 'b-front-top', layer: 'front', x: 156, y: 60, stemStartX: 154, stemStartY: 70, angle: -10, scale: 0.94, variant: 2 },
  { id: 'ft3', branchId: 'b-front-top', layer: 'front', x: 208, y: 82, stemStartX: 202, stemStartY: 92, angle: 18, scale: 0.95, variant: 1 },
  { id: 'ft4', branchId: 'b-front-top', layer: 'front', x: 86, y: 76, stemStartX: 96, stemStartY: 82, angle: -48, scale: 0.9, variant: 1 },
  { id: 'ft5', branchId: 'b-front-top', layer: 'front', x: 132, y: 90, stemStartX: 140, stemStartY: 98, angle: -26, scale: 0.92, variant: 0 },
  { id: 'ft6', branchId: 'b-front-top', layer: 'front', x: 184, y: 98, stemStartX: 182, stemStartY: 110, angle: 8, scale: 0.9, variant: 2 },
  { id: 'bl1', branchId: 'b-back-left', layer: 'back', x: 66, y: 88, stemStartX: 74, stemStartY: 96, angle: -54, scale: 0.94, variant: 2 },
  { id: 'bl2', branchId: 'b-back-left', layer: 'back', x: 124, y: 84, stemStartX: 128, stemStartY: 96, angle: -18, scale: 0.9, variant: 0 },
  { id: 'bl3', branchId: 'b-back-left', layer: 'back', x: 46, y: 108, stemStartX: 56, stemStartY: 110, angle: -72, scale: 0.92, variant: 1 },
  { id: 'bl4', branchId: 'b-back-left', layer: 'back', x: 84, y: 104, stemStartX: 94, stemStartY: 112, angle: -44, scale: 0.88, variant: 0 },
  { id: 'bl5', branchId: 'b-back-left', layer: 'back', x: 112, y: 118, stemStartX: 120, stemStartY: 124, angle: -34, scale: 0.86, variant: 2 },
  { id: 'br1', branchId: 'b-back-right', layer: 'back', x: 278, y: 68, stemStartX: 270, stemStartY: 78, angle: 36, scale: 0.95, variant: 0 },
  { id: 'br2', branchId: 'b-back-right', layer: 'back', x: 238, y: 84, stemStartX: 234, stemStartY: 94, angle: 16, scale: 0.91, variant: 1 },
  { id: 'br3', branchId: 'b-back-right', layer: 'back', x: 314, y: 94, stemStartX: 302, stemStartY: 98, angle: 66, scale: 0.93, variant: 2 },
  { id: 'br4', branchId: 'b-back-right', layer: 'back', x: 294, y: 78, stemStartX: 286, stemStartY: 86, angle: 46, scale: 0.9, variant: 1 },
  { id: 'br5', branchId: 'b-back-right', layer: 'back', x: 262, y: 106, stemStartX: 254, stemStartY: 114, angle: 34, scale: 0.88, variant: 0 },
  { id: 'fl1', branchId: 'b-front-left', layer: 'front', x: 64, y: 124, stemStartX: 72, stemStartY: 132, angle: -56, scale: 0.98, variant: 1 },
  { id: 'fl2', branchId: 'b-front-left', layer: 'front', x: 96, y: 120, stemStartX: 104, stemStartY: 132, angle: -32, scale: 0.94, variant: 0 },
  { id: 'fl3', branchId: 'b-front-left', layer: 'front', x: 54, y: 148, stemStartX: 66, stemStartY: 146, angle: -68, scale: 0.95, variant: 2 },
  { id: 'fl4', branchId: 'b-front-left', layer: 'front', x: 100, y: 174, stemStartX: 112, stemStartY: 172, angle: -62, scale: 0.92, variant: 1 },
  { id: 'fl5', branchId: 'b-front-left', layer: 'front', x: 134, y: 152, stemStartX: 142, stemStartY: 160, angle: -24, scale: 0.9, variant: 0 },
  { id: 'fl6', branchId: 'b-front-left', layer: 'front', x: 78, y: 158, stemStartX: 88, stemStartY: 152, angle: -50, scale: 0.88, variant: 2 },
  { id: 'fr1', branchId: 'b-front-right', layer: 'front', x: 288, y: 134, stemStartX: 278, stemStartY: 142, angle: 54, scale: 0.98, variant: 0 },
  { id: 'fr2', branchId: 'b-front-right', layer: 'front', x: 262, y: 134, stemStartX: 254, stemStartY: 144, angle: 34, scale: 0.94, variant: 2 },
  { id: 'fr3', branchId: 'b-front-right', layer: 'front', x: 300, y: 158, stemStartX: 288, stemStartY: 156, angle: 68, scale: 0.95, variant: 1 },
  { id: 'fr4', branchId: 'b-front-right', layer: 'front', x: 252, y: 186, stemStartX: 240, stemStartY: 184, angle: 58, scale: 0.92, variant: 0 },
  { id: 'fr5', branchId: 'b-front-right', layer: 'front', x: 226, y: 164, stemStartX: 218, stemStartY: 174, angle: 24, scale: 0.9, variant: 1 },
];

export const MILESTONE_BLOSSOMS: readonly { x: number; y: number; threshold: number }[] = [
  { x: 178, y: 54, threshold: 7 },
  { x: 122, y: 102, threshold: 7 },
  { x: 244, y: 96, threshold: 15 },
  { x: 88, y: 136, threshold: 15 },
  { x: 274, y: 144, threshold: 25 },
  { x: 158, y: 76, threshold: 30 },
  { x: 204, y: 112, threshold: 30 },
];

export const LEAF_PATHS: readonly string[] = [
  'M0 2 C-13 -4 -11 -18 1 -28 C11 -16 14 -5 0 2',
  'M0 2 C-11 -6 -12 -19 -1 -27 C12 -17 12 -4 0 2',
  'M0 2 C-14 -3 -10 -16 2 -27 C10 -15 13 -6 0 2',
];
