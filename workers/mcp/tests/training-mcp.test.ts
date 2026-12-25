import { describe, expect, it } from "vitest";
import { CORE_MCP_TOOLS } from "../src/mcp/tools.ts";
import type { McpVaultRepo } from "../src/vault/mcp-repo.ts";

function createFakeRepo(): McpVaultRepo {
  const store = new Map<string, { entityType: string; version: number; data: unknown; deletedAt: string | null }>();
  return {
    list: async (entityType) =>
      [...store.entries()]
        .filter(([, v]) => v.entityType === entityType && v.deletedAt === null)
        .map(([id, v]) => ({ id, version: v.version, data: v.data, updatedAt: "", deletedAt: null })),
    get: async (entityType, _schema, id) => {
      const entry = store.get(id);
      if (!entry || entry.entityType !== entityType || entry.deletedAt !== null) return null;
      return { id, version: entry.version, data: entry.data, updatedAt: "", deletedAt: null };
    },
    put: async (entityType, schema, value, opts) => {
      const parsed = schema.parse(value) as { id: string };
      store.set(parsed.id, {
        entityType,
        version: (opts?.baseVersion ?? 0) + 1,
        data: parsed,
        deletedAt: opts?.deletedAt ?? null,
      });
      return { id: parsed.id, version: (opts?.baseVersion ?? 0) + 1, updatedAt: opts?.updatedAt ?? "" };
    },
  } as McpVaultRepo;
}

describe("MCP training tools", () => {
  it("registers laifos_training_get and laifos_training_mutate", () => {
    const names = CORE_MCP_TOOLS.map((t) => t.name);
    expect(names).toContain("laifos_training_get");
    expect(names).toContain("laifos_training_mutate");
  });

  it("mutates exercises, routines, wiki notes, and muscle feel logs", async () => {
    const repo = createFakeRepo();
    const getTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_get")!;
    const mutTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_mutate")!;

    const exRes = (await mutTool.execute(repo, {
      target: "exercise",
      name: "Flexiones inclinadas",
      pattern: "push_h",
      primaryMuscles: ["chest", "triceps"],
      notes: "Codos a 45°",
      mediaLinks: [{ id: "m1", url: "https://www.instagram.com/reel/C5xDemo123/", platform: "instagram" }],
    })) as { created: { id: string } };

    await mutTool.execute(repo, {
      target: "template",
      name: "Empuje base",
      exercises: [{ exerciseId: exRes.created.id, targetSets: 3, targetRepsOrSec: 8, restSeconds: 90 }],
    });

    await mutTool.execute(repo, {
      target: "muscle_feel",
      muscle: "chest",
      status: "sore",
      note: "Agujetas suaves",
    });

    await mutTool.execute(repo, {
      target: "wiki_note",
      title: "Qué es un primario",
      category: "muscles",
      content: "El músculo que carga más trabajo.",
    });

    const snapshot = (await getTool.execute(repo, {})) as {
      exercises: unknown[];
      templates: unknown[];
      wikiNotes: unknown[];
      muscleReadiness: { chest: { state: string; source: string } };
      nextSession: { template: { name: string } | null };
    };

    expect(snapshot.exercises).toHaveLength(1);
    expect(snapshot.templates).toHaveLength(1);
    expect(snapshot.wikiNotes).toHaveLength(1);
    expect(snapshot.muscleReadiness.chest.state).toBe("recovering");
    expect(snapshot.muscleReadiness.chest.source).toBe("feel");
    expect(snapshot.nextSession.template?.name).toBe("Empuje base");
  });

  it("supports mobility routines, loadNote/exerciseNote, weeklyBalance, and exerciseProgress", async () => {
    const repo = createFakeRepo();
    const getTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_get")!;
    const mutTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_mutate")!;

    const exRes = (await mutTool.execute(repo, {
      target: "exercise",
      name: "Flexiones",
      pattern: "push_h",
      primaryMuscles: ["chest"],
    })) as { created: { id: string } };

    await mutTool.execute(repo, {
      target: "template",
      name: "Movilidad suave",
      kind: "mobility",
      exercises: [],
    });

    await mutTool.execute(repo, {
      target: "session",
      templateName: "Empuje",
      kind: "strength",
      warmedUp: true,
      entries: [
        {
          exerciseId: exRes.created.id,
          loadNote: "+5 kg",
          exerciseNote: "Bajar lento",
          sets: [
            { repsOrSec: 10, completed: true },
            { repsOrSec: 9, completed: true },
          ],
        },
      ],
    });

    await mutTool.execute(repo, {
      target: "session",
      templateName: "Movilidad suave",
      kind: "mobility",
      entries: [],
    });

    const snapshot = (await getTool.execute(repo, { exerciseId: exRes.created.id })) as {
      templates: Array<{ kind?: string }>;
      weeklyBalance: { push: number; mobilitySessions: number };
      exerciseProgress: { bestSet: number; lastLoadNote?: string; lastNote?: string };
    };

    expect(snapshot.templates[0]!.kind).toBe("mobility");
    expect(snapshot.weeklyBalance.push).toBe(2);
    expect(snapshot.weeklyBalance.mobilitySessions).toBe(1);
    expect(snapshot.exerciseProgress.bestSet).toBe(10);
    expect(snapshot.exerciseProgress.lastLoadNote).toBe("+5 kg");
    expect(snapshot.exerciseProgress.lastNote).toBe("Bajar lento");
  });
});
