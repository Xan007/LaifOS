import type {
  CookAction,
  CookFinish,
  CookFood,
  CookLayer,
  CookShot,
  CookVessel,
  RecipeStep,
} from '@laifos/core';

export type Food = CookFood;

export interface Scene {
  action: CookAction;
  food?: CookFood;
  tint?: string;
  seconds: number;
  surface: 'board' | 'clear';
  layers: CookLayer[];
  covered: boolean;
  vessel: CookVessel;
  pace: 'gentle' | 'regular' | 'brisk';
  hand: 'left' | 'right' | 'hidden';
  finish: CookFinish;
  fromFinish: CookFinish;
  toFinish: CookFinish;
}

const actions: [RegExp, CookAction][] = [
  [/precalient|precalent/, 'preheat'],
  [/air ?fry|freidora de aire/, 'airFry'], [/al vapor|vaporera/, 'steam'],
  [/lav[ae]|enjuag/, 'rinse'], [/escurr|cuela|colar/, 'drain'], [/ralla/, 'grate'],
  [/tamiz|cernir|cierne|colador fino/, 'sift'],
  [/machac|mortero|maja\b|tritura en mortero/, 'crush'],
  [/\bpel[ae]/, 'peel'], [/\bpic[ao]r?\b|\bcort[ae]|troce|reban|filetea|en dados|en cubitos/, 'slice'],
  [/aplast|presion|marca con tenedor|forma bolitas/, 'press'],
  [/amas[ae]/, 'knead'], [/estira|rodillo|aplana/, 'roll'], [/licu|procesa/, 'blend'],
  [/bat[ei]|monta la|espuma/, 'whisk'], [/volte|da la vuelta|gira/, 'flip'],
  [/saltea|sofri|rehog/, 'saute'], [/\bdor[ae]|sell[ae]|frie|freir|plancha|parrilla/, 'sear'],
  [/horne|horno|gratina|\bas[ae]r?\b/, 'bake'], [/enfria|refrige|congela|nevera/, 'chill'],
  [/repos|descans|ferment|marina|leva[rd]/, 'rest'], [/fuego lento|reduce|suave hervor/, 'simmer'],
  [/hierv|hervi|ebullic|cocer|cuece/, 'boil'], [/mezcl|revuel|remue|integra|incorpora/, 'mix'],
  [/sazona|espolvorea|salpimienta|condimenta/, 'season'], [/viert|vierte|verter|agrega|anade|echa/, 'pour'],
  [/sirv|servir|disfruta/, 'serve'], [/emplata|decora|arma|monta/, 'plate'],
];

const foods: [RegExp, CookFood][] = [
  [/pasta|espagu|fideo|macarr/, 'pasta'], [/pollo|pechuga|pavo/, 'chicken'],
  [/pescado|salmon|atun|camaron/, 'fish'], [/carne|cerdo|filete|bistec/, 'meat'],
  [/tomate/, 'tomato'], [/zanahor/, 'carrot'], [/cebolla|ajo/, 'onion'], [/papa|patata/, 'potato'],
  [/lechuga|verdura|espinac|ensalada|hierba|cilantro|brocoli|albahaca/, 'greens'],
  [/frijol|lenteja|garbanzo/, 'beans'], [/champi|hongo|setas/, 'mushroom'], [/arroz/, 'rice'],
  [/fruta|fresa|manzana|limon|mango|platano/, 'fruit'], [/chocolat|cacao/, 'chocolate'],
  [/huevo|yema/, 'egg'], [/mantequill|margarina/, 'butter'],
  [/galleta|panderit|panecill|bizcoch|bolita|reposteria/, 'pastry'],
  [/especia|anis|canela|paprika|comino|oregano|pimienta|curcuma/, 'spices'],
  [/almidon|maicena|azucar|polvo de hornear|panela|bicarbonato/, 'powder'],
  [/masa|harina/, 'dough'], [/pan\b|tostad/, 'bread'], [/salsa/, 'sauce'],
  [/queso/, 'cheese'], [/leche|crema|nata/, 'milk'], [/agua|caldo/, 'water'], [/aceite/, 'oil'],
];

