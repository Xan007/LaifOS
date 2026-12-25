import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { EncryptedRepo, IndexedDbVaultAdapter, countLeaves, dailyLeaf, habitLogSchema, habitSchema } from "../src/index.ts";

const updatedAt = new Date().toISOString();
const legacy = { id: "old", habitId: "tree", date: "2025-01-01", updatedAt,
  positiveCount: 3, negativeCount: 1 };

it("reads legacy habits unchanged and treats a positive day as one full leaf", () => {
  const habit = { id: "tree", name: "Read", type: "positive", schedule: "free",
    pinnedToToday: false, order: 0, paused: false, createdAt: updatedAt, updatedAt };
  expect(habitSchema.parse(habit)).toEqual(habit);
  expect(dailyLeaf(habitLogSchema.parse(legacy))).toBe("full");
});

it("keeps full and minimal days through gaps, setbacks and duplicate dates", () => {
  const logs = [
    legacy,
    { ...legacy, id: "other" },
    { ...legacy, id: "small", date: "2025-04-10", leafType: "minimal" },
    { ...legacy, id: "skip", date: "2025-04-11", positiveCount: 0, leafType: "minimal" },
    { ...legacy, id: "next", date: "2026-04-01", leafType: "full" },
  ].map(log => habitLogSchema.parse(log));
  expect(countLeaves(logs)).toEqual({ full: 2, minimal: 1 });
});

it("reports only committed habit marks and never sends log content", async () => {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const repo = new EncryptedRepo(new IndexedDbVaultAdapter(crypto.randomUUID()), () => key);
  const marks: string[] = [];
  const unsubscribe = repo.onHabitMark(mark => marks.push(mark));
  const log = { ...legacy, positiveCount: 1, negativeCount: 0, leafType: "minimal" as const };
  await repo.put("habit_log", habitLogSchema, log);
  await repo.put("habit_log", habitLogSchema, { ...log, frictionNote: "note" });
  await repo.put("habit_log", habitLogSchema, { ...log, positiveCount: 0 });
  await repo.put("habit_log", habitLogSchema, { ...log, positiveCount: 0, negativeCount: 1 });
  await expect(repo.put("habit_log", habitLogSchema, log, { expectedIv: null })).rejects.toThrow();
  unsubscribe();
  await repo.put("habit_log", habitLogSchema, log);
  expect(marks).toEqual(["positive", "negative"]);
  repo.close();
});

it("persists optional slotId on habit logs while staying 100% backward compatible", () => {
  const withSlot = habitLogSchema.parse({
    ...legacy,
    id: "planted-1",
    date: "2026-12-24",
    leafType: "full",
    slotId: "fl1",
  });
  expect(withSlot.slotId).toBe("fl1");

  const withoutSlot = habitLogSchema.parse(legacy);
  expect(withoutSlot.slotId).toBeUndefined();
});
