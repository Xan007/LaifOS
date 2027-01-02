import { describe, expect, it } from "vitest";
import {
  applyPendingBurn,
  evaluateWeeklyQuota,
  findPendingBurn,
  reconcileBurnedLeaves,
  treeGrowth,
  type Habit,
  type HabitLog,
} from "../src/index.ts";

function makeLog(date: string, leafType: "full" | "minimal" = "full"): HabitLog {
  return {
    id: `log-${date}`,
    habitId: "h-1",
    date,
    positiveCount: 1,
    negativeCount: 0,
    leafType,
    updatedAt: `${date}T12:00:00.000Z`,
  };
}

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: "h-1",
    name: "Calistenia",
    type: "positive",
    schedule: "free",
    weeklyTarget: 3,
    pinnedToToday: true,
    paused: false,
    order: 0,
    createdAt: "2026-11-01T12:00:00.000Z",
    updatedAt: "2026-12-01T12:00:00.000Z",
    ...overrides,
  };
}

describe("weekly quotas and fair burned-leaf consequence", () => {
  it("tracks 3/week progress cleanly and raises warm warning late in the week", () => {
    const habit = makeHabit({ weeklyTarget: 3 });
    // 2026-12-18 is a Friday (Mon=2026-12-14, Sun=2026-12-20, daysLeft=3)
    const logs = [makeLog("2026-12-14"), makeLog("2026-12-16", "minimal")];
    const status = evaluateWeeklyQuota(habit, logs, "2026-12-18");

    expect(status.target).toBe(3);
    expect(status.completed).toBe(2);
    expect(status.full).toBe(1);
    expect(status.minimal).toBe(1);
    expect(status.remaining).toBe(1);
    expect(status.met).toBe(false);
    expect(status.atRisk).toBe(true);
    expect(status.labelEs).toBe("2 de 3 esta semana");
    expect(status.warningEs).toContain("Falta 1 hoja antes del domingo");
  });

  it("does not trigger risk warning early in the week or when quota is met", () => {
    const habit = makeHabit({ weeklyTarget: 5 });
    // Tuesday 2026-12-15 (daysLeft=6, remaining=4)
    const early = evaluateWeeklyQuota(habit, [makeLog("2026-12-14")], "2026-12-15");
    expect(early.atRisk).toBe(false);

    // Quota met on Thursday
    const met = evaluateWeeklyQuota(
      makeHabit({ weeklyTarget: 3 }),
      [makeLog("2026-12-14"), makeLog("2026-12-15"), makeLog("2026-12-17")],
      "2026-12-19",
    );
    expect(met.met).toBe(true);
    expect(met.atRisk).toBe(false);
    expect(met.warningEs).toBeNull();
  });

  it("triggers exactly 1 oldest leaf burn when previous week closed unmet and protects structural stage", () => {
    const habit = makeHabit({ weeklyTarget: 3 });
    // 7 leaves total (stage = "Árbol joven"), only 1 in closed week 2026-12-14..2026-12-20
    const logs = [
      makeLog("2026-12-01"),
      makeLog("2026-12-03"),
      makeLog("2026-12-05"),
      makeLog("2026-12-07"),
      makeLog("2026-12-09"),
      makeLog("2026-12-11"),
      makeLog("2026-12-15"),
    ];
    // Monday 2026-12-21 opens new week; previous closed week is 2026-12-14..2026-12-20
    const pending = findPendingBurn(habit, logs, "2026-12-21");
    expect(pending).not.toBeNull();
    expect(pending!.weekStart).toBe("2026-12-14");
    expect(pending!.burnedDate).toBe("2026-12-01");
    expect(pending!.completed).toBe(1);
    expect(pending!.target).toBe(3);

    const applied = applyPendingBurn(habit, pending!, "2026-12-21T08:00:00.000Z");
    const updatedHabit = {
      ...habit,
      burnedLeaves: applied.burnedLeaves,
      lastQuotaCheckWeek: applied.lastQuotaCheckWeek,
    };

    // Calling again for the same week is idempotent (no double burn)
    expect(findPendingBurn(updatedHabit, logs, "2026-12-22")).toBeNull();

    // Canopy visibly drops from 7 -> 6 leaves, but structural stage stays "Árbol joven" (7)!
    const growth = treeGrowth(updatedHabit, logs);
    expect(growth.total).toBe(6);
    expect(growth.structuralTotal).toBe(7);
    expect(growth.burnedCount).toBe(1);
    expect(growth.stage).toBe("Árbol joven");
  });

  it("supports daily (7/week) target where minimal leaves protect the week", () => {
    const habit = makeHabit({ weeklyTarget: 7 });
    const fullWeek = [
      makeLog("2026-12-14", "full"),
      makeLog("2026-12-15", "minimal"),
      makeLog("2026-12-16", "full"),
      makeLog("2026-12-17", "minimal"),
      makeLog("2026-12-18", "full"),
      makeLog("2026-12-19", "full"),
      makeLog("2026-12-20", "minimal"),
    ];
    expect(findPendingBurn(habit, fullWeek, "2026-12-21")).toBeNull();

    // Missing Sunday triggers 1 burned leaf
    const missedOne = fullWeek.slice(0, 6);
    const pending = findPendingBurn(habit, missedOne, "2026-12-21");
    expect(pending?.burnedDate).toBe("2026-12-14");
  });

  it("respects paused week shield and restores burned leaf when retroactive past leaves fill the week", () => {
    const habit = makeHabit({ weeklyTarget: 3, pausedWeekStart: "2026-12-14" });
    const logs = [makeLog("2026-12-01"), makeLog("2026-12-15")];

    // Paused week never warns or burns
    expect(evaluateWeeklyQuota(habit, logs, "2026-12-19").isWeekPaused).toBe(true);
    expect(evaluateWeeklyQuota(habit, logs, "2026-12-19").atRisk).toBe(false);
    expect(findPendingBurn(habit, logs, "2026-12-21")).toBeNull();

    // Without pause, burn happens, then user backdates 2 leaves into 2026-12-14..2026-12-20
    const unpaused = makeHabit({ weeklyTarget: 3 });
    const pending = findPendingBurn(unpaused, logs, "2026-12-21")!;
    const applied = applyPendingBurn(unpaused, pending, "2026-12-21T08:00:00.000Z");
    const burnedHabit = { ...unpaused, burnedLeaves: applied.burnedLeaves };

    const backdatedLogs = [...logs, makeLog("2026-12-17"), makeLog("2026-12-19")];
    const reconciled = reconcileBurnedLeaves(burnedHabit, backdatedLogs);
    expect(reconciled).toHaveLength(0);
  });
});