const defaults: Partial<Record<CookAction, CookFood>> = {
  boil: 'water', simmer: 'sauce', pour: 'milk', whisk: 'batter', mix: 'batter', blend: 'fruit',
  knead: 'dough', roll: 'dough', bake: 'bread', airFry: 'potato', grate: 'cheese', peel: 'potato',
  rinse: 'greens', steam: 'greens', sear: 'chicken', flip: 'egg', drain: 'pasta', chill: 'fruit',
  plate: 'rice', serve: 'pasta', rest: 'dough', season: 'greens',
  press: 'pastry', sift: 'powder', crush: 'spices',
};

function detectVessel(explicit: CookShot['vessel'], action: CookAction, station: string, heat?: RecipeStep['heat']): CookVessel {
  if (explicit) return explicit;
  if (/air ?fry|freidora de aire/.test(station)) return 'airfryer';
  if (/bandeja|lata\b|charola|papel (?:de )?horno|papel manteca/.test(station)) return 'tray';
  if (/frasco|tarro/.test(station)) return 'jar';
  if (/sarten|wok/.test(station)) return 'pan';
  if (/olla|cazo/.test(station)) return 'pot';
  if (action === 'preheat') return heat === 'airfryer' ? 'airfryer' : 'oven';
  if (action === 'airFry') return 'airfryer';
  if (action === 'bake') return 'oven';
  if (/horno/.test(station)) return 'oven';
  return 'bowl';
}

export function resolveScene(step: RecipeStep): Scene {
  const normalize = (value: string) => value
    .normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const title = normalize(step.title ?? '');
  const instruction = normalize(step.text);
  const text = [title, instruction, normalize(step.ingredients?.join(' ') ?? '')].join(' ');
  const explicit = step.scene;
  const detectAction = (value: string) => actions
    .map(([re, action]) => ({ index: value.search(re), action }))
    .filter((match) => match.index >= 0)
    .sort((a, b) => a.index - b.index)[0]?.action;
  const action: CookAction = explicit?.action ?? detectAction(title) ?? detectAction(instruction) ??
    (step.heat === 'horno' ? 'bake' : step.heat === 'airfryer' ? 'airFry' : step.heat === 'frio'
      ? 'chill' : step.heat ? 'simmer' : step.kind === 'passive' ? 'rest' : 'plate');
  const food = action === 'preheat'
    ? explicit?.food
    : explicit?.food ?? foods.find(([re]) => re.test(title))?.[1] ??
      foods.find(([re]) => re.test(text))?.[1] ?? defaults[action] ?? 'carrot';
  const station = text + ' ' + normalize(step.track ?? '');
  const vessel = detectVessel(explicit?.vessel, action, station, step.heat);
  const inferredFinish: CookFinish = action === 'sear' || action === 'bake' ? 'golden' :
    action === 'whisk' ? 'foamy' : /derrit|fundir/.test(text) ? 'melted' : 'plain';
  const fromFinish: CookFinish = explicit?.fromFinish ?? explicit?.finish ?? (explicit?.toFinish ? 'plain' : inferredFinish);
  const toFinish: CookFinish = explicit?.toFinish ?? fromFinish;
  return {
    surface: explicit?.surface ?? 'board',
    seconds: explicit?.seconds ?? 4,
    layers: explicit?.layers ?? [],
    covered: explicit?.covered ?? /\btapad[ao]s?\b|con tapa|\btapa la olla/.test(text),
    vessel,
    action,
    food,
    tint: explicit?.tint,
    hand: explicit?.hand ?? 'right',
    pace: explicit?.pace ?? (step.heat === 'bajo' || action === 'simmer' ? 'gentle' : 'regular'),
    finish: fromFinish,
    fromFinish,
    toFinish,
  };
}
