import { habitSchema, sessionCivilDate } from "@laifos/core";
import { describe, expect, it } from "vitest";
import { CORE_MCP_TOOLS, MCP_CATALOG } from "../src/mcp/tools.ts";
import { createFakeRepo } from "./training-timersFixtures.ts";

const tool = (name: string) => CORE_MCP_TOOLS.find((t) => t.name === name)!;

function assertGeminiSchema(node: unknown, path: string, isRoot = false) {
  if (!node || typeof node !== "object" || Array.isArray(node)) {
    throw new Error(`Invalid schema node at ${path}`);
  }
  const obj = node as Record<string, unknown>;
  expect(typeof obj.type, `Missing or array type at ${path}`).toBe("string");
  expect(obj.oneOf, `Unexpected oneOf at ${path}`).toBeUndefined();
  expect(obj.anyOf, `Unexpected anyOf at ${path}`).toBeUndefined();
  if (obj.enum !== undefined) expect(obj.type, `enum on non-string type at ${path}`).toBe("string");
  if (obj.type === "object") {
    const props = obj.properties as Record<string, unknown> | undefined;
    if (!isRoot) expect(props && Object.keys(props).length > 0, `Empty object properties at ${path}`).toBe(true);
    for (const [k, v] of Object.entries(props ?? {})) assertGeminiSchema(v, `${path}.${k}`);
  }
  if (obj.type === "array") {
    expect(obj.items, `Missing items at ${path}`).toBeDefined();
    assertGeminiSchema(obj.items, `${path}[]`);
  }
}

