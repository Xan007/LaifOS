import {
  ACTIVE_COOK_SESSION_ID,
  aisles,
  applyCookCompletion,
  cookActiveSwapSchema,
  cookHeatSchema,
  cookSceneSchema,
  cookSessionSchema,
  cookTrackColorSchema,
  createTimerSeconds,
  deriveRecipeTracks,
  extendTimer,
  inferShoppingAisle,
  remainingTimerMs,
  resolveStepDependencies,
  shoppingGroupSchema,
  stepIngredientRefSchema,
  stepRemindersToTimerReminders,
  stepTroubleshootingSchema,
  stores,
  toggleTimer,
  units,
  type CookCoachMessage,
  type CookSession,
  type CookTimer,
  type RecipeStep,
  type ShoppingGroup,
  type StepTimeDelta,
} from "@laifos/core";
import { sceneInput } from "./cook-scene.ts";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";

const stepReminderInput = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    atSeconds: z.number().int().min(1).max(86400).optional(),
    beforeEndSeconds: z.number().int().min(1).max(86400).optional(),
    message: z.string().trim().min(1).max(200),
    speak: z.boolean().optional(),
  })
  .refine((r) => r.atSeconds != null || r.beforeEndSeconds != null, {
    message: "Reminder requires atSeconds or beforeEndSeconds",
  });

const trackInput = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(60),
  color: cookTrackColorSchema.optional(),
});

const liveStepInput = z.object({
  id: z.string().min(1).max(128).optional(),
  title: z.string().trim().min(1).max(120).optional(),
  text: z.string().trim().min(1).max(600),
  ingredients: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
  ingredientRefs: z.array(stepIngredientRefSchema).max(20).optional(),
  troubleshooting: z.array(stepTroubleshootingSchema).max(5).optional(),
  scene: cookSceneSchema.optional(),
  visualCue: z.string().trim().min(1).max(300).optional(),
  tip: z.string().trim().min(1).max(240).optional(),
  durationMinutes: z.number().int().min(1).max(1440).optional(),
  durationSeconds: z.number().int().min(5).max(86400).optional(),
  track: z.string().trim().min(1).max(60).optional(),
  kind: z.enum(["active", "passive", "checkpoint"]).optional(),
  parallelWith: z.array(z.string().trim().min(1).max(128)).max(12).optional(),
  dependsOn: z.array(z.string().trim().min(1).max(128)).max(12).optional(),
  timerLabel: z.string().trim().min(1).max(80).optional(),
  autoStartTimer: z.boolean().optional(),
  heat: cookHeatSchema.optional(),
  temperatureC: z.number().int().min(-30).max(400).optional(),
  rounds: z.number().int().min(2).max(12).optional(),
  roundLabel: z.string().trim().min(1).max(32).optional(),
  smartExtendSeconds: z.number().int().min(10).max(3600).optional(),
  reminders: z.array(stepReminderInput).max(8).optional(),
});

const patchStepInput = liveStepInput.partial().extend({
  clearScene: z.boolean().optional(),
  id: z.string().min(1).max(128),
}).refine(patch => !(patch.scene && patch.clearScene), "Choose scene or clearScene");

const startTimerInput = z.object({
  id: z.string().min(1).max(128).optional(),
  label: z.string().trim().min(1).max(120),
  seconds: z.number().int().min(5).max(86400),
  stepId: z.string().min(1).max(128).optional(),
  track: z.string().trim().min(1).max(60).optional(),
  smartExtendSeconds: z.number().int().min(10).max(3600).optional(),
  rounds: z.number().int().min(2).max(12).optional(),
  roundLabel: z.string().trim().min(1).max(32).optional(),
  reminders: z.array(stepReminderInput).max(8).optional(),
});

const extendTimerInput = z
  .object({
    timerId: z.string().min(1).max(128).optional(),
    label: z.string().trim().min(1).max(120).optional(),
    deltaSeconds: z.number().int().min(-3600).max(14400),
  })
  .refine((x) => Boolean(x.timerId || x.label), { message: "timerId or label required" });

const pushMessageInput = z.object({
  text: z.string().trim().min(1).max(400),
  tone: z.enum(["info", "warning", "urgent", "tip"]).default("info"),
  speak: z.boolean().default(true),
  actionTimerSeconds: z.number().int().min(5).max(86400).optional(),
  actionTimerLabel: z.string().trim().min(1).max(80).optional(),
  actionExtendTimerId: z.string().trim().min(1).max(128).optional(),
  actionStepId: z.string().trim().min(1).max(128).optional(),
});

