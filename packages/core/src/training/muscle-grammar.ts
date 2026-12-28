import type { MuscleGroup } from "../schemas/training.ts";

interface MuscleGrammar {
  readonly label: string;
  readonly gender: "m" | "f";
  readonly plural: boolean;
}

const MUSCLE_GRAMMAR: Record<MuscleGroup, MuscleGrammar> = {
  chest: { label: "pecho", gender: "m", plural: false },
  deltoids: { label: "hombros", gender: "m", plural: true },
  triceps: { label: "tríceps", gender: "m", plural: true },
  "upper-back": { label: "espalda alta", gender: "f", plural: false },
  trapezius: { label: "trapecio", gender: "m", plural: false },
  biceps: { label: "bíceps", gender: "m", plural: true },
  forearm: { label: "antebrazo", gender: "m", plural: false },
  "lower-back": { label: "zona lumbar", gender: "f", plural: false },
  abs: { label: "abdomen", gender: "m", plural: false },
  obliques: { label: "oblicuos", gender: "m", plural: true },
  gluteal: { label: "glúteos", gender: "m", plural: true },
  quadriceps: { label: "cuádriceps", gender: "m", plural: true },
  hamstring: { label: "isquios", gender: "m", plural: true },
  calves: { label: "gemelos", gender: "m", plural: true },
};

function conjunctionBefore(nextWord: string): "y" | "e" {
  const lower = nextWord.trim().toLowerCase();
  return /^(?:i|í|hi|hí)(?!e|é)/i.test(lower) ? "e" : "y";
}

function possessiveFor(grammar: MuscleGrammar): "Tu" | "Tus" {
  return grammar.plural ? "Tus" : "Tu";
}

/**
 * Formats a grammatically correct Spanish sentence describing 1 or 2 fatigued muscles.
 * Examples:
 * - ["chest"] -> "Tu pecho sigue cansado"
 * - ["upper-back"] -> "Tu espalda alta sigue cansada"
 * - ["gluteal"] -> "Tus glúteos siguen cansados"
 * - ["gluteal", "hamstring"] -> "Tus glúteos e isquios siguen cansados"
 * - ["chest", "triceps"] -> "Tu pecho y tus tríceps siguen cansados"
 */
export function formatFatiguedMusclesSentence(muscles: readonly MuscleGroup[]): string {
  const items = muscles.slice(0, 2).map((m) => MUSCLE_GRAMMAR[m]);
  if (items.length === 0) return "";
  if (items.length === 1) {
    const first = items[0]!;
    const poss = possessiveFor(first);
    const verb = first.plural ? "siguen" : "sigue";
    const adj = first.plural
      ? first.gender === "f"
        ? "cansadas"
        : "cansados"
      : first.gender === "f"
        ? "cansada"
        : "cansado";
    return `${poss} ${first.label} ${verb} ${adj}`;
  }

  const [first, second] = items as [MuscleGrammar, MuscleGrammar];
  const allFeminine = first.gender === "f" && second.gender === "f";
  const adj = allFeminine ? "cansadas" : "cansados";

  if (first.plural === second.plural) {
    const conj = conjunctionBefore(second.label);
    return `${possessiveFor(first)} ${first.label} ${conj} ${second.label} siguen ${adj}`;
  }

  return `${possessiveFor(first)} ${first.label} y ${possessiveFor(second).toLowerCase()} ${second.label} siguen ${adj}`;
}

/**
 * Joins 1 or 2 muscle names in Spanish for pain whispers, using "e" before "i/hi".
 */
export function formatPainMusclesPhrase(muscles: readonly MuscleGroup[]): string {
  const items = muscles.slice(0, 2).map((m) => MUSCLE_GRAMMAR[m].label);
  if (items.length === 0) return "";
  if (items.length === 1) return items[0]!;
  return `${items[0]!} ${conjunctionBefore(items[1]!)} ${items[1]!}`;
}
