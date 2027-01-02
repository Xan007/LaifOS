import type { RecipeStep } from '@laifos/core';

export interface CookLabItem {
  id: string;
  group: string;
  title: string;
  tag: string;
  step: RecipeStep;
}

export const COOK_LAB_SHOWCASE: readonly CookLabItem[] = [
  {
    id: 'preheat-oven',
    group: '1. Precalentado vacío',
    title: 'Horno precalentándose vacío',
    tag: 'preheat + oven',
    step: {
      id: 'lab-preheat-oven',
      text: 'Precalienta el horno a 180 °C.',
      scene: { action: 'preheat', vessel: 'oven', seconds: 4 },
    },
  },
  {
    id: 'preheat-airfryer',
    group: '1. Precalentado vacío',
    title: 'Air fryer precalentándose vacía',
    tag: 'preheat + airfryer',
    step: {
      id: 'lab-preheat-airfryer',
      text: 'Precalienta la air fryer a 190 °C.',
      scene: { action: 'preheat', vessel: 'airfryer', seconds: 4 },
    },
  },
  {
    id: 'sift-starch',
    group: '2. Secos con tint y mantequilla derretida',
    title: 'Tamizar almidón blanco',
    tag: 'sift + powder + tint',
    step: {
      id: 'lab-sift-starch',
      text: 'Tamiza el almidón sobre el bol.',
      scene: { action: 'sift', food: 'powder', tint: '#fff6e4', vessel: 'bowl', seconds: 4 },
    },
  },
  {
    id: 'mix-cocoa',
    group: '2. Secos con tint y mantequilla derretida',
    title: 'Mezclar cacao en polvo',
    tag: 'mix + powder + tint cacao',
    step: {
      id: 'lab-mix-cocoa',
      text: 'Mezcla el cacao hasta integrar.',
      scene: { action: 'mix', food: 'powder', tint: '#7a4b38', vessel: 'bowl', seconds: 4 },
    },
  },
  {
    id: 'mix-paprika',
    group: '2. Secos con tint y mantequilla derretida',
    title: 'Mezclar páprika roja',
    tag: 'mix + powder + tint rojo',
    step: {
      id: 'lab-mix-paprika',
      text: 'Integra la páprika.',
      scene: { action: 'mix', food: 'powder', tint: '#c94932', vessel: 'bowl', seconds: 4 },
    },
  },
  {
    id: 'butter-melt',
    group: '2. Secos con tint y mantequilla derretida',
    title: 'Mantequilla derritiéndose',
    tag: 'butter plain a melted',
    step: {
      id: 'lab-butter-melt',
      text: 'Derrite la mantequilla en la sartén.',
      scene: {
        action: 'sear',
        food: 'butter',
        vessel: 'pan',
        fromFinish: 'plain',
        toFinish: 'melted',
        seconds: 4,
      },
    },
  },
  {
    id: 'press-pastry-fork',
    group: '3. Presionar y marcar sobre bandeja',
    title: 'Marcar panderito con tenedor',
    tag: 'press + pastry + fork sobre tray',
    step: {
      id: 'lab-press-pastry',
      text: 'Presiona ligeramente cada bolita con un tenedor.',
      scene: {
        action: 'press',
        food: 'pastry',
        vessel: 'tray',
        seconds: 4,
        layers: [{ object: 'fork', motion: 'press', anchor: 'tray', dy: -4 }],
      },
    },
  },
  {
    id: 'bake-tray-golden',
    group: '4. Horno y Air Fryer (antes a después)',
    title: 'Panderitos en bandeja dorándose',
    tag: 'bake + tray + plain a golden',
    step: {
      id: 'lab-bake-tray',
      text: 'Hornea en bandeja hasta dorar la base.',
      scene: {
        action: 'bake',
        food: 'pastry',
        vessel: 'tray',
        finish: 'plain',
        toFinish: 'golden',
        seconds: 4,
      },
    },
  },
  {
    id: 'bake-oven-golden',
    group: '4. Horno y Air Fryer (antes a después)',
    title: 'Panderitos en horno dorándose',
    tag: 'bake + oven + plain a golden',
    step: {
      id: 'lab-bake-oven',
      text: 'Hornea a 180 °C hasta dorar.',
      scene: {
        action: 'bake',
        food: 'pastry',
        vessel: 'oven',
        finish: 'plain',
        toFinish: 'golden',
        seconds: 4,
      },
    },
  },
  {
    id: 'airfry-shake-golden',
    group: '4. Horno y Air Fryer (antes a después)',
    title: 'Air fryer con agitado de canasta',
    tag: 'airFry + shake + plain a golden',
    step: {
      id: 'lab-airfry-shake',
      text: 'Cocina en air fryer agitando a mitad.',
      scene: {
        action: 'airFry',
        food: 'potato',
        vessel: 'airfryer',
        finish: 'plain',
        toFinish: 'golden',
        seconds: 4,
        layers: [{ object: 'potato', motion: 'shake', anchor: 'airfryer', size: 0.7 }],
      },
    },
  },
  {
    id: 'crush-spices',
    group: '5. Mortero y frasco',
    title: 'Machacar especias en mortero',
    tag: 'crush + spices + tint',
    step: {
      id: 'lab-crush-spices',
      text: 'Machaca el anís y las especias.',
      scene: { action: 'crush', food: 'spices', tint: '#9c5634', seconds: 4 },
    },
  },
  {
    id: 'chill-jar',
    group: '5. Mortero y frasco',
    title: 'Enfriar en frasco',
    tag: 'chill + jar',
    step: {
      id: 'lab-chill-jar',
      text: 'Guarda en frasco y enfría.',
      scene: { action: 'chill', food: 'fruit', vessel: 'jar', seconds: 4 },
    },
  },
  {
    id: 'rest-jar',
    group: '5. Mortero y frasco',
    title: 'Reposar masa en frasco',
    tag: 'rest + jar',
    step: {
      id: 'lab-rest-jar',
      text: 'Deja reposar tapado en un frasco.',
      scene: { action: 'rest', food: 'dough', vessel: 'jar', seconds: 4 },
    },
  },
  {
    id: 'drawing-primitives',
    group: '6. Primitivas simples y espuma',
    title: 'Primitivas en object drawing',
    tag: 'circle + ellipse + rect + line + hold',
    step: {
      id: 'lab-drawing-primitives',
      text: 'Ejemplo con formas geométricas simples.',
      scene: {
        action: 'custom',
        surface: 'clear',
        seconds: 3,
        layers: [
          {
            object: 'drawing',
            easing: 'smooth',
            shapes: [
              { type: 'ellipse', cx: 0, cy: 7, rx: 16, ry: 9, fill: '#f6d8a6', stroke: '#573748', width: 2 },
              { type: 'circle', cx: 0, cy: -5, r: 6, fill: '#ea7650', stroke: '#573748', width: 1.5 },
              { type: 'rect', x: -12, y: 12, w: 24, h: 4, rx: 2, fill: '#c77842', stroke: '#573748', width: 1.2 },
              { type: 'line', x1: -8, y1: 6, x2: 8, y2: 6, stroke: '#8a502d', width: 2 },
            ],
            frames: [
              { x: 50, y: 55, scaleX: 1, scaleY: 1, hold: 0.3 },
              { x: 50, y: 60, scaleX: 1.22, scaleY: 0.78, hold: 0.5 },
              { x: 50, y: 55, scaleX: 1, scaleY: 1 },
            ],
          },
        ],
      },
    },
  },
  {
    id: 'whisk-foamy',
    group: '6. Primitivas simples y espuma',
    title: 'Batir hasta quedar esponjoso',
    tag: 'whisk + batter + plain a foamy',
    step: {
      id: 'lab-whisk-foamy',
      text: 'Bate hasta espumar.',
      scene: {
        action: 'whisk',
        food: 'batter',
        vessel: 'bowl',
        fromFinish: 'plain',
        toFinish: 'foamy',
        seconds: 4,
      },
    },
  },
];
