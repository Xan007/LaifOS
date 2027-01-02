import type { CookShot, RecipeStep } from '@laifos/core';

export type Scene = Required<CookShot>;
export type Food = Scene['food'];
const actions: [RegExp, Scene['action']][] = [
  [/air ?fry|freidora de aire/, 'airFry'], [/al vapor|vaporera/, 'steam'],
  [/lav[ae]|enjuag/, 'rinse'], [/escurr|cuela|colar/, 'drain'], [/ralla/, 'grate'],
  [/\bpel[ae]/, 'peel'], [/\bpic[ao]r?\b|\bcort[ae]|troce|reban|filetea|en dados|en cubitos/, 'slice'],
  [/amas[ae]/, 'knead'], [/estira|rodillo|aplana/, 'roll'], [/licu|tritur|procesa/, 'blend'],
  [/bat[ei]|monta la|espuma/, 'whisk'], [/volte|da la vuelta|gira/, 'flip'],
  [/saltea|sofri|rehog/, 'saute'], [/\bdor[ae]|sell[ae]|frie|freir|plancha|parrilla/, 'sear'],
  [/horne|horno|gratina|\bas[ae]r?\b/, 'bake'], [/enfria|refrige|congela|nevera/, 'chill'],
  [/repos|descans|ferment|marina|leva[rd]/, 'rest'], [/fuego lento|reduce|suave hervor/, 'simmer'],
  [/hierv|hervi|ebullic|cocer|cuece/, 'boil'], [/mezcl|revuel|remue|integra|incorpora/, 'mix'],
  [/sazona|espolvorea|salpimienta|condimenta/, 'season'], [/viert|vierte|verter|agrega|anade|echa/, 'pour'],
  [/sirv|servir|disfruta/, 'serve'], [/emplata|decora|arma|monta/, 'plate'],
];
const foods: [RegExp, Food][] = [
  [/pasta|espagu|fideo|macarr/, 'pasta'], [/pollo|pechuga|pavo/, 'chicken'],
  [/pescado|salmon|atun|camaron/, 'fish'], [/carne|cerdo|filete|bistec/, 'meat'],
  [/tomate/, 'tomato'], [/zanahor/, 'carrot'], [/cebolla|ajo/, 'onion'], [/papa|patata/, 'potato'],
  [/lechuga|verdura|espinac|ensalada|hierba|cilantro|brocoli|albahaca/, 'greens'],
  [/frijol|lenteja|garbanzo/, 'beans'], [/champi|hongo|setas/, 'mushroom'], [/arroz/, 'rice'],
  [/fruta|fresa|manzana|limon|mango|platano/, 'fruit'], [/chocolat|cacao/, 'chocolate'],
  [/huevo|yema/, 'egg'], [/masa|harina/, 'dough'], [/pan\b|tostad/, 'bread'], [/salsa/, 'sauce'],
  [/queso/, 'cheese'], [/leche|crema|nata/, 'milk'], [/agua|caldo/, 'water'], [/aceite/, 'oil'],
];
const defaults: Partial<Record<Scene['action'], Food>> = {
  boil: 'water', simmer: 'sauce', pour: 'milk', whisk: 'batter', mix: 'batter', blend: 'fruit',
  knead: 'dough', roll: 'dough', bake: 'bread', airFry: 'potato', grate: 'cheese', peel: 'potato',
  rinse: 'greens', steam: 'greens', sear: 'chicken', flip: 'egg', drain: 'pasta', chill: 'fruit',
  plate: 'rice', serve: 'pasta', rest: 'dough', season: 'greens',
};
export function resolveScene(step: RecipeStep): Scene {
  const normalize = (value: string) => value
    .normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const title = normalize(step.title ?? '');
  const instruction = normalize(step.text);
  const text = [title, instruction, normalize(step.ingredients?.join(' ') ?? '')].join(' ');
  const explicit = step.scene;
  const detectAction = (value: string) => actions
    .map(([re, action]) => ({ index: value.search(re), action }))
    .filter(match => match.index >= 0)
    .sort((a, b) => a.index - b.index)[0]?.action;
  const action = explicit?.action ?? detectAction(title) ?? detectAction(instruction) ??
    (step.heat === 'horno' ? 'bake' : step.heat === 'airfryer' ? 'airFry' : step.heat === 'frio'
      ? 'chill' : step.heat ? 'simmer' : step.kind === 'passive' ? 'rest' : 'plate');
  const food = explicit?.food ?? foods.find(([re]) => re.test(title))?.[1] ??
    foods.find(([re]) => re.test(text))?.[1] ?? defaults[action] ?? 'carrot';
  const station = text + ' ' + normalize(step.track ?? '');
  return {
    surface: explicit?.surface ?? 'board',
    seconds: explicit?.seconds ?? 4,
    layers: explicit?.layers ?? [],
    covered: explicit?.covered ?? /\btapad[ao]s?\b|con tapa|\btapa la olla/.test(text),
    vessel: explicit?.vessel ?? (/sarten|wok/.test(station) ? 'pan' :
      /olla|cazo/.test(station) ? 'pot' : 'bowl'),
    action, food, hand: explicit?.hand ?? 'right',
    pace: explicit?.pace ?? (step.heat === 'bajo' || action === 'simmer' ? 'gentle' : 'regular'),
    finish: explicit?.finish ?? (action === 'sear' || action === 'bake' ? 'golden' :
      action === 'whisk' ? 'foamy' : /derrit|fundir/.test(text) ? 'melted' : 'plain'),
  };
}
