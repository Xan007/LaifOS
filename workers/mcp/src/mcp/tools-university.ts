import {
  academicTermSchema,
  campusLinkSchema,
  campusSchema,
  classSlotSchema,
  stageKindSchema,
  stageRecordSchema,
  stageSchema,
  stageVisualSchema,
  todoItemSchema,
  type AcademicTerm,
  type Stage,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";

const universityQuery = z.object({
  course: z.string().trim().min(1).max(100).optional(),
  day: z.number().int().min(0).max(6).optional(),
  section: z.enum(["schedule", "tasks", "term", "links", "stages"]).optional(),
}).strict();

const universityUpsertArgs = z.object({
  action: z.enum(["upsert_class", "delete_class", "upsert_link", "delete_link", "set_stage", "set_term"]),
  id: z.string().min(1).max(128).optional(),
  title: z.string().trim().min(1).max(100).optional(),
  day: z.number().int().min(0).max(6).optional(),
  start: z.string().optional(),
  end: z.string().optional(),
  room: z.string().trim().max(100).optional(),
  teacher: z.string().trim().max(100).optional(),
  url: z.string().trim().max(2048).optional(),
  kind: stageKindSchema.optional(),
  visual: stageVisualSchema.optional(),
  colorHue: z.number().min(0).max(360).optional(),
  periods: z.array(z.object({ start: z.string(), end: z.string() })).min(1).optional(),
  delete: z.boolean().optional(),
}).strict();

async function loadActiveCampus(repo: Parameters<McpToolDef["execute"]>[0]) {
  const privateItem = await repo.get("campus", campusSchema, "campus-private");
  if (privateItem && !privateItem.deletedAt && !privateItem.data.deletedAt) {
    return { item: privateItem, data: privateItem.data };
  }
  const sharedItem = await repo.get("campus", campusSchema, "campus-shared");
  if (sharedItem && !sharedItem.deletedAt && !sharedItem.data.deletedAt) {
    return { item: null, data: sharedItem.data };
  }
  return { item: privateItem ?? null, data: null };
}

function normalizeCourse(value: string): string {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export const UNIVERSITY_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_university_get",
    description:
      "Consulta horario semanal, tareas activas por materia, semestre, enlaces rápidos o etapas. Usa section para leer solo una parte y ahorrar contexto. Sin filtros devuelve el resumen completo. Para tareas completadas usa laifos_todos_list(includeDone: true); para crear tareas usa laifos_todo_create.",
    action: "read",
    entityType: "campus",
    inputSchema: {
      type: "object",
      properties: {
        section: {
          type: "string",
          enum: ["schedule", "tasks", "term", "links", "stages"],
          description: "Sección específica a leer para respuestas compactas.",
        },
        course: { type: "string", description: "Nombre de la materia (sin distinguir tildes ni mayúsculas). Limita a clases y tareas activas de esa materia." },
        day: { type: "integer", minimum: 0, maximum: 6, description: "Horario de un día, lunes 0 a domingo 6." },
      },
    },
    execute: async (repo, raw) => {
      const { course, day, section } = universityQuery.parse(raw ?? {});
      const targetCourse = course ? normalizeCourse(course) : "";
      const matches = (title: string) => !targetCourse || normalizeCourse(title) === targetCourse;
      const full = !section && !course && day === undefined;
      const schedule = !section || section === "schedule";
      const tasks = section === "tasks" || (!section && day === undefined);
      if ((day !== undefined && !schedule) || (course && !schedule && !tasks)) throw new Error("INVALID_SECTION_FILTER");
      const [campusRes, stageRecords, todos] = await Promise.all([
        schedule || section === "links" ? loadActiveCampus(repo) : null,
        full || section === "term" || section === "stages" ? repo.list("stage", stageRecordSchema) : [],
        tasks ? repo.list("todo_item", todoItemSchema) : [],
      ]);
      const activeCampus = campusRes?.data;
      let term: AcademicTerm | null = null;
      const stages: Stage[] = [];
      for (const rec of stageRecords) {
        if (rec.deletedAt || rec.data.deletedAt) continue;
        if (rec.data.id === "academic-term") term = rec.data as AcademicTerm;
        else stages.push(rec.data as Stage);
      }
      stages.sort((a, b) => a.end.localeCompare(b.end));
      const activeTasks = todos
        .filter(t => !t.deletedAt && !t.data.deletedAt)
        .map((t) => t.data)
        .filter((t) => !t.done && t.course && matches(t.course))
        .map((t) => ({
          id: t.id,
          text: t.text,
          course: t.course,
          note: t.note ?? null,
          bucket: t.bucket,
          timing: t.timing ?? null,
        }));

      const firstStage = stages[0] ?? null;
      const result = {
        classes: (activeCampus?.classes ?? []).filter(slot => matches(slot.title) && (day === undefined || slot.day === day)),
        links: activeCampus?.links ?? [],
        term: term ? { start: term.start, end: term.end, periods: term.periods, updatedAt: term.updatedAt } : null,
        tasks: activeTasks,
        stages: stages.map((s) => ({
          id: s.id,
          title: s.title,
          start: s.start,
          end: s.end,
          kind: s.kind ?? "stage",
          visual: s.visual ?? "bar",
          colorHue: s.colorHue ?? null,
          updatedAt: s.updatedAt,
        })),
        updatedAt: activeCampus?.updatedAt ?? null,
        stage: firstStage
          ? {
              id: firstStage.id,
              title: firstStage.title,
              start: firstStage.start,
              end: firstStage.end,
              kind: firstStage.kind ?? "stage",
              visual: firstStage.visual ?? "bar",
              updatedAt: firstStage.updatedAt,
            }
          : null,
      };
      if (full) return result;
      if (section === "term") return { term: result.term };
      if (section === "links") return { links: result.links };
      if (section === "stages") return { stages: result.stages };
      return { ...(schedule && { classes: result.classes }), ...(tasks && { tasks: result.tasks }) };
    },
  },
  {
    name: "laifos_university_upsert",
    description:
      "Crea, edita o borra una clase del horario, un enlace rápido, las fechas/cortes del semestre (set_term) o cualquier tiempo/etapa/cuenta regresiva (set_stage con kind, visual y colorHue). Para crear clase envía title, day, start y end. Al editar clase o enlace envía solo id y cambios.",
    action: "write",
    entityType: "campus",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: {
          type: "string",
          enum: ["upsert_class", "delete_class", "upsert_link", "delete_link", "set_stage", "set_term"],
        },
        id: { type: "string", description: "Usa el id de laifos_university_get para editar o borrar. Omítelo al crear una clase o enlace." },
        title: { type: "string", description: "Nombre de la materia, enlace o tiempo/etapa." },
        day: { type: "integer", minimum: 0, maximum: 6, description: "0 = lunes .. 6 = domingo (para upsert_class)." },
        start: { type: "string", description: "Hora HH:MM (clase) o fecha YYYY-MM-DD (etapa/semestre)." },
        end: { type: "string", description: "Hora HH:MM (clase) o fecha YYYY-MM-DD (etapa/cuenta regresiva/semestre)." },
        room: { type: "string", description: "Salón o edificio (para upsert_class)." },
        teacher: { type: "string", description: "Profesor (para upsert_class)." },
        url: { type: "string", description: "URL HTTPS válida (para upsert_link)." },
        kind: { type: "string", enum: ["stage", "countdown"], description: "Para set_stage: etapa o cuenta regresiva." },
        visual: {
          type: "string",
          enum: ["bar", "ring", "orb", "dots", "hourglass", "flip"],
          description: "Estilo visual en Hoy para set_stage.",
        },
        colorHue: { type: "number", minimum: 0, maximum: 360, description: "Tono OKLCH 0-360 opcional para set_stage." },
        periods: {
          type: "array",
          description: "Cortes del semestre para set_term: [{ start: 'YYYY-MM-DD', end: 'YYYY-MM-DD' }].",
          items: {
            type: "object",
            required: ["start", "end"],
            properties: {
              start: { type: "string", format: "date", description: "Inicio del corte YYYY-MM-DD." },
              end: { type: "string", format: "date", description: "Fin del corte YYYY-MM-DD." },
            },
          },
        },
        delete: { type: "boolean", description: "Si true con set_stage o set_term, elimina el registro." },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = universityUpsertArgs.parse(rawArgs);
      const now = new Date().toISOString();

      if (args.delete && args.action !== "set_term" && args.action !== "set_stage") {
        throw new Error("USE_DELETE_CLASS_OR_DELETE_LINK");
      }
      if (args.action === "set_term") {
        const existingTerm = await repo.get("stage", academicTermSchema, "academic-term");
        if (args.delete) {
          if (!existingTerm || existingTerm.deletedAt) return { deleted: false };
          await repo.put(
            "stage",
            academicTermSchema,
            { ...existingTerm.data, updatedAt: now, deletedAt: now },
            { baseVersion: existingTerm.version, updatedAt: now, deletedAt: now },
          );
          return { deleted: true };
        }
        const nextStart = args.start ?? existingTerm?.data.start;
        const nextEnd = args.end ?? existingTerm?.data.end;
        const term = academicTermSchema.parse({
          id: "academic-term",
          start: nextStart,
          end: nextEnd,
          periods: args.periods ?? existingTerm?.data.periods ?? [{ start: nextStart, end: nextEnd }],
          updatedAt: now,
        });
        await repo.put("stage", academicTermSchema, term, {
          baseVersion: existingTerm?.version ?? 0,
          updatedAt: now,
        });
        return { term };
      }

      if (args.action === "set_stage") {
        let targetId = args.id;
        if (!targetId) {
          if (args.delete) {
            targetId = "current-stage";
          } else if (!args.kind) {
            const legacy = await repo.get("stage", stageSchema, "current-stage");
            targetId = !legacy || legacy.deletedAt ? "current-stage" : crypto.randomUUID();
          } else {
            targetId = crypto.randomUUID();
          }
        }
        const existingStage = await repo.get("stage", stageSchema, targetId);
        if (args.delete) {
          if (!existingStage || existingStage.deletedAt) return { deleted: false, id: targetId };
          await repo.put(
            "stage",
            stageSchema,
            { ...existingStage.data, updatedAt: now, deletedAt: now },
            { baseVersion: existingStage.version, updatedAt: now, deletedAt: now },
          );
          return { deleted: true, id: targetId };
        }
        const stage = stageSchema.parse({
          id: targetId,
          title: args.title ?? existingStage?.data.title,
          start: args.start ?? existingStage?.data.start ?? now.slice(0, 10),
          end: args.end ?? existingStage?.data.end,
          kind: args.kind ?? existingStage?.data.kind,
          visual: args.visual ?? existingStage?.data.visual,
          colorHue: args.colorHue ?? existingStage?.data.colorHue,
          updatedAt: now,
        });
        await repo.put("stage", stageSchema, stage, {
          baseVersion: existingStage?.version ?? 0,
          updatedAt: now,
        });
        return { stage };
      }

      const { item: existingPrivate, data: baseData } = await loadActiveCampus(repo);
      const currentClasses = baseData?.classes ?? [];
      const currentLinks = baseData?.links ?? [];

      let nextClasses = [...currentClasses];
      let nextLinks = [...currentLinks];
      let result: Record<string, unknown> = {};

      if (args.action === "upsert_class") {
        const id = args.id ?? crypto.randomUUID();
        const previous = currentClasses.find(c => c.id === id);
        const slot = classSlotSchema.parse({
          id,
          title: args.title ?? previous?.title,
          day: args.day ?? previous?.day,
          start: args.start ?? previous?.start,
          end: args.end ?? previous?.end,
          room: args.room ?? previous?.room ?? "",
          teacher: args.teacher ?? previous?.teacher ?? "",
        });
        nextClasses = [...nextClasses.filter((c) => c.id !== id), slot].sort(
          (a, b) => a.day - b.day || a.start.localeCompare(b.start),
        );
        result = { classSlot: slot };
      } else if (args.action === "delete_class") {
        if (!args.id) throw new Error("ID_REQUIRED");
        const before = nextClasses.length;
        nextClasses = nextClasses.filter((c) => c.id !== args.id);
        result = { deleted: before !== nextClasses.length, id: args.id };
      } else if (args.action === "upsert_link") {
        const id = args.id ?? crypto.randomUUID();
        const previous = currentLinks.find(l => l.id === id);
        const link = campusLinkSchema.parse({
          id,
          title: args.title ?? previous?.title,
          url: args.url ?? previous?.url,
        });
        nextLinks = [...nextLinks.filter((l) => l.id !== id), link];
        result = { link };
      } else if (args.action === "delete_link") {
        if (!args.id) throw new Error("ID_REQUIRED");
        const before = nextLinks.length;
        nextLinks = nextLinks.filter((l) => l.id !== args.id);
        result = { deleted: before !== nextLinks.length, id: args.id };
      }

      if (result.deleted === false) return result;
      const nextCampus = campusSchema.parse({
        id: "campus-private",
        classes: nextClasses,
        links: nextLinks,
        updatedAt: now,
      });
      await repo.put("campus", campusSchema, nextCampus, {
        baseVersion: existingPrivate?.version ?? 0,
        updatedAt: now,
      });
      return { ...result, classesCount: nextClasses.length, linksCount: nextLinks.length, updatedAt: now };
    },
  },
];
