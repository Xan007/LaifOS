import { describe, expect, it } from "vitest";
import { CORE_MCP_TOOLS } from "../src/mcp/tools.ts";

import { createFakeRepo } from "./training-timersFixtures.ts";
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

  it("persists dailyWellbeing and superset groupId via MCP tools", async () => {
    const repo = createFakeRepo();
    const getTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_get")!;
    const mutTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_mutate")!;
    const todayDate = (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    })();

    const exA = (await mutTool.execute(repo, { target: "exercise", name: "Dominadas" })) as { created: { id: string } };
    const exB = (await mutTool.execute(repo, { target: "exercise", name: "Flexiones" })) as { created: { id: string } };

    await mutTool.execute(repo, {
      target: "template",
      name: "Pareja rápida",
      exercises: [
        { exerciseId: exA.created.id, targetSets: 3, targetRepsOrSec: 6, restSeconds: 90, groupId: "g-1" },
        { exerciseId: exB.created.id, targetSets: 3, targetRepsOrSec: 10, restSeconds: 90, groupId: "g-1" },
      ],
    });

    await mutTool.execute(repo, {
      target: "settings",
      dailyWellbeing: { date: todayDate, status: "rest" },
    });

    const snapshot = (await getTool.execute(repo, {})) as {
      todayWellbeing: string;
      templates: Array<{ exercises: Array<{ groupId?: string }> }>;
      settings: { dailyWellbeing?: { date: string; status: string } };
    };

    expect(snapshot.todayWellbeing).toBe("rest");
    expect(snapshot.settings.dailyWellbeing?.status).toBe("rest");
    expect(snapshot.templates[0]!.exercises[0]!.groupId).toBe("g-1");
    expect(snapshot.templates[0]!.exercises[1]!.groupId).toBe("g-1");
  });

  it("logs a free session without templateId or templateName and updates fatigue and balance", async () => {
    const repo = createFakeRepo();
    const getTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_get")!;
    const mutTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_mutate")!;

    const exRes = (await mutTool.execute(repo, {
      target: "exercise",
      name: "Flexiones",
      pattern: "push_h",
      primaryMuscles: ["chest", "triceps"],
    })) as { created: { id: string } };

    const logRes = (await mutTool.execute(repo, {
      action: "log_session",
      entries: [
        {
          exerciseId: exRes.created.id,
          sets: [
            { repsOrSec: 12, completed: true },
            { repsOrSec: 12, completed: true },
            { repsOrSec: 10, completed: true },
          ],
        },
        {
          exerciseName: "Sentadilla búlgara",
          pattern: "legs",
          sets: [
            { repsOrSec: 10, completed: true },
            { repsOrSec: 10, completed: true },
          ],
        },
      ],
    })) as { created: { id: string; templateId?: string; templateName: string } };

    expect(logRes.created.templateId).toBeUndefined();
    expect(logRes.created.templateName).toBe("Sesión libre");

    const snapshot = (await getTool.execute(repo, {})) as {
      templates: unknown[];
      recentSessions: Array<{ id: string; templateName: string; templateId?: string }>;
      weeklyBalance: { push: number; legs: number; totalStrengthSets: number };
      muscleReadiness: { chest: { state: string }; quadriceps: { state: string } };
    };

    expect(snapshot.templates).toHaveLength(0);
    expect(snapshot.recentSessions[0]!.templateName).toBe("Sesión libre");
    expect(snapshot.weeklyBalance.push).toBe(3);
    expect(snapshot.weeklyBalance.legs).toBe(2);
    expect(snapshot.weeklyBalance.totalStrengthSets).toBe(5);
    expect(snapshot.muscleReadiness.chest.state).not.toBe("fresh");
    expect(snapshot.muscleReadiness.quadriceps.state).not.toBe("fresh");
  });

  it("exposes builtInMotionCatalog and motionStatus, and supports creating/updating/clearing custom motionSpec", async () => {
    const repo = createFakeRepo();
    const getTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_get")!;
    const mutTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_mutate")!;

    await mutTool.execute(repo, {
      action: "create_exercise",
      name: "Flexiones normales",
      pattern: "push_h",
      primaryMuscles: ["chest"],
    });
    await mutTool.execute(repo, {
      action: "create_exercise",
      name: "Remo con maleta",
      pattern: "pull_h",
      primaryMuscles: ["upper-back"],
    });
    const customRes = (await mutTool.execute(repo, {
      action: "create_exercise",
      name: "Curl con palo y maleta",
      pattern: "pull_h",
      primaryMuscles: ["biceps"],
      motionSpec: {
        view: "side",
        tempo: "rep",
        cycleMs: 2400,
        phaseLabel: "Sube controlado",
        facing: -1,
        footMode: "floor",
        props: [
          { kind: "floor", y: 136 },
          { kind: "tether", from: "handN", to: "handF", tone: "inkSoft", layer: "front" },
          {
            kind: "custom",
            layer: "front",
            attachTo: "handN",
            shapes: [{ type: "rect", x: -6, y: 2, w: 12, h: 10, fill: "surface", stroke: "accent" }],
          },
        ],
        start: { hip: [130, 92], shoulder: [130, 62], handN: [128, 94], footN: [130, 134] },
        peak: { hip: [130, 92], shoulder: [130, 62], handN: [112, 74], footN: [130, 134] },
      },
    })) as { created: { id: string; motionSpec?: { id?: string; phaseLabel: string } } };

    expect(customRes.created.motionSpec?.id).toBe(customRes.created.id);
    expect(customRes.created.motionSpec?.phaseLabel).toBe("Sube controlado");

    const snap1 = (await getTool.execute(repo, {})) as {
      builtInMotionCatalog: Array<{ id: string }>;
      exercises: Array<{ name: string; motionStatus: string; builtInMotionId?: string }>;
    };
    expect(snap1.builtInMotionCatalog).toHaveLength(44);
    expect(snap1.exercises.find((e) => e.name === "Flexiones normales")).toMatchObject({
      motionStatus: "builtin",
      builtInMotionId: "ex-pushup",
    });
    expect(snap1.exercises.find((e) => e.name === "Remo con maleta")).toMatchObject({
      motionStatus: "none",
    });
    expect(snap1.exercises.find((e) => e.name === "Curl con palo y maleta")).toMatchObject({
      motionStatus: "custom",
    });

    // Clear custom motionSpec using null
    await mutTool.execute(repo, {
      action: "update_exercise",
      exerciseId: customRes.created.id,
      motionSpec: null,
    });
    const snap2 = (await getTool.execute(repo, {})) as {
      exercises: Array<{ id: string; motionStatus: string; motionSpec?: unknown }>;
    };
    const cleared = snap2.exercises.find((e) => e.id === customRes.created.id);
    expect(cleared?.motionStatus).toBe("none");
    expect(cleared?.motionSpec).toBeUndefined();

    // Invalid motionSpec fails Zod validation cleanly
    await expect(
      mutTool.execute(repo, {
        action: "create_exercise",
        name: "Inválido",
        motionSpec: {
          view: "side",
          tempo: "rep",
          phaseLabel: "Bad",
          props: [{ kind: "custom", shapes: [{ type: "path", d: "M 0 0 <script>" }] }],
          start: { hip: [130, 92], shoulder: [130, 62], handN: [128, 94], footN: [130, 134] },
          peak: { hip: [130, 92], shoulder: [130, 62], handN: [112, 74], footN: [130, 134] },
        },
      }),
    ).rejects.toThrow();
  });

  it("normalizes fromPoint/toPoint, hip/shoulder anchor aliases, and clearMotionSpec=true", async () => {
    const repo = createFakeRepo();
    const getTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_get")!;
    const mutTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_mutate")!;

    const res = (await mutTool.execute(repo, {
      action: "create_exercise",
      name: "Jalón con banda",
      pattern: "pull_v",
      motionSpec: {
        view: "side",
        tempo: "rep",
        phaseLabel: "Tira abajo",
        props: [
          { kind: "floor", y: 136 },
          { kind: "tether", fromPoint: [130, 20], to: "shoulder", tone: "accent" },
          {
            kind: "custom",
            attachTo: "hip",
            shapes: [{ type: "circle", cx: 0, cy: 0, r: 2, fill: "accent" }],
          },
        ],
        start: { hip: [130, 92], shoulder: [130, 62], handN: [130, 38], footN: [130, 134] },
        peak: { hip: [130, 92], shoulder: [130, 62], handN: [130, 74], footN: [130, 134] },
      },
    })) as { created: { id: string; motionSpec: { props: Array<{ kind: string; from?: unknown; to?: string; attachTo?: string }> } } };

    expect(res.created.motionSpec.props[1]).toMatchObject({
      kind: "tether",
      from: [130, 20],
      to: "shoulderCenter",
    });
    expect(res.created.motionSpec.props[2]).toMatchObject({
      kind: "custom",
      attachTo: "hipCenter",
    });

    await mutTool.execute(repo, {
      action: "update_exercise",
      exerciseId: res.created.id,
      clearMotionSpec: true,
    });
    const snap = (await getTool.execute(repo, {})) as {
      exercises: Array<{ id: string; motionStatus: string; motionSpec?: unknown }>;
    };
    expect(snap.exercises.find((e) => e.id === res.created.id)).toMatchObject({
      motionStatus: "none",
    });
  });

  it("keeps laifos_training_mutate JSON Schema strictly Gemini/OpenAPI compatible", () => {
    const mutTool = CORE_MCP_TOOLS.find((t) => t.name === "laifos_training_mutate")!;
    const check = (node: unknown, path: string, isRoot = false) => {
      if (!node || typeof node !== "object" || Array.isArray(node)) {
        throw new Error(`Invalid schema node at ${path}`);
      }
      const obj = node as Record<string, unknown>;
      expect(typeof obj.type, `Missing type at ${path}`).toBe("string");
      expect(obj.oneOf, `Unexpected oneOf at ${path}`).toBeUndefined();
      expect(obj.anyOf, `Unexpected anyOf at ${path}`).toBeUndefined();
      if (obj.enum !== undefined) {
        expect(obj.type, `enum on non-string type at ${path}`).toBe("string");
      }
      if (obj.type === "object") {
        const props = obj.properties as Record<string, unknown> | undefined;
        if (!isRoot) {
          expect(props && Object.keys(props).length > 0, `Empty object properties at ${path}`).toBe(true);
        }
        for (const [k, v] of Object.entries(props ?? {})) {
          check(v, `${path}.${k}`);
        }
      }
      if (obj.type === "array") {
        expect(obj.items, `Missing array items at ${path}`).toBeDefined();
        check(obj.items, `${path}[]`);
      }
    };
    check(mutTool.inputSchema, "laifos_training_mutate", true);
  });

});
