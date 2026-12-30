import { LIVE_EDITS_ID, LIVE_WORKOUT_ID, liveWorkoutSchema, mergeLiveFrame, pendingLiveEdit } from "@laifos/core";
import { z } from "zod";
import type { McpVaultRepo } from "../vault/mcp-repo.ts";
import type { McpToolDef } from "./tools.ts";

const editSchema = z.object({
  revision: z.string().min(1).max(80),
  exercise: z.number().int().positive().optional(),
  focus: z.literal(true).optional(),
  set: z.number().int().positive().optional(),
  completed: z.boolean().optional(),
  repsOrSec: z.number().int().min(0).max(3600).optional(),
  addSet: z.literal(true).optional(),
  effort: z.enum(["easy", "target", "failure"]).optional(),
  restSeconds: z.number().int().min(0).max(600).optional(),
  restAction: z.enum(["start", "skip", "pause", "resume", "adjust"]).optional(),
  restDurationSeconds: z.number().int().min(5).max(600).optional(),
  restDeltaSeconds: z.number().int().min(-600).max(600).optional(),
  executionStyle: z.enum(["sets", "circuit"]).optional(),
  coachMessage: z.string().trim().min(1).max(240).optional(),
}).strict().refine(a => {
  const changesSet = a.completed !== undefined || a.repsOrSec !== undefined;
  const needsExercise = Boolean(a.focus || a.set !== undefined || changesSet || a.addSet || a.effort !== undefined || a.restSeconds !== undefined);
  if (needsExercise && a.exercise === undefined) return false;
  if (a.set !== undefined && !changesSet) return false;
  if (changesSet && a.set === undefined && !a.addSet) return false;
  if (a.restAction === "adjust" && a.restDeltaSeconds === undefined) return false;
  return needsExercise || a.restAction !== undefined || a.executionStyle !== undefined || a.coachMessage !== undefined;
});

async function current(repo: McpVaultRepo) {
  const [snapshot, changes] = await Promise.all([
    repo.get("training_live", liveWorkoutSchema, LIVE_WORKOUT_ID),
    repo.get("training_live", liveWorkoutSchema, LIVE_EDITS_ID),
  ]);
  const state = snapshot?.data;
  if (!state?.frame || Date.now() - Date.parse(state.updatedAt) > 6 * 3600_000) return null;
  const edit = pendingLiveEdit(state, changes?.data);
  const frame = edit ? mergeLiveFrame(state.frame, edit.base, edit.frame) : state.frame;
  return { state, frame, version: changes?.version ?? 0, revision: state.revision + "/" + (edit?.revision ?? ""), pending: !!edit };
}

