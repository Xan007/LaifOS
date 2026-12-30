import type { MovementPattern } from "../schemas/training.ts";

export interface BuiltInMotionCatalogEntry {
  readonly id: string;
  readonly name: string;
  readonly alias?: string;
  readonly pattern: MovementPattern;
}

/**
 * Canonical list of all 44 built-in animated calisthenics progression exercises.
 * Shared across @laifos/web, @laifos/mcp, and in-app AI tools so they never drift.
 */
export const BUILT_IN_MOTION_CATALOG: readonly BuiltInMotionCatalogEntry[] = [
  // Push horizontal (8)
  { id: "ex-wall-pushup", name: "Flexiones en pared", alias: "Wall push-up", pattern: "push_h" },
  { id: "ex-incline-pushup", name: "Flexiones inclinadas", alias: "Incline Push-up", pattern: "push_h" },
  { id: "ex-knee-pushup", name: "Flexiones de rodillas", alias: "Knee push-up", pattern: "push_h" },
  { id: "ex-pushup", name: "Flexiones normales", alias: "Push-up", pattern: "push_h" },
  { id: "ex-diamond-pushup", name: "Flexiones diamante", alias: "Diamond Push-up", pattern: "push_h" },
  { id: "ex-decline-pushup", name: "Flexiones declinadas", alias: "Decline push-up", pattern: "push_h" },
  { id: "ex-archer-pushup", name: "Flexiones arqueras", alias: "Archer push-up", pattern: "push_h" },
  { id: "ex-pseudo-planche-pushup", name: "Flexiones pseudo planche", alias: "Pseudo planche push-up", pattern: "push_h" },
  // Push vertical (5)
  { id: "ex-bench-dip", name: "Fondos en banco", alias: "Bench dip", pattern: "push_v" },
  { id: "ex-pike-pushup", name: "Flexiones en pica", alias: "Pike Push-up", pattern: "push_v" },
  { id: "ex-parallel-dip", name: "Fondos en paralelas", alias: "Parallel bar dip", pattern: "push_v" },
  { id: "ex-elevated-pike-pushup", name: "Pica con pies elevados", alias: "Elevated pike push-up", pattern: "push_v" },
  { id: "ex-wall-handstand", name: "Pino en pared", alias: "Wall handstand hold", pattern: "push_v" },
  // Pull horizontal (5)
  { id: "ex-band-row", name: "Remo con banda", alias: "Band row", pattern: "pull_h" },
  { id: "ex-high-australian-row", name: "Remo inclinado alto", alias: "Incline inverted row", pattern: "pull_h" },
  { id: "ex-australian-row", name: "Remo australiano", alias: "Inverted Row", pattern: "pull_h" },
  { id: "ex-elevated-australian-row", name: "Remo pies elevados", alias: "Elevated inverted row", pattern: "pull_h" },
  { id: "ex-archer-row", name: "Remo arquero", alias: "Archer row", pattern: "pull_h" },
  // Pull vertical (7)
  { id: "ex-dead-hang", name: "Colgado activo", alias: "Active Dead Hang", pattern: "pull_v" },
  { id: "ex-scapular-pull", name: "Tirón escapular", alias: "Scapular pull-up", pattern: "pull_v" },
  { id: "ex-assisted-pullup", name: "Dominada con apoyo", alias: "Feet assisted pull-up", pattern: "pull_v" },
  { id: "ex-negative-pullup", name: "Dominada negativa", alias: "Negative pull-up", pattern: "pull_v" },
  { id: "ex-chinup", name: "Dominada supina", alias: "Chin-up", pattern: "pull_v" },
  { id: "ex-pullup", name: "Dominadas", alias: "Pull-up", pattern: "pull_v" },
  { id: "ex-chest-to-bar", name: "Dominada pecho a barra", alias: "Chest-to-bar pull-up", pattern: "pull_v" },
  // Legs (6)
  { id: "ex-chair-squat", name: "Sentarse y levantarse", alias: "Sentadilla en silla", pattern: "legs" },
  { id: "ex-squat", name: "Sentadilla libre", alias: "Air Squat", pattern: "legs" },
  { id: "ex-reverse-lunge", name: "Zancada hacia atrás", alias: "Reverse lunge", pattern: "legs" },
  { id: "ex-bulgarian-split-squat", name: "Sentadilla búlgara", alias: "Bulgarian split squat", pattern: "legs" },
  { id: "ex-shrimp-squat", name: "Sentadilla camarón", alias: "Shrimp squat", pattern: "legs" },
  { id: "ex-assisted-pistol", name: "Pistola asistida", alias: "Assisted pistol squat", pattern: "legs" },
  // Posterior (3)
  { id: "ex-glute-bridge", name: "Puente de glúteo", alias: "Glute Bridge", pattern: "legs" },
  { id: "ex-single-leg-bridge", name: "Puente a una pierna", alias: "Single-leg glute bridge", pattern: "legs" },
  { id: "ex-calf-raise", name: "Elevación de talones", alias: "Calf raise", pattern: "legs" },
  // Core (10)
  { id: "ex-bird-dog", name: "Extensión cruzada", alias: "Bird dog", pattern: "core" },
  { id: "ex-dead-bug", name: "Bicho muerto", alias: "Dead bug", pattern: "core" },
  { id: "ex-incline-plank", name: "Plancha inclinada", alias: "Incline plank", pattern: "core" },
  { id: "ex-plank", name: "Plancha frontal", alias: "Plank", pattern: "core" },
  { id: "ex-side-plank", name: "Plancha lateral", alias: "Side plank", pattern: "core" },
  { id: "ex-hollow-hold", name: "Posición hueca", alias: "Hollow body hold", pattern: "core" },
  { id: "ex-hanging-knee-raise", name: "Rodillas colgado", alias: "Hanging knee raise", pattern: "core" },
  { id: "ex-tuck-lsit", name: "L-sit recogido", alias: "Tuck L-sit", pattern: "core" },
  { id: "ex-hanging-leg-raise", name: "Piernas colgado", alias: "Hanging leg raise", pattern: "core" },
  { id: "ex-full-lsit", name: "L-sit completo", alias: "L-sit hold", pattern: "core" },
];

