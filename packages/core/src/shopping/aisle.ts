import type { PriceBookEntry } from '../schemas/shopping.ts';

type Aisle = PriceBookEntry['aisle'];

function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
}

const AISLE_PATTERNS: ReadonlyArray<readonly [Aisle, RegExp]> = [
  [
    'aseo',
    /\b(papel higienico|servilleta|servilletas|toalla|toallas|jabon|detergente|shampoo|champu|acondicionador|crema dental|pasta dental|cepillo|desodorante|cloro|limpido|desinfectante|suavizante|lavaloza|esponja|bolsa(?:s)? de basura|aseo|limpiador|panal|panales|panito|panitos|blanqueador)\b/,
  ],
  [
    'lacteos',
    /\b(leche|leches|yogur|yogurt|queso|quesos|mantequilla|margarina|crema de leche|kumis|kefir|suero|arequipe|cuajada|mozzarella|parmesano|requeson|ricotta)\b/,
  ],
  [
    'proteinas',
    /\b(pollo|pechuga|muslo|contramuslo|carne|res|cerdo|lomo|chuleta|costilla|pescado|atun|salmon|tilapia|trucha|camaron|camarones|huevo|huevos|jamon|salchicha|chorizo|tocineta|pavo|tofu|tempeh|mortadela)\b/,
  ],
  [
    'frutas_verduras',
    /\b(banano|bananos|platano|platanos|manzana|manzanas|pera|peras|uva|uvas|fresa|fresas|mora|moras|mango|mangos|papaya|pina|sandia|melon|naranja|naranjas|mandarina|limon|limones|aguacate|aguacates|tomate|tomates|cebolla|cebollas|ajo|ajos|papa|papas|yuca|ahuyama|zanahoria|zanahorias|brocoli|coliflor|espinaca|espinacas|lechuga|pepino|pimenton|cilantro|perejil|apio|champinon|champinones|calabacin|fruta|frutas|verdura|verduras|lulo|maracuya|guayaba|arandano|arandanos)\b/,
  ],
  [
    'panaderia',
    /\b(pan|panes|arepa|arepas|tortilla|tortillas|galleta|galletas|ponque|torta|croissant|tostada|tostadas|mogolla|pandebono|bunuelo|almojabana|tajado|baguette|panaderia|bizcocho)\b/,
  ],
  [
    'bebidas',
    /\b(agua|jugo|jugos|gaseosa|gaseosas|soda|cafe|te|aromatica|infusion|cerveza|vino|bebida|malta|energizante|hidratante|refresco|kombucha)\b/,
  ],
  [
    'despensa',
    /\b(arroz|lenteja|lentejas|frijol|frijoles|garbanzo|garbanzos|arveja|arvejas|pasta|espagueti|fideo|fideos|macarron|avena|harina|azucar|panela|sal|aceite|vinagre|salsa|mayonesa|mostaza|miel|mermelada|cereal|granola|mani|nuez|nueces|almendra|almendras|chia|quinoa|maiz|condimento|especia|pimienta|comino|oregano|chocolate|cacao|caldo|enlatado|conserva|pasta de tomate)\b/,
  ],
];

export function inferShoppingAisle(name: string): Aisle {
  const s = normalizeText(name);
  if (!s) return 'otros';
  for (const [aisle, pattern] of AISLE_PATTERNS) {
    if (pattern.test(s)) return aisle;
  }
  return 'otros';
}
