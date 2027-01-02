import {
  boundarySchema,
  calisthenicsExerciseSchema,
  campusSchema,
  habitSchema,
  journalEntrySchema,
  phraseSchema,
  planSchema,
  shoppingListSchema,
  stageRecordSchema,
  thoughtSchema,
  todoItemSchema,
  trainingWikiNoteSchema,
  workoutTemplateSchema,
  type Stage,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";

const searchArgs = z.object({
  query: z.string().trim().min(1).max(120),
  limit: z.number().int().min(1).max(40).default(15),
}).strict();

export const SEARCH_TOOL: McpToolDef = {
  name: "laifos_search",
  description:
    "Búsqueda global rápida en toda tu bóveda de LaifOS (diario, pensamientos, pendientes, universidad, planes, hábitos, compras, entreno, frases y límites) en una sola llamada.",
  action: "read",
  entityType: "global_search",
  inputSchema: {
    type: "object",
    required: ["query"],
    properties: {
      query: { type: "string", description: "Texto o palabra clave a buscar." },
      limit: { type: "integer", minimum: 1, maximum: 40, description: "Máximo de resultados totales (1-40, defecto 15)." },
    },
  },
  execute: async (repo, rawArgs) => {
    const args = searchArgs.parse(rawArgs);
    const q = args.query.toLowerCase();
    const [
      todos,
      habits,
      entries,
      plans,
      thoughts,
      phrases,
      boundaries,
      lists,
      stageRecords,
      campusPrivate,
      campusShared,
      routines,
      exercises,
      notes,
    ] = await Promise.all([
      repo.list("todo_item", todoItemSchema),
      repo.list("habit", habitSchema),
      repo.list("journal_entry", journalEntrySchema),
      repo.list("plan", planSchema),
      repo.list("thought", thoughtSchema),
      repo.list("phrase", phraseSchema),
      repo.list("boundary", boundarySchema),
      repo.list("shopping_list", shoppingListSchema),
      repo.list("stage", stageRecordSchema),
      repo.get("campus", campusSchema, "campus-private"),
      repo.get("campus", campusSchema, "campus-shared"),
      repo.list("training_template", workoutTemplateSchema),
      repo.list("training_exercise", calisthenicsExerciseSchema),
      repo.list("training_wiki", trainingWikiNoteSchema),
    ]);

    const hits: Array<{ type: string; id: string; title: string; snippet: string; updatedAt: string }> = [];

    for (const { data } of routines) {
      if (!data.archived && data.name.toLowerCase().includes(q)) {
        hits.push({ type: "training_template", id: data.id, title: data.name, snippet: "Rutina", updatedAt: data.updatedAt });
      }
    }
    for (const { data } of exercises) {
      if ([data.name, data.alias].some((text) => text?.toLowerCase().includes(q))) {
        hits.push({ type: "training_exercise", id: data.id, title: data.name, snippet: data.cue ?? "", updatedAt: data.updatedAt });
      }
    }
    for (const { data } of notes) {
      if ([data.title, data.content].some((text) => text.toLowerCase().includes(q))) {
        hits.push({ type: "training_wiki", id: data.id, title: data.title, snippet: data.content.slice(0, 120), updatedAt: data.updatedAt });
      }
    }
    for (const e of entries) {
      const hay = `${e.data.title}\n${e.data.content.plainText}\n${e.data.emotions.join(" ")}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({
          type: "journal_entry",
          id: e.data.id,
          title: e.data.title || "Sin título",
          snippet: e.data.content.plainText.slice(0, 200),
          updatedAt: e.data.updatedAt,
        });
      }
    }
    for (const t of thoughts) {
      const postscriptsText = (t.data.postscripts ?? []).map((p) => p.text).join(" ");
      const hay = `${t.data.title}\n${t.data.body}\n${t.data.topics.join(" ")}\n${t.data.readWhen ?? ""}\n${t.data.anchorQuote ?? ""}\n${postscriptsText}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({
          type: "thought",
          id: t.data.id,
          title: t.data.title || "Escrito",
          snippet: t.data.body.slice(0, 200),
          updatedAt: t.data.updatedAt,
        });
      }
    }
    for (const todo of todos) {
      if (`${todo.data.text}\n${todo.data.note ?? ""}\n${todo.data.course ?? ""}`.toLowerCase().includes(q)) {
        hits.push({
          type: "todo_item",
          id: todo.data.id,
          title: todo.data.text,
          snippet: `${todo.data.course ? `course=${todo.data.course} ` : ""}bucket=${todo.data.bucket} done=${todo.data.done}`,
          updatedAt: todo.data.updatedAt,
        });
      }
    }
    for (const rec of stageRecords) {
      if (rec.data.id === "academic-term") continue;
      const st = rec.data as Stage;
      if (st.title.toLowerCase().includes(q)) {
        hits.push({
          type: "stage",
          id: st.id,
          title: st.title,
          snippet: `${st.kind ?? "stage"} ${st.start}..${st.end}`,
          updatedAt: st.updatedAt,
        });
      }
    }
    for (const plan of plans) {
      const stepsText = plan.data.stages.flatMap((s) => [s.title, ...s.steps.map((st) => st.text)]).join(" ");
      if (`${plan.data.title}\n${stepsText}`.toLowerCase().includes(q)) {
        hits.push({
          type: "plan",
          id: plan.data.id,
          title: plan.data.title,
          snippet: stepsText.slice(0, 200),
          updatedAt: plan.data.updatedAt,
        });
      }
    }
    for (const h of habits) {
      if (`${h.data.name}\n${h.data.contextNote ?? ""}\n${h.data.successDefinition ?? ""}`.toLowerCase().includes(q)) {
        hits.push({
          type: "habit",
          id: h.data.id,
          title: h.data.name,
          snippet: h.data.successDefinition ?? h.data.type,
          updatedAt: h.data.updatedAt,
        });
      }
    }
    for (const p of phrases) {
      if (p.data.text.toLowerCase().includes(q)) {
        hits.push({ type: "phrase", id: p.data.id, title: "Frase base", snippet: p.data.text, updatedAt: p.data.updatedAt });
      }
    }
    for (const b of boundaries) {
      if (b.data.text.toLowerCase().includes(q)) {
        hits.push({ type: "boundary", id: b.data.id, title: `Límite (${b.data.category})`, snippet: b.data.text, updatedAt: b.data.updatedAt });
      }
    }
    const activeList = lists[0]?.data;
    if (activeList) {
      for (const item of activeList.items) {
        if (`${item.name}\n${item.note ?? ""}`.toLowerCase().includes(q)) {
          hits.push({
            type: "shopping_item",
            id: item.id,
            title: item.name,
            snippet: `${item.quantity} ${item.unit} (${item.store}) inCart=${item.inCart}`,
            updatedAt: activeList.updatedAt ?? "",
          });
        }
      }
    }

    const activeCampus =
      campusPrivate && !campusPrivate.deletedAt && !campusPrivate.data.deletedAt
        ? campusPrivate.data
        : campusShared && !campusShared.deletedAt && !campusShared.data.deletedAt
          ? campusShared.data
          : null;
    if (activeCampus) {
      for (const slot of activeCampus.classes) {
        if (`${slot.title}\n${slot.room}\n${slot.teacher}`.toLowerCase().includes(q)) {
          hits.push({
            type: "university_class",
            id: slot.id,
            title: slot.title,
            snippet: `day=${slot.day} ${slot.start}-${slot.end}${slot.room ? ` (${slot.room})` : ""}${slot.teacher ? ` ${slot.teacher}` : ""}`,
            updatedAt: activeCampus.updatedAt,
          });
        }
      }
      for (const link of activeCampus.links) {
        if (`${link.title}\n${link.url}`.toLowerCase().includes(q)) {
          hits.push({
            type: "university_link",
            id: link.id,
            title: link.title,
            snippet: link.url,
            updatedAt: activeCampus.updatedAt,
          });
        }
      }
    }

    hits.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { query: args.query, count: hits.length, results: hits.slice(0, args.limit) };
  },
};
