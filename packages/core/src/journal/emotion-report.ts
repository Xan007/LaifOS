import { emotionCoincidences, summarizeCoincidence } from "./emotion-coincidences.ts";
import type { JournalEntry } from "../schemas/journal.ts";
import type { EmotionVisualKind } from "./emotion-guide.ts";

export type EmotionRange = "14d" | "30d" | "90d" | "all";
export type EmotionValence = "draining" | "grounding" | "neutral";

export const DEFAULT_TRIGGER_TAGS = [
  "Dormí mal",
  "Estudio / trabajo",
  "Vínculos",
  "Exigirme de más",
  "Redes / cel",
  "Sobrecarga",
  "Entorno / ruido",
  "Sin motivo claro",
] as const;

export const DEFAULT_HELPED_TAGS = [
  "Descansar",
  "Caminar",
  "Hablar con alguien",
  "Bajar exigencia",
  "Escribir",
  "Música",
  "Estar solo",
] as const;

export interface EmotionTapestryChip {
  readonly label: string;
  readonly visualKind: EmotionVisualKind;
  readonly hue: number;
  readonly valence: EmotionValence;
  readonly entryId: string;
  readonly entryTitle: string;
  readonly triggerTags: readonly string[];
  readonly signals: readonly string[];
  readonly helpedBy: readonly string[];
  readonly triggerNote?: string;
  readonly note?: string;
  readonly helpedNote?: string;
}

export interface DayTapestryItem {
  readonly date: string;
  readonly emotions: readonly EmotionTapestryChip[];
}

export interface RankedLabelCount {
  readonly label: string;
  readonly count: number;
}

export interface TriggerImpactItem {
  readonly trigger: string;
  readonly count: number;
  readonly valence: EmotionValence;
  readonly dayCount: number;
  readonly drainingCount: number;
  readonly groundingCount: number;
  readonly emotions: readonly (RankedLabelCount & {
    readonly hue: number;
    readonly visualKind: EmotionVisualKind;
  })[];
  readonly topSignals: readonly RankedLabelCount[];
  readonly helpedBy: readonly RankedLabelCount[];
  readonly helpedNotes: readonly string[];
  readonly entries: readonly {
    readonly id: string;
    readonly title: string;
    readonly date: string;
  }[];
}

export interface EmotionProfileItem {
  readonly id: string;
  readonly label: string;
  readonly count: number;
  readonly valence: EmotionValence;
  readonly visualKind: EmotionVisualKind;
  readonly hue: number;
  readonly topSignals: readonly RankedLabelCount[];
  readonly topTriggers: readonly RankedLabelCount[];
  readonly helpedBy: readonly RankedLabelCount[];
  readonly helpedNotes: readonly string[];
  readonly recentNotes: readonly string[];
  readonly entryIds: readonly string[];
}

export interface FrequentSignalItem {
  readonly signal: string;
  readonly count: number;
  readonly emotions: readonly RankedLabelCount[];
}

export interface EmotionAnalyticsReport {
  readonly range: EmotionRange;
  readonly totalCheckIns: number;
  readonly daysWithCheckIns: number;
  readonly dayTapestry: readonly DayTapestryItem[];
  readonly drainingTriggers: readonly TriggerImpactItem[];
  readonly groundingTriggers: readonly TriggerImpactItem[];
  readonly triggerImpact: readonly TriggerImpactItem[];
  readonly emotionProfiles: readonly EmotionProfileItem[];
  readonly frequentSignals: readonly FrequentSignalItem[];
  readonly unsureCount: number;
}

export interface AnalyticsEntryLike
  extends Pick<JournalEntry, "id" | "title" | "emotions" | "emotionCheckIns" | "createdAt" | "deletedAt"> {}

export function recordedSituations(items: readonly TriggerImpactItem[]) {
  return items.filter(({ trigger }) => !["otros", "sin motivo claro"].includes(trigger.trim().toLowerCase()))
    .sort((a, b) => b.dayCount - a.dayCount);
}

function situationSummary(report: EmotionAnalyticsReport) {
  const items = recordedSituations(report.triggerImpact).slice(0, 5);
  if (!items.length) return [];
  return ["", "Situaciones anotadas antes de la emoción", ...items.map((item) => {
    const labels = item.emotions.slice(0, 3).map((e) => e.label).join(", ");
    return "- " + item.trigger + " (" + item.dayCount + (item.dayCount === 1 ? " día" : " días") + ") — " + labels;
  })];
}

/**
 * Builds a clean, sober plain-text summary ready to copy before a therapy session.
 * No clinical percentages, no jargon, zero private keys or unrelated entries.
 */
export function formatPeriodSummaryForNotes(
  report: EmotionAnalyticsReport,
  rangeLabel: string,
): string {
  if (report.totalCheckIns === 0) {
    return `Resumen emocional (${rangeLabel})\n\nAún no hay emociones registradas en este periodo.`;
  }

  const lines: string[] = [
    `Resumen emocional (${rangeLabel})`,
    `Registros en ${report.daysWithCheckIns} ${report.daysWithCheckIns === 1 ? "día" : "días"}`,
  ];

  const topEmotions = report.emotionProfiles
    .slice(0, 5)
    .map((e) => `${e.label} (${e.count})`)
    .join(", ");
  if (topEmotions) {
    lines.push("", `Emociones más presentes: ${topEmotions}`);
  }

  const pairs = emotionCoincidences(report.dayTapestry);
  if (pairs.length) lines.push("", "Coincidencias en días distintos", ...pairs.slice(0, 3).map(summarizeCoincidence));

  lines.push(...situationSummary(report));

  const repeated = report.frequentSignals.filter((signal) => signal.count > 1);
  if (repeated.length > 0) {
    lines.push(
      "",
      `Señales del cuerpo repetidas: ${repeated.slice(0, 4).map((s) => s.signal).join(", ")}`,
    );
  }

  return lines.join("\n");
}

/**
 * Formats a compact structured digest of `EmotionAnalyticsReport` for explicit-consent AI analysis.
 * Never includes full journal bodies, credentials, or unrelated vault records.
 */
export function serializeEmotionReportForAi(
  report: EmotionAnalyticsReport,
  rangeLabel: string,
): string {
  const lines = [
    `Periodo: ${rangeLabel}`,
    `Días con registros: ${report.daysWithCheckIns} (${report.totalCheckIns} registros totales)`,
  ];

  if (report.emotionProfiles.length > 0) {
    lines.push(
      "",
      "Emociones:",
      ...report.emotionProfiles.slice(0, 8).map((e) => {
        const sig = e.topSignals.slice(0, 3).map((s) => s.label).join(", ");
        const trig = e.topTriggers.slice(0, 3).map((t) => t.label).join(", ");
        const help = e.helpedBy.slice(0, 3).map((h) => h.label).join(", ");
        return `- ${e.label} (${e.count})${sig ? ` | señales: ${sig}` : ""}${trig ? ` | situaciones: ${trig}` : ""}${help ? ` | ayudó: ${help}` : ""}`;
      }),
    );
  }

  const pairs = emotionCoincidences(report.dayTapestry);
  if (pairs.length) lines.push("", "Coincidencias en días distintos", ...pairs.slice(0, 3).map(summarizeCoincidence));

  lines.push(...situationSummary(report));

  return lines.join("\n");
}
