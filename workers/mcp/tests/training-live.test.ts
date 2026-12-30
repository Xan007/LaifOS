import { describe, expect, it } from "vitest";
import {
  LIVE_WORKOUT_ID, liveWorkoutSchema, mergeLiveFrame, type LiveFrame,
  createOptionalStarterLibrary, groupRoutines, buildShortSessionTemplate,
} from "@laifos/core";
import { createFakeRepo } from "./training-timersFixtures.ts";
import { CORE_MCP_TOOLS, MCP_CATALOG, resolveTool, toolCatalog } from "../src/mcp/tools.ts";
import { resolveScopes } from "../src/routes/scopes.ts";

const frame: LiveFrame = {
  templateName: "Empuje",
  executionStyle: "sets",
  focus: 0,
  rest: null,
  items: ["A", "B"].map(name => ({
    exerciseId: name, mode: "reps", name, restSeconds: 60,
    sets: [{ completed: false, repsOrSec: 5 }],
  })),
};

describe("live workouts", () => {
  it("updates a pending frame, controls rest/sets/effort/style, rejects stale retries and merges Split-Lock edits", async () => {
    const repo = createFakeRepo();
    const read = CORE_MCP_TOOLS.find(t => t.name === "laifos_training_live_get")!;
    const write = CORE_MCP_TOOLS.find(t => t.name === "laifos_training_live")!;
    expect(await read.execute(repo, {})).toEqual({ active: false });
    const now = new Date().toISOString();
    const state = { id: LIVE_WORKOUT_ID, startedAt: now, updatedAt: now, revision: crypto.randomUUID(), frame } as const;
    await repo.put("training_live", liveWorkoutSchema, state);
    const { revision } = await read.execute(repo, {}) as { revision: string };
    const edit = { revision, exercise: 2, focus: true, set: 1, completed: true, repsOrSec: 4 };
    await expect(write.execute(repo, { ...edit, set: 5 })).rejects.toThrow("INVALID_WORKOUT_POSITION");
    const result = await write.execute(repo, edit) as { revision: string };
    await expect(write.execute(repo, edit)).rejects.toThrow("RECORD_CONFLICT");

    const step2 = await write.execute(repo, {
      revision: result.revision,
      exercise: 2,
      restSeconds: 40,
      addSet: true,
      effort: "target",
      restAction: "start",
      restDurationSeconds: 75,
      executionStyle: "circuit",
      coachMessage: "Buen ritmo, respira",
    }) as { revision: string; executionStyle: string };
    expect(step2.executionStyle).toBe("circuit");

    const current = await read.execute(repo, {}) as {
      templateName: string;
      executionStyle: string;
      exercises: LiveFrame["items"];
      focus: number;
    };
    expect(current.templateName).toBe("Empuje");
    expect(current.executionStyle).toBe("circuit");
    expect(current.focus).toBe(2);
    expect(current.exercises[1]).toMatchObject({
      restSeconds: 40,
      effort: "target",
      sets: [
        { completed: true, repsOrSec: 4 },
        { completed: false, repsOrSec: 4 },
      ],
    });

    // Simulate Split-Lock: phone edited set 1 locally while MCP updated restSeconds, effort, and added set 2
    const locked = structuredClone(frame);
    locked.items[1]!.sets[0]!.repsOrSec = 7;
    const merged = mergeLiveFrame(locked, frame, {
      executionStyle: "circuit",
      focus: 1,
      items: current.exercises,
    });
    expect(merged.executionStyle).toBe("circuit");
    expect(merged.items[1]).toMatchObject({
      restSeconds: 40,
      effort: "target",
      sets: [
        { completed: false, repsOrSec: 7 },
        { completed: false, repsOrSec: 4 },
      ],
    });
    await repo.put("training_live", liveWorkoutSchema, { ...state, frame: null });
    expect(await read.execute(repo, {})).toEqual({ active: false });
  });

  it("groups alternatives and keeps seconds separate from repetitions", () => {
    const { exercises, templates } = createOptionalStarterLibrary();
    const original = templates[0]!;
    const variant = { ...original, id: "variant", familyId: original.id };
    expect(groupRoutines([...templates, variant], variant.id)).toEqual([variant, ...templates.slice(1)]);
    expect(groupRoutines([variant])).toEqual([variant]);
    for (const ex of exercises) {
      if (ex.easierId) expect(exercises.find(e => e.id === ex.easierId)?.mode).toBe(ex.mode);
    }
    const pull = templates.find(t => t.exercises.some(e => e.exerciseId === "ex-pullup"))!;
    expect(buildShortSessionTemplate(pull, exercises).exercises.some(e => e.exerciseId === "ex-assisted-pullup")).toBe(true);
  });
});

it("enforces grants, prevents mixed queries from writing, and keeps all schemas Gemini-compatible", async () => {
  const read = new Set(["laifos:read"]);
  expect(resolveScopes("laifos:read", "laifos:read laifos:write")).toBeNull();
  expect(resolveScopes("laifos:read laifos:write", "laifos:read")).toBe("laifos:read");
  expect(resolveScopes("laifos:read laifos:write", "laifos:write laifos:read")).toBe("laifos:write laifos:read");
  expect(resolveScopes("laifos:read extra")).toBeNull();
  const catalog = toolCatalog(read);
  expect(catalog.every(tool => tool.annotations.readOnlyHint)).toBe(true);
  expect(new Set(CORE_MCP_TOOLS.map(tool => tool.name)).size).toBe(CORE_MCP_TOOLS.length);
  for (const tool of catalog) expect(resolveTool(tool.name, read)?.action).toBe("read");
  for (const name of ["laifos_cook_live", "laifos_shopping_groups", "laifos_price_book"]) {
    const tool = resolveTool(name, read)!;
    expect(tool.action).toBe("read");
    expect(() => tool.execute(createFakeRepo(), { action: "delete" })).toThrow("MISSING_SCOPE");
  }

  // Verify zero array-typed JSON Schema `type` fields across all MCP tools (Gemini rejects `type: [...]`)
  const walkSchema = (node: unknown, path: string) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((v, idx) => walkSchema(v, `${path}[${idx}]`));
      return;
    }
    const obj = node as Record<string, unknown>;
    if ("type" in obj && !path.endsWith(".properties")) {
      expect(typeof obj.type, `Invalid array type at ${path}`).toBe("string");
    }
    for (const [k, v] of Object.entries(obj)) walkSchema(v, `${path}.${k}`);
  };
  for (const tool of MCP_CATALOG) walkSchema(tool.inputSchema, tool.name);
});