const adHocItemInput = z.object({
  name: z.string().trim().min(1).max(160),
  quantity: z.number().positive().max(100000).default(1),
  unit: units.default("und"),
  aisle: aisles.default("otros"),
  store: stores.optional(),
});

const cookLiveArgs = z.object({
  action: z.enum(["get", "start", "update", "finish"]).default("get"),
  groupId: z.string().min(1).max(128).optional(),
  recipeName: z.string().trim().min(1).max(160).optional(),
  scale: z.number().positive().max(20).optional(),
  saveAsRecipe: z.boolean().optional(),
  tracks: z.array(trackInput).max(12).optional(),
  equipment: z.array(z.string().trim().min(1).max(80)).max(16).optional(),
  applySwaps: z.array(cookActiveSwapSchema).max(16).optional(),
  actualServings: z.number().positive().max(100).optional(),
  note: z.string().trim().min(1).max(240).optional(),
  applyCalibrations: z.boolean().optional(),
  steps: z.array(liveStepInput).max(40).optional(),
  items: z.array(adHocItemInput).max(60).optional(),
  activeStepId: z.string().min(1).max(128).optional(),
  setActiveStepId: z.string().min(1).max(128).optional(),
  activeTrack: z.string().trim().min(1).max(60).optional(),
  setActiveTrack: z.string().trim().min(1).max(60).optional(),
  completeStepIds: z.array(z.string().min(1).max(128)).max(40).optional(),
  uncompleteStepIds: z.array(z.string().min(1).max(128)).max(40).optional(),
  activeStepIds: z.array(z.string().min(1).max(128)).max(24).optional(),
  startTimers: z.array(startTimerInput).max(12).optional(),
  pauseTimerIds: z.array(z.string().min(1).max(128)).max(12).optional(),
  resumeTimerIds: z.array(z.string().min(1).max(128)).max(12).optional(),
  removeTimerIds: z.array(z.string().min(1).max(128)).max(12).optional(),
  extendTimers: z.array(extendTimerInput).max(12).optional(),
  pushMessages: z.array(pushMessageInput).max(6).optional(),
  patchSteps: z.array(patchStepInput).max(20).optional(),
  addSteps: z.array(liveStepInput).max(20).optional(),
  setVoiceEnabled: z.boolean().optional(),
  setAutoStartTimers: z.boolean().optional(),
});

function toRecipeStep(s: z.infer<typeof liveStepInput>): RecipeStep {
  return {
    id: s.id ?? crypto.randomUUID(),
    ...(s.title ? { title: s.title } : {}),
    text: s.text,
    ...(s.ingredients?.length ? { ingredients: s.ingredients } : {}),
    ...(s.ingredientRefs?.length ? { ingredientRefs: s.ingredientRefs } : {}),
    ...(s.troubleshooting?.length ? { troubleshooting: s.troubleshooting } : {}),
    ...(s.scene ? { scene: s.scene } : {}),
    ...(s.visualCue ? { visualCue: s.visualCue } : {}),
    ...(s.tip ? { tip: s.tip } : {}),
    ...(s.durationMinutes !== undefined ? { durationMinutes: s.durationMinutes } : {}),
    ...(s.durationSeconds !== undefined ? { durationSeconds: s.durationSeconds } : {}),
    ...(s.track ? { track: s.track } : {}),
    ...(s.kind ? { kind: s.kind } : {}),
    ...(s.parallelWith?.length ? { parallelWith: s.parallelWith } : {}),
    ...(s.dependsOn?.length ? { dependsOn: s.dependsOn } : {}),
    ...(s.timerLabel ? { timerLabel: s.timerLabel } : {}),
    ...(s.autoStartTimer !== undefined ? { autoStartTimer: s.autoStartTimer } : {}),
    ...(s.heat ? { heat: s.heat } : {}),
    ...(s.temperatureC !== undefined ? { temperatureC: s.temperatureC } : {}),
    ...(s.rounds !== undefined ? { rounds: s.rounds } : {}),
    ...(s.roundLabel ? { roundLabel: s.roundLabel } : {}),
    ...(s.smartExtendSeconds !== undefined ? { smartExtendSeconds: s.smartExtendSeconds } : {}),
    ...(s.reminders?.length ? { reminders: s.reminders } : {}),
  };
}

function matchesTimerRef(timer: CookTimer, ref: string): boolean {
  const norm = ref.trim().toLowerCase();
  return timer.id === ref || timer.label.trim().toLowerCase() === norm;
}

