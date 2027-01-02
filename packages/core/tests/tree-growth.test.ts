import { expect, it } from "vitest";
import {
  canSowNextGeneration,
  countLeaves,
  deleteHabitLeaf,
  fruitMilestoneLeaves,
  habitSchema,
  habitSpecies,
  matureFruitCount,
  REBIRTH_LEAF_THRESHOLD,
  soilRichnessLevel,
  treeGrowth,
  treeSeason,
  updateHabitLeaf,
  validLeafDate,
  type HabitLog,
} from "../src/index.ts";

const habit = { id: "tree", schedule: "free" } as const;
function history(count: number, minimal: number[] = []): HabitLog[] {
  return Array.from({ length: count }, (_, i) => ({
    id: String(i), habitId: habit.id, positiveCount: 1, negativeCount: 0,
    date: new Date(Date.UTC(2024, 0, i + 1)).toISOString().slice(0, 10),
    updatedAt: "2024-01-01T00:00:00Z", leafType: minimal.includes(i) ? "minimal" : "full",
  }));
}

it("moves a leaf without overwriting another day or relocating a setback", () => {
  const logs = history(3, [0]);
  logs[0].negativeCount = 1;
  logs[0].frictionNote = "Rain";
  const before = { ...habit, logs };
  expect(() => updateHabitLeaf(before, "0", { date: logs[1].date })).toThrow("LEAF_EXISTS");
  expect(validLeafDate("2024-02-31", "2024-03-01")).toBe(false);
  expect(validLeafDate("2024-03-02", "2024-03-01")).toBe(false);
  const next = updateHabitLeaf(before, "0", { date: "2024-01-04", leafType: "full", note: "Walk" });
  expect(next[0]).toMatchObject({ positiveCount: 0, negativeCount: 1, frictionNote: "Rain" });
  expect(next.at(-1)).toMatchObject({ date: "2024-01-04", note: "Walk", negativeCount: 0 });
  expect(countLeaves(next)).toEqual({ full: 3, minimal: 0 });
  expect(countLeaves(updateHabitLeaf({ ...habit, logs: next }, "2", { leafType: "minimal" })))
    .toEqual({ full: 2, minimal: 1 });
  expect(countLeaves(logs)).toEqual({ full: 2, minimal: 1 });
});

it("matures oldest first in non-overlapping blocks and recomputes after deletion", () => {
  const logs = history(5, [0, 1]);
  expect(treeGrowth(habit, logs.slice(0, 4)).maturedCount).toBe(0);
  expect(treeGrowth(habit, [...logs].reverse()).matured).toEqual(["2024-01-01"]);
  expect(logs[0].leafType).toBe("minimal");
  expect(treeGrowth(habit, deleteHabitLeaf({ ...habit, logs }, "3")).maturedCount).toBe(0);
  expect(treeGrowth(habit, history(8, [0,1])).maturedCount).toBe(2);
  const weekly = { schedule: "weekly", daysOfWeek: [0,1,3,4] } as const;
  expect(treeGrowth({ ...weekly, daysOfWeek: [...weekly.daysOfWeek] }, history(5, [0,2])).maturedCount).toBe(1);
});

it("uses daily leaves for stages and full leaves for deterministic flowers", () => {
  expect([0,2,3,6,7,13,14,29,30].map(n => treeGrowth(habit, history(n)).stage))
    .toEqual(["Brote","Brote","Retoño","Retoño","Árbol joven","Árbol joven","Árbol firme","Árbol firme","Consolidado"]);
  expect(treeGrowth(habit, history(10, [0,1]))).toMatchObject({ flowers: 2, fruits: 0 });
  expect(treeGrowth(habit, history(20))).toMatchObject({ flowers: 5, fruits: 2 });
  expect(treeGrowth(habit, history(50)).fruits).toBe(7);
});

it("advances through nine visual phases without changing the stored logs", () => {
  const milestones = [0, 3, 7, 11, 15, 22, 30, 45, 60];
  for (const [index, count] of milestones.entries()) {
    expect(treeGrowth(habit, history(count)).phase.index).toBe(index);
    if (count) expect(treeGrowth(habit, history(count - 1)).phase.index).toBe(index - 1);
  }
});