export function normalizeExerciseText(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
}

let exactCatalogLookup: { ids: Set<string>; byText: Map<string, string> } | null = null;

function getExactCatalogLookup() {
  if (exactCatalogLookup) return exactCatalogLookup;
  const ids = new Set<string>();
  const byText = new Map<string, string>();
  for (const ex of BUILT_IN_MOTION_CATALOG) {
    ids.add(ex.id);
    byText.set(normalizeExerciseText(ex.name), ex.id);
    if (ex.alias) byText.set(normalizeExerciseText(ex.alias), ex.id);
  }
  exactCatalogLookup = { ids, byText };
  return exactCatalogLookup;
}

const NON_BODYWEIGHT_TOKENS = [
  "maleta",
  "mancuerna",
  "mancuernas",
  "barra olimpica",
  "kettlebell",
  "polea",
  "maquina",
  "curl",
  "biceps",
  "cuerda",
  "comba",
  "salto",
];

/** Ordered from most specific to most general so natural Spanish/English user names map cleanly. */
const PHRASE_RULES: ReadonlyArray<{ id: string; match: (t: string) => boolean }> = [
  // Push horizontal
  { id: "ex-pseudo-planche-pushup", match: (t) => t.includes("pseudo") || t.includes("planche") },
  { id: "ex-archer-pushup", match: (t) => (t.includes("flexion") || t.includes("lagartija") || t.includes("push")) && (t.includes("arquer") || t.includes("archer")) },
  { id: "ex-diamond-pushup", match: (t) => (t.includes("flexion") || t.includes("lagartija") || t.includes("push")) && (t.includes("diamante") || t.includes("diamond") || t.includes("cerrad")) },
  { id: "ex-decline-pushup", match: (t) => (t.includes("flexion") || t.includes("lagartija") || t.includes("push")) && (t.includes("declinad") || t.includes("decline") || t.includes("pies elev")) },
  { id: "ex-wall-pushup", match: (t) => (t.includes("flexion") || t.includes("lagartija") || t.includes("push")) && (t.includes("pared") || t.includes("wall")) },
  { id: "ex-incline-pushup", match: (t) => (t.includes("flexion") || t.includes("lagartija") || t.includes("push")) && (t.includes("inclinad") || t.includes("incline") || t.includes("banco") || t.includes("silla") || t.includes("mesa")) },
  { id: "ex-knee-pushup", match: (t) => (t.includes("flexion") || t.includes("lagartija") || t.includes("push")) && (t.includes("rodilla") || t.includes("knee")) },
  // Push vertical (check pike before generic push-up!)
  { id: "ex-elevated-pike-pushup", match: (t) => (t.includes("pica") || t.includes("pike")) && (t.includes("elevad") || t.includes("banco") || t.includes("elevated")) },
  { id: "ex-pike-pushup", match: (t) => t.includes("pica") || t.includes("pike") },
  { id: "ex-wall-handstand", match: (t) => t.includes("pino") || t.includes("handstand") || t.includes("parada de manos") },
  { id: "ex-bench-dip", match: (t) => (t.includes("fondo") || t.includes("dip")) && (t.includes("banco") || t.includes("silla") || t.includes("bench") || t.includes("tricep")) },
  { id: "ex-parallel-dip", match: (t) => t.includes("fondo") || t.includes("dips") || t === "dip" || t.includes("parallel dip") },
  // Generic floor push-up
  { id: "ex-pushup", match: (t) => t.includes("flexion") || t.includes("lagartija") || t.includes("push-up") || t.includes("push up") || t.includes("pushup") },
  // Pull horizontal
  { id: "ex-band-row", match: (t) => (t.includes("remo") || t.includes("row")) && (t.includes("banda") || t.includes("goma") || t.includes("band")) },
  { id: "ex-archer-row", match: (t) => (t.includes("remo") || t.includes("row")) && (t.includes("arquer") || t.includes("archer")) },
  { id: "ex-elevated-australian-row", match: (t) => (t.includes("remo") || t.includes("row")) && (t.includes("pies elev") || t.includes("elevated")) },
  { id: "ex-high-australian-row", match: (t) => (t.includes("remo") || t.includes("row")) && t.includes("alto") },
  { id: "ex-australian-row", match: (t) => (t.includes("remo") || t.includes("row")) && (t.includes("australian") || t.includes("invertid") || t.includes("barra") || t.includes("mesa") || t.includes("anilla") || t === "remo" || t === "remo inclinado") },
  // Pull vertical
  { id: "ex-dead-hang", match: (t) => t.includes("colgado") || t.includes("dead hang") || t.includes("bar hang") },
  { id: "ex-scapular-pull", match: (t) => (t.includes("escapul") || t.includes("scapular")) && (t.includes("tiron") || t.includes("barra") || t.includes("pull") || t.includes("dominada")) },
  { id: "ex-negative-pullup", match: (t) => (t.includes("dominada") || t.includes("pull")) && t.includes("negativ") },
  { id: "ex-assisted-pullup", match: (t) => (t.includes("dominada") || t.includes("pull")) && (t.includes("asistid") || t.includes("apoyo") || t.includes("banda") || t.includes("assisted")) },
  { id: "ex-chest-to-bar", match: (t) => t.includes("pecho a barra") || t.includes("chest to bar") || t.includes("chest-to-bar") },
  { id: "ex-chinup", match: (t) => t.includes("supina") || t.includes("chin-up") || t.includes("chin up") || t.includes("chinup") },
  { id: "ex-pullup", match: (t) => t.includes("dominada") || t.includes("pull-up") || t.includes("pull up") || t.includes("pullup") },
  // Legs & posterior
  { id: "ex-bulgarian-split-squat", match: (t) => t.includes("bulgar") || t.includes("split squat") },
  { id: "ex-shrimp-squat", match: (t) => t.includes("camaron") || t.includes("shrimp") },
  { id: "ex-assisted-pistol", match: (t) => t.includes("pistola") || t.includes("pistol") },
  { id: "ex-reverse-lunge", match: (t) => t.includes("zancada") || t.includes("desplante") || t.includes("estocada") || t.includes("lunge") },
  { id: "ex-chair-squat", match: (t) => (t.includes("sentadilla") || t.includes("squat") || t.includes("sentarse")) && (t.includes("silla") || t.includes("banco") || t.includes("chair")) },
  { id: "ex-squat", match: (t) => t.includes("sentadilla") || t.includes("squat") },
  { id: "ex-single-leg-bridge", match: (t) => (t.includes("puente") || t.includes("bridge")) && (t.includes("una pierna") || t.includes("single leg") || t.includes("single-leg") || t.includes("unilateral")) },
  { id: "ex-glute-bridge", match: (t) => t.includes("puente") || t.includes("glute bridge") || t.includes("hip thrust") },
  { id: "ex-calf-raise", match: (t) => t.includes("gemelo") || t.includes("talon") || t.includes("pantorrilla") || t.includes("calf") },
  // Core
  { id: "ex-bird-dog", match: (t) => t.includes("bird dog") || t.includes("bird-dog") || t.includes("extension cruzada") || t.includes("perro pajaro") },
  { id: "ex-dead-bug", match: (t) => t.includes("bicho muerto") || t.includes("dead bug") || t.includes("dead-bug") },
  { id: "ex-side-plank", match: (t) => (t.includes("plancha") || t.includes("plank")) && (t.includes("lateral") || t.includes("side")) },
  { id: "ex-incline-plank", match: (t) => (t.includes("plancha") || t.includes("plank")) && (t.includes("inclinad") || t.includes("incline") || t.includes("banco")) },
  { id: "ex-plank", match: (t) => t.includes("plancha") || t.includes("plank") },
  { id: "ex-hollow-hold", match: (t) => t.includes("hollow") || t.includes("hueca") || t.includes("hueco") },
  { id: "ex-hanging-knee-raise", match: (t) => (t.includes("rodilla") || t.includes("knee")) && (t.includes("colgad") || t.includes("barra") || t.includes("hanging") || t.includes("elevacion")) },
  { id: "ex-hanging-leg-raise", match: (t) => (t.includes("pierna") || t.includes("leg")) && (t.includes("colgad") || t.includes("barra") || t.includes("hanging")) },
  { id: "ex-tuck-lsit", match: (t) => (t.includes("l-sit") || t.includes("lsit") || t.includes("escuadra")) && (t.includes("recogid") || t.includes("tuck")) },
  { id: "ex-full-lsit", match: (t) => t.includes("l-sit") || t.includes("lsit") || t.includes("escuadra") },
];

