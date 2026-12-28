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

});
