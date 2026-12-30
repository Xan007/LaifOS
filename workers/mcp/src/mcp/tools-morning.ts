import {
  advanceMorning, morningClosed, morningStartDaySchema, seedMorningDay, sharedMorningId,
  type MorningStartDay,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";

const actions = ["prepare", "start", "done", "skip", "rescue", "dismiss"] as const;
const date = z.string().date();
const read = z.object({ date }).strict();
const update = read.extend({
  action: z.enum(actions),
  version: z.number().int().nonnegative(),
  note: z.string().trim().min(1).max(100).optional(),
  steps: z.array(z.string().trim().min(1).max(80)).min(2).max(4).optional(),
});
const week = read.extend({
  messages: z.array(z.string().trim().min(1).max(100).regex(/^[^\r\n]+$/)).length(7)
    .refine(lines => new Set(lines).size === 7),
});
const dateField = { type: "string", description: "Fecha local del usuario (YYYY-MM-DD)." };
function snapshot(day: MorningStartDay | undefined, version: number) {
  return { version, status: day?.status ?? "unshared", mode: day?.mode,
    note: day?.note?.text, steps: day?.steps.map(({ label, status }) => ({ label, status })) ?? [] };
}

export const MORNING_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_morning_get", action: "read", entityType: "morning_start",
    description: "Lee solo la copia compartida del arranque de esa fecha. Puede faltar progreso privado posterior.",
    inputSchema: { type: "object", properties: { date: dateField }, required: ["date"] },
    async execute(repo, raw) {
      const args = read.parse(raw);
      const item = await repo.get("morning_start", morningStartDaySchema, sharedMorningId(args.date));
      return snapshot(item?.data, item?.version ?? 0);
    },
  },
  {
    name: "laifos_morning_week", action: "write", entityType: "morning_start",
    idempotent: true, destructive: false,
    description: "Con permiso, prepara siete mañanas desde la fecha indicada. Una acción física breve por día, sin pedir abrir la app ni responder. Conserva notas y sesiones ya iniciadas. Solo se muestran en Hoy tras desbloquear.",
    inputSchema: { type: "object", required: ["date", "messages"], properties: {
      date: dateField, messages: { type: "array", minItems: 7, maxItems: 7,
        items: { type: "string", description: "Una línea distinta por día, hasta 100 caracteres." } },
    } },
    async execute(repo, raw) {
      const args = week.parse(raw);
      const prepared: string[] = [];
      const preserved: string[] = [];
      const start = Date.parse(args.date);
      for (const [offset, text] of args.messages.entries()) {
        const date = new Date(start + offset * 86400000).toISOString().slice(0, 10);
        const id = sharedMorningId(date);
        const existing = await repo.get("morning_start", morningStartDaySchema, id);
        if (existing && (existing.data.note || existing.data.status !== "pending")) {
          preserved.push(date);
          continue;
        }
        const now = new Date().toISOString();
        const day = existing?.data ?? { ...seedMorningDay(date, [], now), id, steps: [] };
        await repo.put("morning_start", morningStartDaySchema, {
          ...day, updatedAt: now, note: { source: "mcp", text, updatedAt: now },
        }, { baseVersion: existing?.version ?? 0, updatedAt: now });
        prepared.push(date);
      }
      return { prepared, preserved };
    },
  },
  {
    name: "laifos_morning_update", action: "write", entityType: "morning_start",
    description: "Tras confirmar con el usuario, usa la versión de morning_get. prepare deja una nota o 2 a 4 pasos antes de empezar. done y skip marcan solo el paso actual de la copia compartida. Nunca modifica Mi base.",
    inputSchema: { type: "object", required: ["date", "version", "action"], properties: {
      date: dateField, version: { type: "integer", minimum: 0 }, action: { type: "string", enum: actions },
      note: { type: "string", description: "Hasta 100 caracteres." },
      steps: { type: "array", items: { type: "string", description: "Hasta 80 caracteres." }, minItems: 2, maxItems: 4 },
    } },
    async execute(repo, raw) {
      const args = update.parse(raw);
      const id = sharedMorningId(args.date);
      const item = await repo.get("morning_start", morningStartDaySchema, id);
      if ((item?.version ?? 0) !== args.version) throw new Error("VERSION_CONFLICT");
      const now = new Date().toISOString();
      let day: MorningStartDay = item?.data ?? { ...seedMorningDay(args.date, [], now), id, steps: [] };
      if (morningClosed(day)) throw new Error("MORNING_CLOSED");
      if (args.action === "prepare") {
        if (!args.note && !args.steps) throw new Error("INVALID_ARGUMENTS");
        if (args.steps && day.startedAt) throw new Error("MORNING_STARTED");
        if (args.steps) day.steps = args.steps.map((label, i) => ({
          id: "shared-" + i, label, status: "pending", rescue: i < Math.min(2, args.steps!.length - 1),
        }));
        if (args.note) day.note = { source: "mcp", text: args.note, updatedAt: now };
        day.updatedAt = now;
      } else {
        if (args.note || args.steps) throw new Error("INVALID_ARGUMENTS");
        if (!day.steps.length) throw new Error("MORNING_NOT_SHARED");
        day = advanceMorning(day, args.action, now);
      }
      const saved = await repo.put("morning_start", morningStartDaySchema, day,
        { baseVersion: args.version, updatedAt: now });
      return snapshot(day, saved.version);
    },
  },
];
