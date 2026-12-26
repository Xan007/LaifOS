import { describe, expect, it } from "vitest";
import { CORE_MCP_TOOLS, MCP_SCHEMA_HASH, MCP_SERVER_VERSION } from "../src/mcp/tools.ts";

import { createFakeRepo } from "./training-timersFixtures.ts";
describe("MCP training tools", () => {
  it("supports full CRUD parity for global/routine warmups, routines, exercises (with orphan cleanup), and sessions/history", async () => {
    const repo = createFakeRepo();
    const getTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_get")!;
    const mutTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_mutate")!;

    // 1. Create exercises linked via easierId/harderId
    const exEasy = (await mutTool.execute(repo, {
      action: "create_exercise",
      name: "Flexiones inclinadas",
      pattern: "push_h",
      primaryMuscles: ["chest"],
    })) as { created: { id: string } };
    const exHard = (await mutTool.execute(repo, {
      action: "create_exercise",
      name: "Flexiones diamante",
      pattern: "push_h",
      primaryMuscles: ["chest", "triceps"],
      easierId: exEasy.created.id,
    })) as { created: { id: string } };
    await mutTool.execute(repo, {
      action: "update_exercise",
      id: exEasy.created.id,
      harderId: exHard.created.id,
    });

    // 2. Create routine with repRangeMin/Max and tempo
    const tpl = (await mutTool.execute(repo, {
      action: "create_routine",
      name: "Empuje calibrado",
      kind: "strength",
      exercises: [
        {
          exerciseId: exEasy.created.id,
          targetSets: 3,
          targetRepsOrSec: 8,
          restSeconds: 90,
          repRangeMin: 8,
          repRangeMax: 12,
          tempo: "2-1-2",
        },
        { exerciseId: exHard.created.id, targetSets: 3, targetRepsOrSec: 6, restSeconds: 90 },
      ],
    })) as { created: { id: string } };

    // 3. Global warmup -> Routine warmup -> Clear routine -> Clear global
    await mutTool.execute(repo, {
      action: "set_global_warmup",
      steps: [
        { id: "g1", name: "Muñecas", durationSeconds: 40, transitionSeconds: 5 },
        { id: "g2", name: "Hombros", durationSeconds: 50 },
      ],
    });
    let snap = (await getTool.execute(repo, {})) as {
      globalWarmup: Array<{ name: string }>;
      templates: Array<{
        id: string;
        effectiveWarmup: { source: string; totalSeconds: number; steps: Array<{ name: string }> };
        exercises: Array<{ exerciseId: string; tempo?: string; repRangeMax?: number }>;
      }>;
      recentSessions: Array<{ id: string; note?: string; entries: Array<{ effort?: string }> }>;
      progressionSuggestions: Array<{ kind: string }>;
      settings: { todayEquipment?: string[] | null; schedulingMode: string };
    };
    expect(snap.globalWarmup).toHaveLength(2);
    expect(snap.templates[0]!.effectiveWarmup.source).toBe("global");
    expect(snap.templates[0]!.effectiveWarmup.totalSeconds).toBe(100); // 5 + 40 + 5 + 50
    expect(snap.templates[0]!.exercises[0]!.tempo).toBe("2-1-2");
    expect(snap.templates[0]!.exercises[0]!.repRangeMax).toBe(12);

    await mutTool.execute(repo, {
      action: "set_routine_warmup",
      routineId: tpl.created.id,
      steps: [{ id: "r1", name: "Escápulas", durationSeconds: 60 }],
    });
    snap = (await getTool.execute(repo, {})) as typeof snap;
    expect(snap.templates[0]!.effectiveWarmup.source).toBe("routine");
    expect(snap.templates[0]!.effectiveWarmup.totalSeconds).toBe(65);

    await mutTool.execute(repo, { action: "clear_routine_warmup", routineId: tpl.created.id });
    snap = (await getTool.execute(repo, {})) as typeof snap;
    expect(snap.templates[0]!.effectiveWarmup.source).toBe("global");

    await mutTool.execute(repo, { action: "clear_global_warmup" });
    snap = (await getTool.execute(repo, {})) as typeof snap;
    expect(snap.templates[0]!.effectiveWarmup.source).toBe("auto");

    // 4. Sessions CRUD + effort + progressionSuggestions + clear_training_history safety
    const ses = (await mutTool.execute(repo, {
      action: "log_session",
      templateId: tpl.created.id,
      templateName: "Empuje calibrado",
      kind: "strength",
      warmedUp: true,
      entries: [
        {
          exerciseId: exEasy.created.id,
          effort: "easy",
          sets: [
            { repsOrSec: 8, completed: true },
            { repsOrSec: 8, completed: true },
            { repsOrSec: 8, completed: true },
          ],
        },
      ],
    })) as { created: { id: string } };

    await mutTool.execute(repo, { action: "update_session", id: ses.created.id, note: "Muy fluido" });
    snap = (await getTool.execute(repo, {})) as typeof snap;
    expect(snap.recentSessions[0]!.note).toBe("Muy fluido");
    expect(snap.recentSessions[0]!.entries[0]!.effort).toBe("easy");
    expect(snap.progressionSuggestions[0]!.kind).toBe("increase_target");

    await expect(mutTool.execute(repo, { action: "clear_training_history" })).rejects.toThrow("CONFIRM_REQUIRED");
    const cleared = (await mutTool.execute(repo, { action: "clear_training_history", confirm: true })) as { clearedCount: number };
    expect(cleared.clearedCount).toBe(1);

    // 5. Settings parity (todayEquipment & rotationMode)
    await mutTool.execute(repo, { action: "update_settings", todayEquipment: ["none"], rotationMode: "free" });
    snap = (await getTool.execute(repo, {})) as typeof snap;
    expect(snap.settings.todayEquipment).toEqual(["none"]);
    expect(snap.settings.schedulingMode).toBe("free");

    // 6. Delete exercise cleans orphan refs in template & harderId link
    await mutTool.execute(repo, { action: "delete_exercise", id: exHard.created.id });
    const afterExDel = (await getTool.execute(repo, {})) as {
      exercises: Array<{ id: string; harderId?: string }>;
      templates: Array<{ id: string; exercises: Array<{ exerciseId: string }> }>;
    };
    expect(afterExDel.exercises).toHaveLength(1);
    expect(afterExDel.exercises[0]!.harderId).toBeUndefined();
    expect(afterExDel.templates[0]!.exercises.map((e) => e.exerciseId)).toEqual([exEasy.created.id]);

    // 7. Delete routine
    await mutTool.execute(repo, { action: "delete_routine", id: tpl.created.id });
    const afterTplDel = (await getTool.execute(repo, {})) as { templates: unknown[] };
    expect(afterTplDel.templates).toHaveLength(0);
  });

  it("exposes dedicated laifos_training_warmup, auto-generates step ids, exposes warmup schema fields, and versions serverInfo by schema hash", async () => {
    const repo = createFakeRepo();
    const getTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_get")!;
    const warmupTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_warmup")!;
    const mutTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_mutate")!;

    expect(warmupTool).toBeDefined();
    expect(MCP_SCHEMA_HASH).toMatch(/^[0-9a-f]{8}$/);
    expect(MCP_SERVER_VERSION).toContain(MCP_SCHEMA_HASH);

    // Contract check: laifos_training_mutate inputSchema exposes all warmup & CRUD fields
    const props = (mutTool.inputSchema as { properties: Record<string, unknown> }).properties;
    for (const key of [
      "action",
      "target",
      "steps",
      "warmupSteps",
      "globalWarmup",
      "customWarmup",
      "warmupMode",
      "executionStyle",
      "todayEquipment",
      "availableEquipment",
      "confirm",
    ]) {
      expect(props[key], `Missing property "${key}" in laifos_training_mutate inputSchema`).toBeDefined();
    }

    // 8 cefalocaudal timed steps WITHOUT manual ids
    const stepsWithoutIds = [
      { name: "Cuello suave", durationSeconds: 30 },
      { name: "Círculos de hombros", durationSeconds: 30 },
      { name: "Rotación de muñecas", durationSeconds: 30 },
      { name: "Rotación torácica", durationSeconds: 35 },
      { name: "Círculos de cadera", durationSeconds: 35 },
      { name: "Rodillas suaves", durationSeconds: 30 },
      { name: "Movilidad de tobillos", durationSeconds: 30 },
      { name: "Activación ligera", durationSeconds: 35 },
    ];

    await warmupTool.execute(repo, {
      scope: "global",
      operation: "set",
      steps: stepsWithoutIds,
    });

    const snap = (await getTool.execute(repo, {})) as {
      globalWarmup: Array<{ id: string; name: string; durationSeconds: number }>;
    };
    expect(snap.globalWarmup).toHaveLength(8);
    expect(snap.globalWarmup.every((s) => typeof s.id === "string" && s.id.length > 0)).toBe(true);

    // Also works via target:'settings' + globalWarmup and target:'warmup' + warmupSteps
    await mutTool.execute(repo, {
      target: "warmup",
      scope: "global",
      warmupSteps: stepsWithoutIds.slice(0, 3),
    });
    const snap2 = (await getTool.execute(repo, {})) as { globalWarmup: unknown[] };
    expect(snap2.globalWarmup).toHaveLength(3);
  });

  it("keeps every MCP tool inputSchema free of Gemini-incompatible keywords and empty objects", () => {
    const forbidden = new Set(["additionalProperties", "oneOf", "anyOf", "$ref"]);
    const assertClean = (node: unknown, path: string, isRoot: boolean): void => {
      if (Array.isArray(node)) {
        node.forEach((item, index) => assertClean(item, `${path}[${index}]`, false));
        return;
      }
      if (node && typeof node === "object") {
        const record = node as Record<string, unknown>;
        if (!isRoot && record.type === "object") {
          const props = record.properties;
          expect(
            Boolean(props && typeof props === "object" && !Array.isArray(props) && Object.keys(props).length > 0),
            `Nested object schema at ${path} must declare non-empty properties`,
          ).toBe(true);
        }
        for (const [key, value] of Object.entries(record)) {
          expect(forbidden.has(key), `Forbidden keyword "${key}" at ${path}`).toBe(false);
          assertClean(value, `${path}.${key}`, false);
        }
      }
    };

    for (const tool of CORE_MCP_TOOLS) {
      assertClean(tool.inputSchema, tool.name, true);
    }
  });
});