it("counts scheduled days with up to two days of resilience", () => {
  const dates = ["2024-01-01"];
  const root = { id: "r", text: "Rain", kind: "friction", status: "active", createdAt: "2024-01-01T00:00:00Z" } as const;
  for (const n of [0,1,2,3]) {
    const roots = Array.from({length:n}, (_,i) => ({...root, id: String(i)}));
    const states = [2,3,5,6].map(i => treeSeason({ ...habit, roots }, dates,
      history(10)[i + Math.min(n,2)].date).state);
    expect(states).toEqual(["vibrant","autumn","autumn","dormant"]);
  }
  const weekly = {schedule: "weekly" as const, daysOfWeek:[0,2,4]};
  expect(["07","08","12","15"].map(d => treeSeason(weekly, dates, "2024-01-"+d).state))
    .toEqual(["vibrant","autumn","autumn","dormant"]);
  for (const minimal of [[],[0]]) {
    const log = history(1,minimal)[0];
    expect(treeSeason(habit, ["2023-12-01",log.date],log.date)).toMatchObject({state:"vibrant",reawakening:true});
  }
  const workingRoot = { ...root, id: "w", kind: "experiment" as const, status: "working" as const };
  expect(treeSeason({ ...habit, roots: [workingRoot] }, dates, "2024-01-05").state).toBe("vibrant");
  expect(treeSeason({ ...habit, roots: [workingRoot] }, dates, "2024-01-06").state).toBe("autumn");
  expect(treeSeason({ ...habit, roots: [workingRoot] }, dates, "2024-01-06").resilienceDays).toBe(2);
});

it("keeps species optional and stable across serialization", () => {
  expect(habitSpecies(habit)).toBe(habitSpecies({...habit}));
  for (const species of [undefined,"cherry","oak","willow","olive","cypress","poplar"]) {
    expect(habitSchema.shape.species.parse(species)).toBe(species);
  }
});

it("unlocks rebirth at 30 leaves, ripens fruits every 5 extra leaves, and accumulates living soil", () => {
  expect(REBIRTH_LEAF_THRESHOLD).toBe(30);
  expect(canSowNextGeneration(29)).toBe(false);
  expect(canSowNextGeneration(30)).toBe(true);

  expect(matureFruitCount(14)).toBe(0);
  expect(matureFruitCount(15)).toBe(1);
  expect(matureFruitCount(19)).toBe(1);
  expect(matureFruitCount(20)).toBe(2);
  expect(matureFruitCount(25)).toBe(3);
  expect(matureFruitCount(60)).toBe(7);
  expect(fruitMilestoneLeaves(0)).toBe(15);
  expect(fruitMilestoneLeaves(1)).toBe(20);

  expect(soilRichnessLevel(10, 0)).toBe(0);
  expect(soilRichnessLevel(15, 0)).toBe(1);
  expect(soilRichnessLevel(20, 0)).toBe(2);
  expect(soilRichnessLevel(0, 1)).toBe(2);
  expect(soilRichnessLevel(0, 2)).toBe(4);
  expect(soilRichnessLevel(0, 3)).toBe(5);
  expect(soilRichnessLevel(30, 4)).toBe(5);

  const parsed = habitSchema.shape.generations.parse([
    {
      id: "gen-1",
      species: "oak",
      fullLeafHue: 148,
      minimalLeafHue: 86,
      completedDate: "2026-12-27",
      completedAt: "2026-12-28T12:00:00Z",
      leafCount: 36,
      fullCount: 27,
      minimalCount: 9,
      note: "Primer mes cumplido",
    },
  ]);
  expect(parsed).toHaveLength(1);
  const logs = history(39);
  const generations = parsed?.map(g => ({ ...g, completedDate: logs[35].date }));
  expect(treeGrowth({ ...habit, generations }, logs)).toMatchObject({
    total: 3, full: 3, stage: "Retoño", fruits: 0, flowers: 0,
  });
  expect(parsed?.[0].note).toBe("Primer mes cumplido");
});

it("verifies a quick note without adding a leaf and clears pending state on removal", () => {
  const logs = history(1, [0]);
  logs[0].pendingReview = true;
  logs[0].note = "Push-ups";
  const verified = updateHabitLeaf({ ...habit, logs }, "0", { note: "Ten push-ups" });
  expect(verified).toHaveLength(1);
  expect(verified[0].pendingReview).toBeUndefined();
  expect(verified[0]).toMatchObject({ note: "Ten push-ups", leafType: "minimal" });
  expect(deleteHabitLeaf({ ...habit, logs }, "0")[0].pendingReview).toBeUndefined();
});
