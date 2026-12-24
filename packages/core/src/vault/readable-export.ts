import {
  boundarySchema,
  habitLogSchema,
  habitSchema,
  journalEntrySchema,
  phraseSchema,
  planSchema,
  todoItemSchema,
} from "../schemas/index.ts";
import type { VaultBackupContext } from "./session-types.ts";

export interface ReadableVaultExport {
  markdown: string;
  json: string;
}

/**
 * Exports decrypted user content in human-readable Markdown and JSON.
 * Strictly excludes vault_secrets, private keys, and provider API keys.
 */
export async function exportReadableVault(
  context: VaultBackupContext,
  options: { now?: () => Date } = {},
): Promise<ReadableVaultExport> {
  const { repo, meta } = context;
  const exportedAt = (options.now ?? (() => new Date()))().toISOString();

  const [journalEntries, habits, habitLogs, plans, todos, phrases, boundaries] = await Promise.all([
    repo.list("journal_entry", journalEntrySchema),
    repo.list("habit", habitSchema),
    repo.list("habit_log", habitLogSchema),
    repo.list("plan", planSchema),
    repo.list("todo_item", todoItemSchema),
    repo.list("phrase", phraseSchema),
    repo.list("boundary", boundarySchema),
  ]);

  const sortedEntries = [...journalEntries].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const payload = {
    format: "laifos-readable",
    v: 1,
    vaultId: meta.vaultId,
    exportedAt,
    journalEntries: sortedEntries.map((entry) => ({
      id: entry.id,
      title: entry.title,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      emotions: entry.emotions,
      emotionCheckIns: entry.emotionCheckIns,
      daySummary: entry.daySummary,
      plainText: entry.content.plainText,
    })),
    habits: habits.map((habit) => ({
      id: habit.id,
      name: habit.name,
      type: habit.type,
      schedule: habit.schedule,
      paused: habit.paused,
      ...(habit.whyWant?.length ? { whyWant: habit.whyWant } : {}),
      ...(habit.whyAvoid?.length ? { whyAvoid: habit.whyAvoid } : {}),
      roots: habit.roots ?? [],
    })),
    habitLogs,
    plans: plans.map((plan) => ({
      id: plan.id,
      title: plan.title,
      cadence: plan.cadence,
      stages: plan.stages.map((s) => ({
        title: s.title,
        steps: s.steps.map((st) => ({
          text: st.text,
          done: st.done,
        })),
      })),
    })),
    todos,
    phrases,
    boundaries,
  };

  const lines: string[] = [
    "# LaifOS — Exportación legible",
    "",
    `Exportado: ${exportedAt}`,
    "",
  ];

  if (phrases.length > 0) {
    lines.push("## Mis frases", "");
    for (const p of phrases) lines.push(`- ${p.text}`);
    lines.push("");
  }

  if (boundaries.length > 0) {
    lines.push("## Mis límites", "");
    for (const b of boundaries) lines.push(`- ${b.text}`);
    lines.push("");
  }

  if (sortedEntries.length > 0) {
    lines.push("## Diario", "");
    for (const entry of sortedEntries) {
      lines.push(`### ${entry.title || "Sin título"} (${entry.createdAt.slice(0, 10)})`);
      if (entry.emotions.length > 0) lines.push(`Emociones: ${entry.emotions.join(", ")}`);
      if (entry.emotionCheckIns?.length) {
        for (const checkIn of entry.emotionCheckIns) {
          if (checkIn.triggerTags?.length) {
            lines.push(`Detonantes: ${checkIn.triggerTags.join(", ")}`);
          }
          if (checkIn.helpedBy?.length) {
            lines.push(`Qué me ayudó: ${checkIn.helpedBy.join(", ")}`);
          }
        }
      }
      lines.push("", entry.content.plainText || "", "");
    }
  }

  if (habits.length > 0) {
    lines.push("## Hábitos", "");
    for (const h of habits) {
      lines.push(`### ${h.name}${h.paused ? " (pausado)" : ""}`);
      if (h.roots?.length) {
        for (const r of h.roots) {
          const kind = r.kind === "experiment" ? "Experimento" : "Fricción";
          lines.push(`- [${kind} / ${r.status}] ${r.text}`);
        }
      }
      lines.push("");
    }
  }

  if (plans.length > 0) {
    lines.push("## Planes", "");
    for (const p of plans) {
      lines.push(`### ${p.title}`);
      for (const s of p.stages) {
        lines.push(`#### ${s.title}`);
        for (const st of s.steps) lines.push(`- [${st.done ? "x" : " "}] ${st.text}`);
      }
      lines.push("");
    }
  }

  if (todos.length > 0) {
    lines.push("## Pendientes", "");
    for (const t of todos) lines.push(`- [${t.done ? "x" : " "}] ${t.text}`);
    lines.push("");
  }

  return {
    markdown: lines.join("\n").trimEnd() + "\n",
    json: JSON.stringify(payload, null, 2),
  };
}
