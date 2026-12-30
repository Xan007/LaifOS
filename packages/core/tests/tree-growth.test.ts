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
  expect([0,2,3,11,12,29,30,59,60].map(n => treeGrowth(habit, history(n)).stage))
    .toEqual(["Brote","Brote","Retoño","Retoño","Árbol joven","Árbol joven","Árbol firme","Árbol firme","Consolidado"]);
  expect(treeGrowth(habit, history(19, [0,1]))).toMatchObject({ flowers: 2, fruits: 0 });
  expect(treeGrowth(habit, history(40))).toMatchObject({ flowers: 5, fruits: 2 });
  expect(treeGrowth(habit, history(90)).fruits).toBe(7);
});

it("advances through nine visual phases without changing the stored logs", () => {
  const milestones = [0, 3, 12, 20, 30, 45, 60, 90, 120];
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
});

it("keeps species optional and stable across serialization", () => {
  expect(habitSpecies(habit)).toBe(habitSpecies({...habit}));
  for (const species of [undefined,"cherry","oak","willow","olive","cypress","poplar"]) {
    expect(habitSchema.shape.species.parse(species)).toBe(species);
  }
});

it("unlocks rebirth at 60 leaves, ripens fruits every 7 extra leaves, and accumulates living soil", () => {
  expect(REBIRTH_LEAF_THRESHOLD).toBe(60);
  expect(canSowNextGeneration(59)).toBe(false);
  expect(canSowNextGeneration(60)).toBe(true);

  expect(matureFruitCount(29)).toBe(0);
  expect(matureFruitCount(30)).toBe(1);
  expect(matureFruitCount(36)).toBe(1);
  expect(matureFruitCount(37)).toBe(2);
  expect(matureFruitCount(44)).toBe(3);
  expect(matureFruitCount(100)).toBe(7);
  expect(fruitMilestoneLeaves(0)).toBe(30);
  expect(fruitMilestoneLeaves(1)).toBe(37);

  expect(soilRichnessLevel(10, 0)).toBe(0);
  expect(soilRichnessLevel(30, 0)).toBe(1);
  expect(soilRichnessLevel(37, 0)).toBe(2);
  expect(soilRichnessLevel(0, 1)).toBe(2);
  expect(soilRichnessLevel(0, 2)).toBe(4);
  expect(soilRichnessLevel(0, 3)).toBe(5);
  expect(soilRichnessLevel(50, 4)).toBe(5);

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