/**
 * Resolves a saved or custom exercise to its canonical built-in motion ID
 * by exact ID, normalized name/alias, or natural Spanish/English calisthenics phrase.
 */
export function resolveBuiltInMotionId(exercise: {
  id?: string;
  name: string;
  alias?: string;
}): string | undefined {
  const { ids, byText } = getExactCatalogLookup();
  if (exercise.id && ids.has(exercise.id)) return exercise.id;

  const normName = normalizeExerciseText(exercise.name);
  if (byText.has(normName)) return byText.get(normName);

  const normAlias = exercise.alias ? normalizeExerciseText(exercise.alias) : "";
  if (normAlias && byText.has(normAlias)) return byText.get(normAlias);

  const combined = normAlias ? `${normName} ${normAlias}` : normName;
  if (NON_BODYWEIGHT_TOKENS.some((tok) => combined.includes(tok))) return undefined;

  for (const rule of PHRASE_RULES) {
    if (rule.match(combined)) return rule.id;
  }
  return undefined;
}

export function resolveExerciseMotionStatus(exercise: {
  id?: string;
  name: string;
  alias?: string;
  motionSpec?: unknown;
}): { motionStatus: "custom" | "builtin" | "none"; builtInMotionId?: string } {
  const builtInMotionId = resolveBuiltInMotionId(exercise);
  if (exercise.motionSpec) {
    return { motionStatus: "custom", ...(builtInMotionId ? { builtInMotionId } : {}) };
  }
  if (builtInMotionId) {
    return { motionStatus: "builtin", builtInMotionId };
  }
  return { motionStatus: "none" };
}