function formatSessionSummary(session: CookSession, group: ShoppingGroup | null, nowMs: number) {
  const steps = group?.steps ?? session.adHocSteps ?? [];
  const tracks = deriveRecipeTracks({ tracks: group?.tracks ?? session.tracks, steps });
  const doneSet = new Set(session.completedStepIds);
  const runningStepSet = new Set(
    session.timers
      .filter((t) => t.stepId && t.pausedRemainingMs == null && remainingTimerMs(t, nowMs) > 0)
      .map((t) => t.stepId!),
  );

  return {
    session: {
      id: session.id,
      groupId: session.groupId,
      recipeName: session.recipeName,
      scale: session.scale,
      status: session.status,
      activeStepId: session.activeStepId,
      activeTrack: session.activeTrack,
      voiceEnabled: session.voiceEnabled ?? false,
      autoStartTimers: session.autoStartTimers ?? false,
      updatedBy: session.updatedBy,
      updatedAt: session.updatedAt,
    },
    equipment: group?.equipment ?? session.equipment ?? [],
    activeSwaps: session.activeSwaps ?? [],
    tracks,
    steps: steps.map((s, idx) => {
      const dep = resolveStepDependencies(s, steps, session.completedStepIds, session.timers, nowMs);
      return {
        index: idx,
        id: s.id,
        title: s.title,
        text: s.text,
        scene: s.scene,
        tip: s.tip,
        track: s.track,
        kind: s.kind ?? "active",
        completed: doneSet.has(s.id),
        running: runningStepSet.has(s.id) || session.activeStepIds.includes(s.id),
        dependenciesReady: dep.ready,
        waitingFor: dep.waiting.map((w) => ({
          stepId: w.stepId,
          label: w.label,
          remainingSeconds: w.remainingMs != null ? Math.ceil(w.remainingMs / 1000) : undefined,
        })),
      };
    }),
    timers: session.timers.map((t) => {
      const remMs = remainingTimerMs(t, nowMs);
      return {
        id: t.id,
        label: t.label,
        track: t.track,
        stepId: t.stepId,
        remainingSeconds: Math.ceil(remMs / 1000),
        totalSeconds: t.totalMs ? Math.round(t.totalMs / 1000) : undefined,
        isPaused: t.pausedRemainingMs != null,
        isDone: t.pausedRemainingMs == null && remMs === 0,
        pendingReminders: (t.reminders ?? [])
          .filter((r) => !r.fired)
          .map((r) => ({
            id: r.id,
            message: r.message,
            atSeconds: r.atElapsedMs ? Math.round(r.atElapsedMs / 1000) : undefined,
            beforeEndSeconds: r.beforeEndMs ? Math.round(r.beforeEndMs / 1000) : undefined,
          })),
      };
    }),
    unreadMessages: session.coachMessages.filter((m) => !m.dismissedAt),
  };
}

