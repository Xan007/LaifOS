import {
  deriveMorningStatus, resolveActiveMorningSteps, type MorningStartDay,
} from "../schemas/morning-start.ts";

export const FREE_MORNING_MS = 120_000;
export type MorningAction = "free" | "elapsed" | "guide" | "start" | "rescue" | "done" | "skip" | "dismiss";
export const sharedMorningId = (date: string) => `morning-shared-${date}`;
export const morningClosed = (day: MorningStartDay) =>
  day.status === "completed" || day.status === "dismissed";

export function advanceMorning(day: MorningStartDay, action: MorningAction, now: string): MorningStartDay {
  if (morningClosed(day)) return day;
  if (action === "free") {
    if (day.freeUntil) return day;
    return { ...day, status: "in_progress", startedAt: day.startedAt ?? now, updatedAt: now,
      freeUntil: new Date(Date.parse(now) + FREE_MORNING_MS).toISOString() };
  }
  if (action === "elapsed") {
    if (!day.freeUntil || Date.parse(day.freeUntil) > Date.parse(now)) return day;
    // Elapsed time ends the session without asserting that any activity happened.
    return { ...day, status: "completed", completedAt: day.freeUntil, updatedAt: now };
  }
  if (action === "guide") return { ...day, freeUntil: undefined, updatedAt: now };
  if (action === "dismiss") return { ...day, status: "dismissed", dismissedAt: now, updatedAt: now };
  const mode = action === "rescue" ? "rescue" : day.mode;
  const current = resolveActiveMorningSteps(day.steps, mode).find(s => s.status === "pending");
  const marking = action === "skip" || action === "done";
  const steps = day.steps.map(s => s === current && marking
    ? { ...s, status: action === "skip" ? "skipped" as const : "done" as const, completedAt: now }
    : s);
  const complete = deriveMorningStatus(steps, mode, day.status) === "completed";
  return { ...day, mode, steps, updatedAt: now, startedAt: day.startedAt ?? now,
    status: complete ? "completed" : "in_progress", completedAt: complete ? now : null };
}

// The private day never travels back to MCP. Import only the shared fields.
export function mergeMorning(day: MorningStartDay, shared: MorningStartDay | null): MorningStartDay {
  if (!shared || shared.date !== day.date || morningClosed(day) ||
      day.appliedRevision === shared.updatedAt) return day;
  const steps = shared.steps.length ? shared.steps.map(step => {
    const local = day.steps.find(s => s.id === step.id && s.label === step.label);
    return local && local.status !== "pending" ? local : step;
  }) : day.steps;
  const next = { ...day, steps, note: shared.note, appliedRevision: shared.updatedAt,
    mode: shared.mode === "rescue" ? shared.mode : day.mode,
    startedAt: day.startedAt ?? shared.startedAt, updatedAt: shared.updatedAt };
  if (shared.status === "dismissed") return advanceMorning(next, "dismiss", shared.updatedAt);
  return next.startedAt ? advanceMorning(next, "start", shared.updatedAt) : next;
}
