import prompts from "./prompts.json";

// Seven different cues per local week, available without an account or network.
export function morningPrompt(date: string) {
  const ordinal = Math.floor(Date.parse(date) / 86400000) || 0;
  const mondayIndex = ordinal + 3;
  const week = Math.floor(mondayIndex / 7);
  const choices = prompts[((week % prompts.length) + prompts.length) % prompts.length];
  const [short, text] = choices[((mondayIndex % 7) + 7) % 7];
  return { short, text };
}

export type MorningLineKind = "mcp" | "user_note" | "week" | "base" | "fallback";

export interface MorningLineResult {
  readonly text: string;
  readonly kind: MorningLineKind;
  readonly eyebrow?: string;
}

export interface MorningLineInput {
  readonly date: string;
  readonly note?: { readonly text: string; readonly source: "mcp" | "user" } | null;
  readonly phrases?: readonly string[];
  readonly selfBoundaries?: readonly string[];
  readonly weekLine?: string;
  readonly thoughtLine?: string | null;
  readonly firstClass?: { readonly title: string; readonly start: string } | null;
  readonly recentJournalLine?: string | null;
}

function clampLine(raw: string | null | undefined, max = 140): string | null {
  const clean = raw?.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

export function selectMorningLine(input: MorningLineInput): MorningLineResult {
  const prepared = clampLine(input.note?.text, 200);
  if (prepared && input.note) {
    return {
      text: prepared,
      kind: input.note.source === "mcp" ? "mcp" : "user_note",
      eyebrow: input.note.source === "mcp" ? "Nota preparada" : "Nota de hoy",
    };
  }

  const pool: MorningLineResult[] = [];

  if (input.firstClass?.title.trim() && input.firstClass.start.trim()) {
    pool.push({
      text: `Hoy tienes ${input.firstClass.title.trim()} a las ${input.firstClass.start.trim()}.`,
      kind: "week",
      eyebrow: "Tu día",
    });
  }

  const week = clampLine(input.weekLine, 96);
  if (week) pool.push({ text: week, kind: "week" });

  const thought = clampLine(input.thoughtLine, 140);
  if (thought) {
    pool.push({ text: thought, kind: "week", eyebrow: "De tus notas" });
  }

  const journal = clampLine(input.recentJournalLine, 140);
  if (journal) {
    pool.push({ text: journal, kind: "week", eyebrow: "De tu diario" });
  }

  for (const raw of input.phrases ?? []) {
    const clean = clampLine(raw, 140);
    if (clean) pool.push({ text: clean, kind: "base", eyebrow: "Mi base" });
  }

  for (const raw of input.selfBoundaries ?? []) {
    const clean = clampLine(raw, 140);
    if (clean) pool.push({ text: clean, kind: "base", eyebrow: "Mi límite" });
  }

  const ordinal = Math.abs(Math.floor(Date.parse(input.date) / 86400000)) || 0;
  if (pool.length > 0) {
    return pool[ordinal % pool.length]!;
  }

  return {
    text: morningPrompt(input.date).text,
    kind: "fallback",
    eyebrow: "Arranque",
  };
}
