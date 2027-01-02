import {
  ACTIVE_COOK_SESSION_ID,
  applyCookCompletion,
  cookSessionSchema,
  createTimerSeconds,
  extendTimer,
  inferShoppingAisle,
  shoppingGroupSchema,
  stepRemindersToTimerReminders,
  toggleTimer,
  type CookCoachMessage,
  type CookSession,
  type CookTimer,
  type RecipeStep,
  type ShoppingGroup,
  type StepTimeDelta,
} from "@laifos/core";
import type { McpToolDef } from "./tools.ts";
import { formatSessionSummary, matchesTimerRef, toRecipeStep } from "./tools-shopping-cook-helpers.ts";
import { COOK_LIVE_INPUT_SCHEMA, cookLiveArgs } from "./tools-shopping-cook-schema.ts";

export const SHOPPING_COOK_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_cook_live",
    title: "Modo Cocina en vivo",
    description:
      "Controla en vivo el Modo Cocina 1:1 (get, start, update, finish): hilos paralelos, temporizadores con avisos intermedios, pasos y mensajes hablados. Consulta laifos_cook_animation para diseñar escenas (tint, preheat vacío, press/sift/crush, tray/airfryer/oven/jar, toFinish, motion+anchor y primitivas de drawing). Para guardar recetas permanentes usa laifos_shopping_groups.",
    action: "write",
    entityType: "cook_session",
    inputSchema: COOK_LIVE_INPUT_SCHEMA,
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
        return { active: true, ...formatSessionSummary(existingSession.data, linked?.data ?? null, nowMs) };
      }

      if (args.action === "finish") {
        if (!existingSession) return { finished: true, hadActive: false };
        const linked = await loadLinkedGroup(existingSession.data.groupId);
        let calibrationSuggestions: ReturnType<typeof applyCookCompletion>["proposals"] = [];
        if (linked) {
          const stepDeltas: StepTimeDelta[] = existingSession.data.timers
            .filter((t) => t.stepId && t.extendedSeconds && Math.abs(t.extendedSeconds) >= 30)
            .map((t) => {
              const plannedSeconds = Math.max(5, Math.round((t.initialDurationMs ?? t.totalMs ?? 60_000) / 1000));
              return { stepId: t.stepId!, plannedSeconds, actualSeconds: Math.max(5, plannedSeconds + (t.extendedSeconds ?? 0)) };
            });
          const initial = applyCookCompletion(linked.data, {
            cookedAt: nowIso,
            scale: existingSession.data.scale,
            actualServings: args.actualServings,
            note: args.note,
            stepDeltas,
          });
          const acceptIds = args.applyCalibrations ? initial.proposals.filter((p) => p.recommended).map((p) => p.stepId) : [];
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
          await repo.put("shopping_group", shoppingGroupSchema, finalResult.updatedGroup, { baseVersion: linked.version, updatedAt: nowIso });
        }
        const finished: CookSession = { ...existingSession.data, status: "done", timers: [], activeStepIds: [], updatedBy: "mcp", updatedAt: nowIso, deletedAt: null };
        await repo.put("cook_session", cookSessionSchema, finished, { baseVersion: existingSession.version, updatedAt: nowIso });
        return { finished: true, recipeName: finished.recipeName, calibrationSuggestions };
      }

      if (args.action === "start") {
        let linked = await loadLinkedGroup(args.groupId, args.recipeName);
        const adHocSteps = args.steps?.map(toRecipeStep);
        const adHocItems = args.items?.map((i) => ({ ...i, aisle: i.aisle === "otros" ? inferShoppingAisle(i.name) : i.aisle }));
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
          const saved = await repo.put("shopping_group", shoppingGroupSchema, createdGroup, { baseVersion: 0, updatedAt: nowIso });
          linked = { data: createdGroup, version: saved.version, updatedAt: saved.updatedAt, deletedAt: null };
        }
        const recipeName = linked?.data.name ?? args.recipeName;
        if (!recipeName) throw new Error("RECIPE_NAME_OR_GROUP_REQUIRED");

        const initialTimers: CookTimer[] = (args.startTimers ?? []).map((t) =>
          createTimerSeconds(t.id ?? `mcp-t-${nowMs}-${Math.random().toString(36).slice(2, 6)}`, t.label, t.seconds, nowMs, t.stepId, {
            track: t.track,
            smartExtendSeconds: t.smartExtendSeconds,
            roundTotal: t.rounds,
            roundLabel: t.roundLabel,
            reminders: stepRemindersToTimerReminders(t.reminders, t.id ?? "mcp"),
          }),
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
        await repo.put("cook_session", cookSessionSchema, nextSession, { baseVersion: existingSession?.version ?? 0, updatedAt: nowIso });
        return { started: true, ...formatSessionSummary(nextSession, linked?.data ?? null, nowMs) };
      }

      if (!existingSession || existingSession.data.status !== "active") {
        throw new Error('NO_ACTIVE_COOK_SESSION: call laifos_cook_live with action="start" (passing groupId or recipeName + steps) first.');
      }

      const current = existingSession.data;
      let linked = await loadLinkedGroup(current.groupId);
      let timers = [...current.timers];
      if (args.removeTimerIds?.length) timers = timers.filter((t) => !args.removeTimerIds!.some((ref) => matchesTimerRef(t, ref)));
      if (args.pauseTimerIds?.length) timers = timers.map((t) => t.pausedRemainingMs == null && args.pauseTimerIds!.some((ref) => matchesTimerRef(t, ref)) ? toggleTimer(t, nowMs) : t);
      if (args.resumeTimerIds?.length) timers = timers.map((t) => t.pausedRemainingMs != null && args.resumeTimerIds!.some((ref) => matchesTimerRef(t, ref)) ? toggleTimer(t, nowMs) : t);
      for (const ext of args.extendTimers ?? []) {
        const ref = ext.timerId ?? ext.label;
        if (ref) timers = timers.map((t) => (matchesTimerRef(t, ref) ? extendTimer(t, ext.deltaSeconds, nowMs) : t));
      }
      for (const st of args.startTimers ?? []) {
        timers.push(createTimerSeconds(st.id ?? `mcp-t-${nowMs}-${Math.random().toString(36).slice(2, 6)}`, st.label, st.seconds, nowMs, st.stepId, {
          track: st.track,
          smartExtendSeconds: st.smartExtendSeconds,
          roundTotal: st.rounds,
          roundLabel: st.roundLabel,
          reminders: stepRemindersToTimerReminders(st.reminders, st.id ?? "mcp"),
        }));
      }

      let nextAdHocSteps = current.adHocSteps;
      if (args.patchSteps?.length || args.addSteps?.length || args.tracks?.length) {
        const applyStepMutations = (list: readonly RecipeStep[]) => {
          let next = [...list];
          for (const patch of args.patchSteps ?? []) {
            next = next.map((s) => (s.id === patch.id ? {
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
            } : s));
          }
          if (args.addSteps?.length) next.push(...args.addSteps.map(toRecipeStep));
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
          const savedGroup = await repo.put("shopping_group", shoppingGroupSchema, updatedGroup, { baseVersion: linked.version, updatedAt: nowIso });
          linked = { data: updatedGroup, version: savedGroup.version, updatedAt: savedGroup.updatedAt, deletedAt: null };
        } else {
          nextAdHocSteps = applyStepMutations(current.adHocSteps ?? []);
        }
      }

      const completedSet = new Set(current.completedStepIds);
      for (const id of args.completeStepIds ?? []) completedSet.add(id);
      for (const id of args.uncompleteStepIds ?? []) completedSet.delete(id);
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
      const nextSession: CookSession = {
        ...current,
        activeStepId: args.setActiveStepId ?? args.activeStepId ?? current.activeStepId,
        activeTrack: args.setActiveTrack ?? args.activeTrack ?? current.activeTrack,
        completedStepIds: [...completedSet],
        activeStepIds: args.activeStepIds ?? current.activeStepIds,
        timers: timers.slice(-24),
        coachMessages: [...current.coachMessages, ...pushedMessages].slice(-30),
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
      await repo.put("cook_session", cookSessionSchema, nextSession, { baseVersion: existingSession.version, updatedAt: nowIso });
      return { updated: true, ...formatSessionSummary(nextSession, linked?.data ?? null, nowMs) };
    },
  },
];
