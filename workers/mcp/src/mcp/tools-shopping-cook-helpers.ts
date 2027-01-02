import {
  deriveRecipeTracks,
  remainingTimerMs,
  resolveStepDependencies,
  type CookSession,
  type CookTimer,
  type RecipeStep,
  type ShoppingGroup,
} from "@laifos/core";
import type { z } from "zod";
import type { liveStepInput } from "./tools-shopping-cook-schema.ts";

export function toRecipeStep(s: z.infer<typeof liveStepInput>): RecipeStep {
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

export function matchesTimerRef(timer: CookTimer, ref: string): boolean {
  const norm = ref.trim().toLowerCase();
  return timer.id === ref || timer.label.trim().toLowerCase() === norm;
}

export function formatSessionSummary(session: CookSession, group: ShoppingGroup | null, nowMs: number) {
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
