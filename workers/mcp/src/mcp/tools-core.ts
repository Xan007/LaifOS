import {
  boundarySchema,
  campusSchema,
  describeTrainingLinkEs,
  evaluateWeeklyQuota,
  habitLogSchema,
  habitSchema,
  journalEntrySchema,
  phraseSchema,
  planSchema,
  shoppingListSchema,
  stageRecordSchema,
  thoughtSchema,
  todoItemSchema,
  workoutTemplateSchema,
  type AcademicTerm,
  type Stage,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";
import { buildWeeklyQuotaSummary, todayCivilDate } from "./tools-habits-helpers.ts";
import { SEARCH_TOOL } from "./tools-search.ts";
import { TODO_TOOLS } from "./tools-todos.ts";

const getTodayArgs = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).strict();

export const CORE_OVERVIEW_AND_TODO_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_get_today",
    description:
      "Panorama completo de LaifOS en una sola llamada: pendientes activos y tareas académicas, clases de universidad de hoy, semestre y etapas/cuentas regresivas, hábitos del día (con cuota semanal, hojas quemadas y vínculo con Entreno), planes activos, últimas entradas del diario, pensamientos fijados, resumen de compras y frases/límites base.",
    action: "read",
    entityType: "today_snapshot",
    inputSchema: {
      type: "object",
      properties: {
        date: { type: "string", format: "date", description: "Fecha civil YYYY-MM-DD (defecto hoy UTC)." },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = getTodayArgs.parse(rawArgs ?? {});
      const date = args.date ?? todayCivilDate();
      const [
        todos,
        habits,
        logs,
        entries,
        plans,
        thoughts,
        shoppingLists,
        phrases,
        boundaries,
        campusPrivate,
        campusShared,
        stageRecords,
        templates,
      ] = await Promise.all([
        repo.list("todo_item", todoItemSchema),
        repo.list("habit", habitSchema),
        repo.list("habit_log", habitLogSchema),
        repo.list("journal_entry", journalEntrySchema),
        repo.list("plan", planSchema),
        repo.list("thought", thoughtSchema),
        repo.list("shopping_list", shoppingListSchema),
        repo.list("phrase", phraseSchema),
        repo.list("boundary", boundarySchema),
        repo.get("campus", campusSchema, "campus-private"),
        repo.get("campus", campusSchema, "campus-shared"),
        repo.list("stage", stageRecordSchema),
        repo.list("training_template", workoutTemplateSchema),
      ]);

      const todayDay = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
      const activeCampus =
        campusPrivate && !campusPrivate.deletedAt && !campusPrivate.data.deletedAt
          ? campusPrivate.data
          : campusShared && !campusShared.deletedAt && !campusShared.data.deletedAt
            ? campusShared.data
            : null;
      let activeTerm: AcademicTerm | null = null;
      const activeStages: Stage[] = [];
      for (const rec of stageRecords) {
        if (rec.deletedAt || rec.data.deletedAt) continue;
        if (rec.data.id === "academic-term") activeTerm = rec.data as AcademicTerm;
        else activeStages.push(rec.data as Stage);
      }
      activeStages.sort((a, b) => a.end.localeCompare(b.end));
      const activeStage = activeStages[0] ?? null;
      const termActiveToday = !activeTerm || (date >= activeTerm.start && date <= activeTerm.end);
      const universityToday = termActiveToday
        ? (activeCampus?.classes ?? [])
            .filter((c) => c.day === todayDay)
            .sort((a, b) => a.start.localeCompare(b.start))
        : [];

      const allLogData = logs.map((l) => l.data);
      const templateList = templates.map((t) => t.data);
      const todayLogs = new Map(
        allLogData.filter((l) => l.date === date).map((l) => [l.habitId, l]),
      );
      const activeTodos = todos
        .filter((t) => !t.deletedAt && !t.data.deletedAt)
        .map((t) => t.data)
        .filter((t) => !t.done);
      const activeList = shoppingLists[0]?.data;
      const summarizeTodo = (t: (typeof activeTodos)[number]) => ({
        id: t.id,
        text: t.text,
        note: t.note,
        ...(t.course ? { course: t.course } : {}),
        ...(t.timing ? { timing: t.timing } : {}),
      });

      return {
        date,
        todos: {
          today: activeTodos.filter((t) => t.bucket === "today").map(summarizeTodo),
          week: activeTodos.filter((t) => t.bucket === "week").map(summarizeTodo),
          tasks: activeTodos.filter((t) => Boolean(t.course)).map(summarizeTodo),
          somedayCount: activeTodos.filter((t) => t.bucket === "someday").length,
        },
        habits: habits
          .map((h) => h.data)
          .filter((h) => !h.paused)
          .sort((a, b) => a.order - b.order)
          .map((h) => {
            const log = todayLogs.get(h.id);
            const habitLogs = allLogData.filter((l) => l.habitId === h.id);
            const quota = evaluateWeeklyQuota(h, habitLogs, date);
            return {
              id: h.id,
              name: h.name,
              type: h.type,
              pinnedToToday: h.pinnedToToday,
              todayPositive: log?.positiveCount ?? 0,
              todayNegative: log?.negativeCount ?? 0,
              leafType: log?.leafType ?? null,
              weeklyQuota: buildWeeklyQuotaSummary(quota),
              burnedCount: quota.burnedCount,
              latestBurn: quota.latestBurn,
              linkedTraining: h.linkedTraining ?? null,
              linkedTrainingLabel: describeTrainingLinkEs(h.linkedTraining, templateList),
            };
          }),
        plans: plans.map((p) => {
          const allSteps = p.data.stages.flatMap((s) => s.steps);
          const doneCount = allSteps.filter((s) => s.done).length;
          return {
            id: p.data.id,
            title: p.data.title,
            cadence: p.data.cadence,
            timing: p.data.timing ?? null,
            counted: p.data.counted ?? false,
            doneSteps: doneCount,
            totalSteps: allSteps.length,
          };
        }),
        recentJournal: entries.slice(0, 5).map((e) => ({
          id: e.data.id,
          title: e.data.title,
          emotions: e.data.emotions,
          summary: e.data.aiSummary ?? e.data.content.plainText.slice(0, 220),
          createdAt: e.data.createdAt,
        })),
        pinnedThoughts: thoughts
          .map((t) => t.data)
          .filter((t) => t.pinned)
          .slice(0, 5)
          .map((t) => ({
            id: t.id,
            title: t.title,
            readWhen: t.readWhen ?? null,
            anchorQuote: t.anchorQuote ?? null,
            tinyStep: t.tinyStep ?? null,
          })),
        shopping: activeList
          ? {
              pendingItems: activeList.items.filter((i) => !i.inCart).length,
              inCartItems: activeList.items.filter((i) => i.inCart).length,
              budgetCop: activeList.budgetCop ?? null,
            }
          : null,
        stage: activeStage
          ? { id: activeStage.id, title: activeStage.title, start: activeStage.start, end: activeStage.end, kind: activeStage.kind ?? "stage" }
          : null,
        stages: activeStages.map((s) => ({
          id: s.id,
          title: s.title,
          start: s.start,
          end: s.end,
          kind: s.kind ?? "stage",
          visual: s.visual ?? "bar",
        })),
        term: activeTerm ? { start: activeTerm.start, end: activeTerm.end, activeToday: termActiveToday } : null,
        universityToday,
        myBase: {
          phrases: phrases.map((p) => p.data).filter((p) => p.active).map((p) => p.text),
          boundaries: boundaries
            .map((b) => b.data)
            .filter((b) => b.active)
            .sort((a, b) => a.order - b.order)
            .map((b) => ({ category: b.category, text: b.text })),
        },
      };
    },
  },
  SEARCH_TOOL,
  ...TODO_TOOLS,
];