describe("MCP weekly quotas, routine variants, past dates, and linked habit sync", () => {
  it("upserts weeklyTarget, pausedWeekStart, and linkedTrainingMode cleanly", async () => {
    const repo = createFakeRepo();
    const upsert = tool("laifos_habit_upsert");
    const tpl = (await tool("laifos_training_mutate").execute(repo, {
      action: "create_routine", name: "Empuje base", exercises: [],
    })) as { created: { id: string } };

    const createdRes = (await upsert.execute(repo, {
      name: "Entrenar fuerza",
      weeklyTarget: 3,
      pausedWeekStart: "2026-01-12",
      linkedTrainingMode: "routine",
      linkedTemplateId: tpl.created.id,
    })) as { created: { id: string; weeklyTarget?: number | null; pausedWeekStart?: string | null; linkedTraining?: unknown } };
    expect(createdRes.created.weeklyTarget).toBe(3);
    expect(createdRes.created.pausedWeekStart).toBe("2026-01-12");
    expect(createdRes.created.linkedTraining).toEqual({ mode: "routine", templateId: tpl.created.id });

    const cardioRes = (await upsert.execute(repo, {
      id: createdRes.created.id, linkedTrainingMode: "cardio", pausedWeekStart: "", weeklyTarget: 0,
    })) as { updated: { weeklyTarget?: number | null; pausedWeekStart?: string | null; linkedTraining?: unknown } };
    expect(cardioRes.updated.weeklyTarget).toBeNull();
    expect(cardioRes.updated.pausedWeekStart).toBeNull();
    expect(cardioRes.updated.linkedTraining).toEqual({ mode: "cardio" });

    const anyRes = (await upsert.execute(repo, {
      id: createdRes.created.id, linkedTrainingMode: "any",
    })) as { updated: { linkedTraining?: unknown } };
    expect(anyRes.updated.linkedTraining).toEqual({ mode: "any" });

    const cleared = (await upsert.execute(repo, {
      id: createdRes.created.id, linkedTrainingMode: "none",
    })) as { updated: { linkedTraining?: unknown } };
    expect(cleared.updated.linkedTraining).toBeNull();
  });

  it("exposes weeklyQuota, atRisk, warningEs, and linkedTraining in laifos_habits_list and laifos_get_today", async () => {
    const repo = createFakeRepo();
    const tpl = (await tool("laifos_training_mutate").execute(repo, {
      action: "create_routine", name: "Tirón parque", exercises: [],
    })) as { created: { id: string } };
    const created = (await tool("laifos_habit_upsert").execute(repo, {
      name: "Calistenia", weeklyTarget: 3, linkedTrainingMode: "routine", linkedTemplateId: tpl.created.id,
    })) as { created: { id: string } };

    // 2026-01-05 is Monday; 2026-01-10 is Saturday (daysLeft = 2, 2/3 -> atRisk!)
    await tool("laifos_habit_log").execute(repo, { habitId: created.created.id, date: "2026-01-05", today: "2026-01-10" });
    await tool("laifos_habit_log").execute(repo, { habitId: created.created.id, date: "2026-01-07", today: "2026-01-10" });

    const listed = (await tool("laifos_habits_list").execute(repo, { date: "2026-01-10" })) as {
      habits: Array<{
        weeklyQuota: { shortLabelEs: string; atRisk: boolean; warningEs: string | null; target: number; completed: number; remaining: number };
        linkedTraining: unknown;
        linkedTrainingLabel: string | null;
        burnedLeaves: unknown[];
      }>;
    };
    expect(listed.habits[0]?.weeklyQuota).toMatchObject({
      target: 3, completed: 2, remaining: 1, shortLabelEs: "2/3 esta semana", atRisk: true,
    });
    expect(listed.habits[0]?.weeklyQuota.warningEs).toContain("Falta 1 hoja");
    expect(listed.habits[0]?.linkedTraining).toEqual({ mode: "routine", templateId: tpl.created.id });
    expect(listed.habits[0]?.linkedTrainingLabel).toBe("Rutina Tirón parque");
    expect(listed.habits[0]?.burnedLeaves).toEqual([]);

    const todaySnap = (await tool("laifos_get_today").execute(repo, { date: "2026-01-10" })) as {
      habits: Array<{
        id: string;
        todayPositive: number;
        weeklyQuota: { shortLabelEs: string; atRisk: boolean; warningEs: string | null };
        burnedCount: number;
        latestBurn: unknown;
        linkedTraining: unknown;
        linkedTrainingLabel: string | null;
      }>;
    };
    expect(todaySnap.habits[0]).toMatchObject({
      id: created.created.id,
      todayPositive: 0,
      burnedCount: 0,
      latestBurn: null,
      linkedTraining: { mode: "routine", templateId: tpl.created.id },
      linkedTrainingLabel: "Rutina Tirón parque",
      weeklyQuota: { shortLabelEs: "2/3 esta semana", atRisk: true },
    });
    expect(todaySnap.habits[0]?.weeklyQuota.warningEs).toContain("Falta 1 hoja");
  });

  it("evaluates burn on unmet closed week and restores burned leaf on retroactive past-date log", async () => {
    const repo = createFakeRepo();
    const logHabit = tool("laifos_habit_log");
    const listHabits = tool("laifos_habits_list");
    const habitId = crypto.randomUUID();

    await repo.put("habit", habitSchema, {
      id: habitId, name: "Leer 15 min", type: "positive", schedule: "free", weeklyTarget: 3,
      pinnedToToday: true, paused: false, order: 0,
      createdAt: "2025-12-20T10:00:00.000Z", updatedAt: "2025-12-20T10:00:00.000Z", deletedAt: null,
    }, { baseVersion: 0, updatedAt: "2025-12-20T10:00:00.000Z" });

    await logHabit.execute(repo, { habitId, date: "2026-01-05", today: "2026-01-12" });
    await logHabit.execute(repo, { habitId, date: "2026-01-07", today: "2026-01-12" });

    const beforeEval = (await listHabits.execute(repo, { date: "2026-01-12" })) as {
      habits: Array<{ pendingBurn: { weekStart: string; burnedDate: string } | null }>;
    };
    expect(beforeEval.habits[0]?.pendingBurn).toMatchObject({ weekStart: "2026-01-05", burnedDate: "2026-01-05" });

    const evalRes = (await logHabit.execute(repo, {
      habitId, action: "evaluate_burn", today: "2026-01-12",
    })) as { burnedEntry: { weekStart: string; burnedDate: string; completed: number; target: number } | null; burnedCount: number; total: number };
    expect(evalRes.burnedEntry).toMatchObject({ weekStart: "2026-01-05", burnedDate: "2026-01-05", completed: 2, target: 3 });
    expect(evalRes.burnedCount).toBe(1);
    expect(evalRes.total).toBe(1);

    // Retroactive 3rd leaf inside 2026-01-05..2026-01-11 restores the burned leaf automatically
    const restored = (await logHabit.execute(repo, {
      habitId, date: "2026-01-09", today: "2026-01-12",
    })) as { restoredBurns?: number; burnedCount: number; total: number };
    expect(restored.restoredBurns).toBe(1);
    expect(restored.burnedCount).toBe(0);
    expect(restored.total).toBe(3);

    const afterRestore = (await listHabits.execute(repo, { date: "2026-01-12" })) as {
      habits: Array<{ burnedLeaves: unknown[] }>;
    };
    expect(afterRestore.habits[0]?.burnedLeaves).toEqual([]);
  });

  it("creates routines with variants sharing familyId, syncs past-date and gentle sessions without duplicates, and moves session dates", async () => {
    const repo = createFakeRepo();
    const mut = tool("laifos_training_mutate");

    const routineWithVariants = (await mut.execute(repo, {
      action: "create_routine",
      name: "Empuje",
      exercises: [{ exerciseId: "ex-pushup", targetSets: 3, targetRepsOrSec: 10, restSeconds: 90 }],
      variants: [
        { label: "Casa", notes: "Sin barra", executionStyle: "circuit", exercises: [{ exerciseId: "ex-pushup", targetSets: 3, targetRepsOrSec: 12, restSeconds: 60 }] },
        { label: "Parque", name: "Empuje en Parque", exercises: [{ exerciseId: "ex-dip", targetSets: 3, targetRepsOrSec: 8, restSeconds: 90 }] },
      ],
    })) as {
      familyId: string;
      created: { id: string; familyId?: string };
      variants: Array<{ id: string; name: string; familyId?: string; executionStyle?: string }>;
    };
    expect(routineWithVariants.familyId).toBe(routineWithVariants.created.id);
    expect(routineWithVariants.created.familyId).toBe(routineWithVariants.familyId);
    expect(routineWithVariants.variants).toHaveLength(2);
    expect(routineWithVariants.variants[0]).toMatchObject({ name: "Empuje (Casa)", familyId: routineWithVariants.familyId, executionStyle: "circuit" });
    expect(routineWithVariants.variants[1]).toMatchObject({ name: "Empuje en Parque", familyId: routineWithVariants.familyId });

    const standalone = (await mut.execute(repo, { action: "create_routine", name: "Empuje viaje", exercises: [] })) as { created: { id: string } };
    const joined = (await mut.execute(repo, {
      action: "update_routine", routineId: standalone.created.id, familyId: routineWithVariants.familyId,
    })) as { updated: { familyId?: string } };
    expect(joined.updated.familyId).toBe(routineWithVariants.familyId);

    const habitRes = (await tool("laifos_habit_upsert").execute(repo, {
      name: "Hábito Empuje", weeklyTarget: 3, linkedTrainingMode: "routine", linkedFamilyId: routineWithVariants.familyId,
    })) as { created: { id: string } };

    // Past-date session via sibling variant plants full leaf automatically
    const firstLog = (await mut.execute(repo, {
      action: "log_session",
      templateId: routineWithVariants.variants[0]!.id,
      date: "2026-03-10",
      entries: [{ exerciseName: "Flexiones", sets: [{ repsOrSec: 12, completed: true }] }],
    })) as { created: { id: string; finishedAt: string }; linkedHabitUpdates: Array<{ habitId: string; date: string; leafType: string; planted: boolean; alreadyExisted: boolean }> };
    expect(sessionCivilDate(firstLog.created)).toBe("2026-03-10");
    expect(firstLog.linkedHabitUpdates).toEqual([
      expect.objectContaining({ habitId: habitRes.created.id, date: "2026-03-10", leafType: "full", planted: true, alreadyExisted: false }),
    ]);

    // Second session on same date does NOT duplicate leaf
    const dupLog = (await mut.execute(repo, {
      action: "log_session",
      templateId: routineWithVariants.variants[1]!.id,
      date: "2026-03-10",
      entries: [{ exerciseName: "Fondos", sets: [{ repsOrSec: 8, completed: true }] }],
    })) as { linkedHabitUpdates: Array<{ planted: boolean; alreadyExisted: boolean; leafType: string }> };
    expect(dupLog.linkedHabitUpdates[0]).toMatchObject({ planted: false, alreadyExisted: true, leafType: "full" });

    // Gentle session plants minimal leaf
    const gentleLog = (await mut.execute(repo, {
      action: "log_session",
      templateId: routineWithVariants.created.id,
      date: "2026-03-11",
      gentle: true,
      entries: [{ exerciseName: "Flexiones", sets: [{ repsOrSec: 6, completed: true }] }],
    })) as { linkedHabitUpdates: Array<{ date: string; leafType: string; planted: boolean }> };
    expect(gentleLog.linkedHabitUpdates[0]).toMatchObject({ date: "2026-03-11", leafType: "minimal", planted: true });

    // Move session date via update_session
    const moved = (await mut.execute(repo, {
      action: "update_session", sessionId: firstLog.created.id, date: "2026-03-08",
    })) as { updated: { finishedAt: string } };
    expect(sessionCivilDate(moved.updated)).toBe("2026-03-08");

    const habitsSnap = (await tool("laifos_habits_list").execute(repo, { date: "2026-03-11" })) as {
      habits: Array<{ id: string; logs: Array<{ date: string; leafType?: string }> }>;
    };
    const syncedHabit = habitsSnap.habits.find((h) => h.id === habitRes.created.id)!;
    expect(syncedHabit.logs).toHaveLength(2);
    expect(syncedHabit.logs.find((l) => l.date === "2026-03-10")?.leafType).toBe("full");
    expect(syncedHabit.logs.find((l) => l.date === "2026-03-11")?.leafType).toBe("minimal");
  });

  it("keeps all modified and core MCP tool schemas strictly Gemini/OpenAPI compatible", () => {
    const targetNames = new Set([
      "laifos_habits_list", "laifos_habit_upsert", "laifos_habit_log",
      "laifos_get_today", "laifos_search",
      "laifos_training_mutate", "laifos_training_warmup", "laifos_training_get",
      "laifos_training_live", "laifos_training_live_get",
    ]);
    for (const item of MCP_CATALOG) {
      if (targetNames.has(item.name)) assertGeminiSchema(item.inputSchema, item.name, true);
    }
  });
});