export const SHOPPING_COOK_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_cook_live",
    title: "Modo Cocina en vivo",
    description:
      "Controla en vivo el Modo Cocina 1:1 (get, start, update, finish): hilos paralelos, temporizadores con avisos intermedios, pasos y mensajes hablados. Consulta laifos_cook_animation para diseñar los dibujos. Crea animaciones JSON en steps[].scene o reemplázalas con patchSteps[].scene y el id de paso. Para guardar recetas permanentes usa laifos_shopping_groups.",
    action: "write",
    entityType: "cook_session",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: {
          type: "string",
          enum: ["get", "start", "update", "finish"],
          description: "get=leer estado al segundo, start=iniciar cocina, update=modificar en vivo, finish=terminar.",
        },
        groupId: { type: "string", description: "ID de receta guardada para action='start'." },
        recipeName: { type: "string", description: "Nombre de receta guardada o improvisada." },
        scale: { type: "number", description: "Multiplicador de porciones (ej. 1 o 2)." },
        saveAsRecipe: { type: "boolean", description: "Si es true en start improvisado, guarda la receta permanentemente." },
        tracks: {
          type: "array",
          description: "Hilos/estaciones paralelas (ej. Olla, Sartén, Horno).",
          items: {
            type: "object",
            required: ["id", "label"],
            properties: {
              id: { type: "string" },
              label: { type: "string" },
              color: { type: "string", enum: ["sage", "amber", "sky", "terracotta", "plum", "slate"] },
            },
          },
        },
        equipment: { type: "array", items: { type: "string" }, description: "Utensilios necesarios para el mise en place." },
        applySwaps: {
          type: "array",
          description: "Sustituciones activas en caliente.",
          items: {
            type: "object",
            required: ["originalName", "replacementName"],
            properties: {
              originalName: { type: "string" },
              replacementName: { type: "string" },
              amountText: { type: "string" },
              ratio: { type: "number" },
              note: { type: "string" },
              durationDeltaSeconds: { type: "integer" },
            },
          },
        },
        actualServings: { type: "number", description: "Porciones reales obtenidas al finalizar (action='finish')." },
        note: { type: "string", description: "Nota post-cocina al finalizar (action='finish')." },
        applyCalibrations: { type: "boolean", description: "Aplicar ajustes de tiempo recomendados al finalizar." },
        steps: {
          type: "array",
          description: "Pasos cortos para sesión improvisada (action='start').",
          items: {
            type: "object",
            required: ["text"],
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              text: { type: "string" },
              ingredients: { type: "array", items: { type: "string" } },
              scene: sceneInput,
              visualCue: { type: "string" },
              tip: { type: "string" },
              durationMinutes: { type: "integer", minimum: 1, maximum: 1440 },
              durationSeconds: { type: "integer", minimum: 5, maximum: 86400 },
              track: { type: "string" },
              kind: { type: "string", enum: ["active", "passive", "checkpoint"] },
              parallelWith: { type: "array", items: { type: "string" } },
              dependsOn: { type: "array", items: { type: "string" } },
              timerLabel: { type: "string" },
              autoStartTimer: { type: "boolean" },
              reminders: {
                type: "array",
                items: {
                  type: "object",
                  required: ["message"],
                  properties: {
                    atSeconds: { type: "integer", minimum: 1 },
                    beforeEndSeconds: { type: "integer", minimum: 1 },
                    message: { type: "string" },
                    speak: { type: "boolean" },
                  },
                },
              },
            },
          },
        },
        items: {
          type: "array",
          description: "Ingredientes para sesión improvisada.",
          items: {
            type: "object",
            required: ["name"],
            properties: {
              name: { type: "string" },
              quantity: { type: "number" },
              unit: { type: "string", enum: ["und", "g", "kg", "ml", "l", "paq"] },
              aisle: {
                type: "string",
                enum: ["proteinas", "frutas_verduras", "despensa", "lacteos", "bebidas", "aseo", "panaderia", "otros"],
              },
              store: { type: "string", enum: ["exito", "ara", "d1", "fruver", "otro"] },
            },
          },
        },
        activeStepId: { type: "string", description: "ID del paso a enfocar en pantalla." },
        activeTrack: { type: "string", description: "ID del hilo paralelo a enfocar." },
        completeStepIds: { type: "array", items: { type: "string" }, description: "IDs de pasos a marcar como hechos." },
        uncompleteStepIds: { type: "array", items: { type: "string" } },
        activeStepIds: { type: "array", items: { type: "string" } },
        startTimers: {
          type: "array",
          description: "Temporizadores paralelos a iniciar (duration en segundos, opcionales reminders intermedios).",
          items: {
            type: "object",
            required: ["label", "seconds"],
            properties: {
              id: { type: "string" },
              label: { type: "string" },
              seconds: { type: "integer", minimum: 5, maximum: 86400, description: "Duración en segundos (ej. 360 = 6 min)." },
              stepId: { type: "string" },
              track: { type: "string" },
              smartExtendSeconds: { type: "integer", minimum: 10, maximum: 3600, description: "Tiempo extra sugerido para botón +Xm." },
              rounds: { type: "integer", minimum: 2, maximum: 12, description: "Lados/tandas (ej. 2)." },
              roundLabel: { type: "string" },
              reminders: {
                type: "array",
                items: {
                  type: "object",
                  required: ["message"],
                  properties: {
                    atSeconds: { type: "integer", minimum: 1 },
                    beforeEndSeconds: { type: "integer", minimum: 1 },
                    message: { type: "string" },
                    speak: { type: "boolean" },
                  },
                },
              },
            },
          },
        },
        pauseTimerIds: { type: "array", items: { type: "string" }, description: "ID o etiqueta de timers a pausar." },
        resumeTimerIds: { type: "array", items: { type: "string" }, description: "ID o etiqueta de timers a reanudar." },
        removeTimerIds: { type: "array", items: { type: "string" }, description: "ID o etiqueta de timers a quitar." },
        extendTimers: {
          type: "array",
          description: "Sumar o restar segundos a timers activos (por timerId o label).",
          items: {
            type: "object",
            required: ["deltaSeconds"],
            properties: {
              timerId: { type: "string" },
              label: { type: "string" },
              deltaSeconds: { type: "integer", description: "Segundos a sumar (positivo) o restar (negativo)." },
            },
          },
        },
        pushMessages: {
          type: "array",
          description: "Avisos cortos en vivo (1 línea) para mostrar y leer en voz alta; puede incluir botón 1-toque de tiempo extra o salto de paso.",
          items: {
            type: "object",
            required: ["text"],
            properties: {
              text: { type: "string" },
              tone: { type: "string", enum: ["info", "warning", "urgent", "tip"] },
              speak: { type: "boolean" },
              actionTimerSeconds: { type: "integer", minimum: 5, maximum: 86400, description: "Botón 1-toque para iniciar/sumar este tiempo (s)." },
              actionTimerLabel: { type: "string" },
              actionExtendTimerId: { type: "string", description: "Si se indica, el botón suma actionTimerSeconds a este timer." },
              actionStepId: { type: "string", description: "Botón 1-toque para saltar a este paso." },
            },
          },
        },
        patchSteps: {
          type: "array",
          description: "Editar pasos existentes de la receta activa en vivo.",
          items: {
            type: "object",
            required: ["id"],
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              text: { type: "string" },
              ingredients: { type: "array", items: { type: "string" } },
              clearScene: { type: "boolean", description: "Quita la animación personalizada y recupera la automática." },
              scene: sceneInput,
              visualCue: { type: "string" },
              tip: { type: "string" },
              durationMinutes: { type: "integer", minimum: 1, maximum: 1440 },
              durationSeconds: { type: "integer", minimum: 5, maximum: 86400 },
              track: { type: "string" },
              kind: { type: "string", enum: ["active", "passive", "checkpoint"] },
              parallelWith: { type: "array", items: { type: "string" } },
              dependsOn: { type: "array", items: { type: "string" } },
              timerLabel: { type: "string" },
              autoStartTimer: { type: "boolean" },
            },
          },
        },
        addSteps: {
          type: "array",
          description: "Añadir nuevos pasos en vivo a la receta activa.",
          items: {
            type: "object",
            required: ["text"],
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              text: { type: "string" },
              ingredients: { type: "array", items: { type: "string" } },
              scene: sceneInput,
              visualCue: { type: "string" },
              tip: { type: "string" },
              durationMinutes: { type: "integer", minimum: 1, maximum: 1440 },
              durationSeconds: { type: "integer", minimum: 5, maximum: 86400 },
              track: { type: "string" },
              kind: { type: "string", enum: ["active", "passive", "checkpoint"] },
              parallelWith: { type: "array", items: { type: "string" } },
              dependsOn: { type: "array", items: { type: "string" } },
              timerLabel: { type: "string" },
              autoStartTimer: { type: "boolean" },
            },
          },
        },
        setVoiceEnabled: { type: "boolean" },
        setAutoStartTimers: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = cookLiveArgs.parse(rawArgs ?? {});
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const existingSession = await repo.get("cook_session", cookSessionSchema, ACTIVE_COOK_SESSION_ID);

      const loadLinkedGroup = async (groupId?: string, name?: string) => {
        if (groupId) {
          const found = await repo.get("shopping_group", shoppingGroupSchema, groupId);
          if (found) return found;
        }
        if (name) {
          const all = await repo.list("shopping_group", shoppingGroupSchema);
          const match = all.find((g) => g.data.name.toLowerCase() === name.toLowerCase());
          if (match) return match;
        }
        return null;
      };

      if (args.action === "get") {
        if (!existingSession || existingSession.data.status !== "active") {
          return { active: false, session: null };
        }
        const linked = await loadLinkedGroup(existingSession.data.groupId);
        return {
          active: true,
          ...formatSessionSummary(existingSession.data, linked?.data ?? null, nowMs),
        };
      }

      if (args.action === "finish") {
        if (!existingSession) return { finished: true, hadActive: false };
        const linked = await loadLinkedGroup(existingSession.data.groupId);
        let calibrationSuggestions: ReturnType<typeof applyCookCompletion>["proposals"] = [];
        if (linked) {
          const stepDeltas: StepTimeDelta[] = existingSession.data.timers
            .filter((t) => t.stepId && t.extendedSeconds && Math.abs(t.extendedSeconds) >= 30)
            .map((t) => {
              const plannedSeconds = Math.max(
                5,
                Math.round((t.initialDurationMs ?? t.totalMs ?? 60_000) / 1000),
              );
              return {
                stepId: t.stepId!,
                plannedSeconds,
                actualSeconds: Math.max(5, plannedSeconds + (t.extendedSeconds ?? 0)),
              };
            });
          const initial = applyCookCompletion(linked.data, {
            cookedAt: nowIso,
            scale: existingSession.data.scale,
            actualServings: args.actualServings,
            note: args.note,
            stepDeltas,
          });
          const acceptIds = args.applyCalibrations
            ? initial.proposals.filter((p) => p.recommended).map((p) => p.stepId)
            : [];
          const finalResult = acceptIds.length
            ? applyCookCompletion(linked.data, {
                cookedAt: nowIso,
                scale: existingSession.data.scale,
                actualServings: args.actualServings,
                note: args.note,
                stepDeltas,
                acceptStepIds: acceptIds,
              })
            : initial;
          calibrationSuggestions = finalResult.proposals;
          await repo.put("shopping_group", shoppingGroupSchema, finalResult.updatedGroup, {
            baseVersion: linked.version,
            updatedAt: nowIso,
          });
        }
        const finished: CookSession = {
          ...existingSession.data,
          status: "done",
          timers: [],
          activeStepIds: [],
          updatedBy: "mcp",
          updatedAt: nowIso,
          deletedAt: null,
        };
        await repo.put("cook_session", cookSessionSchema, finished, {
          baseVersion: existingSession.version,
          updatedAt: nowIso,
        });
        return {
          finished: true,
          recipeName: finished.recipeName,
          calibrationSuggestions,
        };
      }

      if (args.action === "start") {
        let linked = await loadLinkedGroup(args.groupId, args.recipeName);
        const adHocSteps = args.steps?.map(toRecipeStep);
        const adHocItems = args.items?.map((i) => ({
          ...i,
          aisle: i.aisle === "otros" ? inferShoppingAisle(i.name) : i.aisle,
        }));

        if (!linked && args.saveAsRecipe && args.recipeName) {
          const createdGroup: ShoppingGroup = {
            id: args.groupId ?? crypto.randomUUID(),
            name: args.recipeName,
            kind: "recipe",
            tracks: args.tracks,
            steps: adHocSteps ?? [],
            items: adHocItems ?? [],
            updatedAt: nowIso,
            deletedAt: null,
          };
          const saved = await repo.put("shopping_group", shoppingGroupSchema, createdGroup, {
            baseVersion: 0,
            updatedAt: nowIso,
          });
          linked = { data: createdGroup, version: saved.version, updatedAt: saved.updatedAt, deletedAt: null };
        }

        const recipeName = linked?.data.name ?? args.recipeName;
        if (!recipeName) throw new Error("RECIPE_NAME_OR_GROUP_REQUIRED");

        const initialTimers: CookTimer[] = (args.startTimers ?? []).map((t) =>
          createTimerSeconds(
            t.id ?? `mcp-t-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
            t.label,
            t.seconds,
            nowMs,
            t.stepId,
            {
              track: t.track,
              smartExtendSeconds: t.smartExtendSeconds,
              roundTotal: t.rounds,
              roundLabel: t.roundLabel,
              reminders: stepRemindersToTimerReminders(t.reminders, t.id ?? "mcp"),
            },
          ),
        );

        const initialMessages: CookCoachMessage[] = (args.pushMessages ?? []).map((m) => ({
          id: `mcp-msg-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
          text: m.text,
          tone: m.tone,
          speak: m.speak,
          source: "gemini",
          createdAt: nowIso,
          ...(m.actionTimerSeconds ? { actionTimerSeconds: m.actionTimerSeconds } : {}),
          ...(m.actionTimerLabel ? { actionTimerLabel: m.actionTimerLabel } : {}),
          ...(m.actionExtendTimerId ? { actionExtendTimerId: m.actionExtendTimerId } : {}),
          ...(m.actionStepId ? { actionStepId: m.actionStepId } : {}),
        }));

        const steps = linked?.data.steps ?? adHocSteps ?? [];
        const nextSession: CookSession = {
          id: ACTIVE_COOK_SESSION_ID,
          ...(linked?.data.id ? { groupId: linked.data.id } : {}),
          recipeName,
          scale: args.scale ?? 1,
          status: "active",
          activeStepId: args.activeStepId ?? args.setActiveStepId ?? steps[0]?.id,
          activeTrack: args.activeTrack ?? args.setActiveTrack,
          completedStepIds: args.completeStepIds ?? [],
          activeStepIds: args.activeStepIds ?? initialTimers.map((t) => t.stepId).filter((x): x is string => Boolean(x)),
          timers: initialTimers,
          coachMessages: initialMessages,
          ...(args.tracks?.length ? { tracks: args.tracks } : {}),
          ...(!linked && adHocSteps?.length ? { adHocSteps } : {}),
          ...(!linked && adHocItems?.length ? { adHocItems } : {}),
          ...(args.setVoiceEnabled !== undefined ? { voiceEnabled: args.setVoiceEnabled } : {}),
          ...(args.setAutoStartTimers !== undefined ? { autoStartTimers: args.setAutoStartTimers } : {}),
          updatedBy: "mcp",
          updatedAt: nowIso,
          deletedAt: null,
        };

        await repo.put("cook_session", cookSessionSchema, nextSession, {
          baseVersion: existingSession?.version ?? 0,
          updatedAt: nowIso,
        });
        return {
          started: true,
          ...formatSessionSummary(nextSession, linked?.data ?? null, nowMs),
        };
      }

      // action === "update"
      if (!existingSession || existingSession.data.status !== "active") {
        throw new Error(
          'NO_ACTIVE_COOK_SESSION: call laifos_cook_live with action="start" (passing groupId or recipeName + steps) first.',
        );
      }

      const current = existingSession.data;
      let linked = await loadLinkedGroup(current.groupId);
      let timers = [...current.timers];

      // 1. Remove timers
      if (args.removeTimerIds?.length) {
        timers = timers.filter((t) => !args.removeTimerIds!.some((ref) => matchesTimerRef(t, ref)));
      }
      // 2. Pause timers
      if (args.pauseTimerIds?.length) {
        timers = timers.map((t) =>
          t.pausedRemainingMs == null && args.pauseTimerIds!.some((ref) => matchesTimerRef(t, ref))
            ? toggleTimer(t, nowMs)
            : t,
        );
      }
      // 3. Resume timers
      if (args.resumeTimerIds?.length) {
        timers = timers.map((t) =>
          t.pausedRemainingMs != null && args.resumeTimerIds!.some((ref) => matchesTimerRef(t, ref))
            ? toggleTimer(t, nowMs)
            : t,
        );
      }
      // 4. Extend / adjust timers
      for (const ext of args.extendTimers ?? []) {
        const ref = ext.timerId ?? ext.label;
        if (!ref) continue;
        timers = timers.map((t) => (matchesTimerRef(t, ref) ? extendTimer(t, ext.deltaSeconds, nowMs) : t));
      }
      // 5. Start new timers
      for (const st of args.startTimers ?? []) {
        timers.push(
          createTimerSeconds(
            st.id ?? `mcp-t-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
            st.label,
            st.seconds,
            nowMs,
            st.stepId,
            {
              track: st.track,
              smartExtendSeconds: st.smartExtendSeconds,
              roundTotal: st.rounds,
              roundLabel: st.roundLabel,
              reminders: stepRemindersToTimerReminders(st.reminders, st.id ?? "mcp"),
            },
          ),
        );
      }

      // 6. Patch or append recipe steps (live on shopping_group or adHocSteps)
      let nextAdHocSteps = current.adHocSteps;
      if (args.patchSteps?.length || args.addSteps?.length || args.tracks?.length) {
        const applyStepMutations = (list: readonly RecipeStep[]) => {
          let next = [...list];
          for (const patch of args.patchSteps ?? []) {
            next = next.map((s) =>
              s.id === patch.id
                ? {
                    ...s,
                    ...(patch.title !== undefined ? { title: patch.title } : {}),
                    ...(patch.text !== undefined ? { text: patch.text } : {}),
                    ...(patch.ingredients !== undefined ? { ingredients: patch.ingredients } : {}),
                    ...(patch.clearScene ? { scene: undefined } : patch.scene ? { scene: patch.scene } : {}),
                    ...(patch.visualCue !== undefined ? { visualCue: patch.visualCue } : {}),
                    ...(patch.tip !== undefined ? { tip: patch.tip } : {}),
                    ...(patch.durationMinutes !== undefined ? { durationMinutes: patch.durationMinutes } : {}),
                    ...(patch.durationSeconds !== undefined ? { durationSeconds: patch.durationSeconds } : {}),
                    ...(patch.track !== undefined ? { track: patch.track } : {}),
                    ...(patch.kind !== undefined ? { kind: patch.kind } : {}),
                    ...(patch.parallelWith !== undefined ? { parallelWith: patch.parallelWith } : {}),
                    ...(patch.dependsOn !== undefined ? { dependsOn: patch.dependsOn } : {}),
                    ...(patch.timerLabel !== undefined ? { timerLabel: patch.timerLabel } : {}),
                    ...(patch.autoStartTimer !== undefined ? { autoStartTimer: patch.autoStartTimer } : {}),
                    ...(patch.heat !== undefined ? { heat: patch.heat } : {}),
                    ...(patch.temperatureC !== undefined ? { temperatureC: patch.temperatureC } : {}),
                    ...(patch.rounds !== undefined ? { rounds: patch.rounds } : {}),
                    ...(patch.roundLabel !== undefined ? { roundLabel: patch.roundLabel } : {}),
                    ...(patch.smartExtendSeconds !== undefined ? { smartExtendSeconds: patch.smartExtendSeconds } : {}),
                    ...(patch.reminders !== undefined ? { reminders: patch.reminders } : {}),
                  }
                : s,
            );
          }
          if (args.addSteps?.length) {
            next.push(...args.addSteps.map(toRecipeStep));
          }
          return next;
        };

        if (linked) {
          const updatedGroup: ShoppingGroup = {
            ...linked.data,
            ...(args.tracks?.length ? { tracks: args.tracks } : {}),
            steps: applyStepMutations(linked.data.steps ?? []),
            updatedAt: nowIso,
            deletedAt: null,
          };
          const savedGroup = await repo.put("shopping_group", shoppingGroupSchema, updatedGroup, {
            baseVersion: linked.version,
            updatedAt: nowIso,
          });
          linked = { data: updatedGroup, version: savedGroup.version, updatedAt: savedGroup.updatedAt, deletedAt: null };
        } else {
          nextAdHocSteps = applyStepMutations(current.adHocSteps ?? []);
        }
      }

      // 7. Steps completion & active step/track
      const completedSet = new Set(current.completedStepIds);
      for (const id of args.completeStepIds ?? []) completedSet.add(id);
      for (const id of args.uncompleteStepIds ?? []) completedSet.delete(id);

      // 8. Push live coach messages
      const pushedMessages: CookCoachMessage[] = (args.pushMessages ?? []).map((m) => ({
        id: `mcp-msg-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
        text: m.text,
        tone: m.tone,
        speak: m.speak,
        source: "gemini",
        createdAt: nowIso,
        ...(m.actionTimerSeconds ? { actionTimerSeconds: m.actionTimerSeconds } : {}),
        ...(m.actionTimerLabel ? { actionTimerLabel: m.actionTimerLabel } : {}),
        ...(m.actionExtendTimerId ? { actionExtendTimerId: m.actionExtendTimerId } : {}),
        ...(m.actionStepId ? { actionStepId: m.actionStepId } : {}),
      }));
      const coachMessages = [...current.coachMessages, ...pushedMessages].slice(-30);

      const nextSession: CookSession = {
        ...current,
        activeStepId: args.setActiveStepId ?? args.activeStepId ?? current.activeStepId,
        activeTrack: args.setActiveTrack ?? args.activeTrack ?? current.activeTrack,
        completedStepIds: [...completedSet],
        activeStepIds: args.activeStepIds ?? current.activeStepIds,
        timers: timers.slice(-24),
        coachMessages,
        ...(args.tracks?.length ? { tracks: args.tracks } : {}),
        ...(args.equipment?.length ? { equipment: args.equipment } : {}),
        ...(args.applySwaps?.length ? { activeSwaps: args.applySwaps } : {}),
        ...(nextAdHocSteps ? { adHocSteps: nextAdHocSteps } : {}),
        ...(args.setVoiceEnabled !== undefined ? { voiceEnabled: args.setVoiceEnabled } : {}),
        ...(args.setAutoStartTimers !== undefined ? { autoStartTimers: args.setAutoStartTimers } : {}),
        updatedBy: "mcp",
        updatedAt: nowIso,
        deletedAt: null,
      };

      await repo.put("cook_session", cookSessionSchema, nextSession, {
        baseVersion: existingSession.version,
        updatedAt: nowIso,
      });

      return {
        updated: true,
        ...formatSessionSummary(nextSession, linked?.data ?? null, nowMs),
      };
    },
  },
];