export const liveTools: McpToolDef[] = [
  {
    name: "laifos_training_live_get", action: "read", entityType: "training_live",
    description: "Consulta el entreno en curso: ejercicio activo, series, estilo (sets/circuit) y descanso actual. focus y las posiciones de ejercicios y series empiezan en 1. pending indica cambios pendientes de recibir en la app.",
    inputSchema: { type: "object", properties: {} },
    async execute(repo, args) {
      z.object({}).strict().parse(args);
      const live = await current(repo);
      if (!live) return { active: false };
      const { frame, revision, pending, state } = live;
      return {
        active: true,
        revision,
        pending,
        syncedAt: state.updatedAt,
        ...(frame.templateName ? { templateName: frame.templateName } : {}),
        ...(frame.executionStyle ? { executionStyle: frame.executionStyle } : {}),
        ...(frame.rest !== undefined ? { rest: frame.rest } : {}),
        focus: frame.focus + 1,
        exercises: frame.items,
      };
    },
  },
  {
    name: "laifos_training_live", action: "write", entityType: "training_live", destructive: false,
    description: "Controla en vivo el entreno abierto sin alterar la plantilla guardada. Usa la revision de laifos_training_live_get. Indica exercise (desde 1) para enfocar (focus:true), registrar/corregir una serie (set desde 1 con completed o repsOrSec), añadir serie (addSet:true), marcar esfuerzo (effort) o ajustar restSeconds. También permite controlar el descanso activo (restAction: start|skip|pause|resume|adjust), cambiar executionStyle (sets|circuit) o enviar un aviso breve (coachMessage). Confirma en la app al terminar.",
    inputSchema: {
      type: "object", required: ["revision"],
      properties: {
        revision: { type: "string" },
        exercise: { type: "integer", minimum: 1, description: "Posición del ejercicio (empieza en 1)." },
        focus: { type: "boolean", description: "Si true, enfoca ese ejercicio en pantalla." },
        set: { type: "integer", minimum: 1, description: "Posición de la serie (empieza en 1)." },
        completed: { type: "boolean" },
        repsOrSec: { type: "integer", minimum: 0, maximum: 3600 },
        addSet: { type: "boolean", description: "Si true, añade una serie nueva al ejercicio." },
        effort: { type: "string", enum: ["easy", "target", "failure"] },
        restSeconds: { type: "integer", minimum: 0, maximum: 600, description: "Descanso por defecto para ese ejercicio." },
        restAction: { type: "string", enum: ["start", "skip", "pause", "resume", "adjust"], description: "Control en vivo del temporizador de descanso." },
        restDurationSeconds: { type: "integer", minimum: 5, maximum: 600, description: "Duración en segundos al usar restAction='start'." },
        restDeltaSeconds: { type: "integer", minimum: -600, maximum: 600, description: "Segundos a sumar o restar con restAction='adjust'." },
        executionStyle: { type: "string", enum: ["sets", "circuit"], description: "Cambia entre Uno a uno (sets) y Rotando (circuit)." },
        coachMessage: { type: "string", description: "Indicación breve de una línea para mostrar en pantalla." },
      },
    },
    async execute(repo, args) {
      const input = editSchema.parse(args);
      const live = await current(repo);
      if (!live) throw new Error("NO_ACTIVE_WORKOUT");
      if (input.revision !== live.revision) throw new Error("RECORD_CONFLICT");
      const { state, frame, version } = live;
      const next = structuredClone(frame);
      let item = undefined;
      if (input.exercise !== undefined) {
        item = next.items[input.exercise - 1];
        if (!item) throw new Error("INVALID_WORKOUT_POSITION");
        if (input.focus) next.focus = input.exercise - 1;
        if (input.restSeconds !== undefined) item.restSeconds = input.restSeconds;
        if (input.effort !== undefined) item.effort = input.effort;
        if (input.set !== undefined) {
          const set = item.sets[input.set - 1];
          if (!set) throw new Error("INVALID_WORKOUT_POSITION");
          if (input.completed !== undefined) set.completed = input.completed;
          if (input.repsOrSec !== undefined) set.repsOrSec = input.repsOrSec;
        }
        if (input.addSet) {
          const lastReps = item.sets[item.sets.length - 1]?.repsOrSec ?? 8;
          item.sets.push({
            repsOrSec: input.set === undefined && input.repsOrSec !== undefined ? input.repsOrSec : lastReps,
            completed: input.set === undefined && input.completed !== undefined ? input.completed : false,
          });
        }
      }
      if (input.executionStyle !== undefined) next.executionStyle = input.executionStyle;
      if (input.restAction !== undefined) {
        next.restCommand = {
          id: crypto.randomUUID(),
          action: input.restAction,
          ...(input.restAction === "adjust" && input.restDeltaSeconds !== undefined ? { seconds: input.restDeltaSeconds } : {}),
          ...(input.restAction === "start" && input.restDurationSeconds !== undefined ? { seconds: input.restDurationSeconds } : {}),
        };
      }
      if (input.coachMessage !== undefined) {
        next.coachMessage = { id: crypto.randomUUID(), text: input.coachMessage };
      }
      const updatedAt = new Date().toISOString();
      const revision = crypto.randomUUID();
      await repo.put("training_live", liveWorkoutSchema, {
        id: LIVE_EDITS_ID, startedAt: state.startedAt, updatedAt, revision, base: state.frame!, frame: next,
      }, { baseVersion: version, updatedAt });
      return {
        pending: true,
        revision: state.revision + "/" + revision,
        focus: next.focus + 1,
        ...(next.executionStyle ? { executionStyle: next.executionStyle } : {}),
        ...(item ? { exercise: item } : {}),
      };
    },
  },
];
