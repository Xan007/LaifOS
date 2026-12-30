import { describe, expect, it } from "vitest";
import {
  advanceMorning, morningPrompt, mergeMorning, morningStartSettingsSchema, seedMorningDay, selectMorningLine,
  sharedMorningId, DEFAULT_MORNING_STEPS,
} from "../src/index.ts";

const now = "2026-01-02T08:00:00Z";
const day = seedMorningDay("2026-01-02", DEFAULT_MORNING_STEPS, now);

describe("morning", () => {
  it("rotates seven public cues with the local calendar", () => {
    const lines = Array.from({ length: 7 }, (_, n) => morningPrompt("2026-02-0" + (n + 2)).short);
    expect(new Set(lines).size).toBe(7);
    expect(morningPrompt("2026-02-09").short).not.toBe(lines[0]);
  });

  it("ends free time after two minutes without claiming any steps", () => {
    const running = advanceMorning(day, "free", now);
    expect(advanceMorning(running, "free", "2026-01-02T08:01:00Z")).toBe(running);
    expect(advanceMorning(running, "elapsed", "2026-01-02T08:01:59Z")).toBe(running);
    const finished = advanceMorning(running, "elapsed", "2026-01-02T08:05:00Z");
    expect(finished.completedAt).toBe("2026-01-02T08:02:00.000Z");
    expect(finished.steps).toEqual(day.steps);
    expect(finished.status).toBe("completed");
    const guided = advanceMorning(running, "guide", now);
    expect(advanceMorning(guided, "elapsed", "2026-01-02T08:05:00Z")).toBe(guided);
  });

  it("keeps rescue short and never marks omitted steps done", () => {
    const first = advanceMorning(day, "done", now);
    const short = advanceMorning(first, "rescue", now);
    const end = advanceMorning(short, "skip", now);
    expect(end.status).toBe("completed");
    expect(end.steps.map(s => s.status)).toEqual(["done", "skipped", "pending"]);
    expect(advanceMorning(end, "start", now)).toBe(end);
  });

  it("merges shared progress once and respects a private dismissal", () => {
    const shared = { ...advanceMorning(day, "done", now), id: sharedMorningId(day.date) };
    const local = mergeMorning(day, shared);
    expect(local.id).toBe(day.id);
    expect(local.steps[0]?.status).toBe("done");
    expect(mergeMorning(local, shared)).toBe(local);
    const closed = advanceMorning(day, "dismiss", now);
    expect(mergeMorning(closed, shared)).toBe(closed);
    expect(mergeMorning(day, { ...shared, date: "2026-01-03" })).toBe(day);
  });

  it("uses a note without replacing private steps", () => {
    const next = mergeMorning(day, { ...day, steps: [], note: { source: "mcp", text: "  Hola  ", updatedAt: now } });
    expect(next.steps).toEqual(day.steps);
    expect(selectMorningLine({ date: day.date, note: next.note, phrases: ["Otra"] }).text).toBe("Hola");
  });

  it("accepts two to four templates", () => {
    for (const n of [1, 2, 3, 4, 5]) {
      const steps = Array.from({ length: n }, (_, i) => ({ id: String(i), label: "Agua" }));
      expect(morningStartSettingsSchema.safeParse({ steps }).success).toBe(n >= 2 && n <= 4);
    }
  });
});
