import { describe, expect, it } from "vitest";
import {
  buildRoutineVariantsAiContextPreview,
  computeMuscleReadiness,
  generateRoutineWithVariantsWithAi,
  materializeRoutineVariantsProposal,
  routineFamily,
  type CalisthenicsExercise,
  type WorkoutTemplate,
} from "../src/index.ts";

const EXERCISES: CalisthenicsExercise[] = [
  {
    id: "ex-pullup",
    name: "Dominadas",
    pattern: "pull_v",
    mode: "reps",
    equipment: "pullup_bar",
    primaryMuscles: ["upper-back", "biceps"],
    secondaryMuscles: ["forearm"],
    easierId: "ex-row",
    mediaLinks: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "ex-row",
    name: "Remo con maleta",
    pattern: "pull_h",
    mode: "reps",
    equipment: "none",
    primaryMuscles: ["upper-back", "biceps"],
    secondaryMuscles: ["abs"],
    harderId: "ex-pullup",
    mediaLinks: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "ex-hang",
    name: "Colgado activo",
    pattern: "pull_v",
    mode: "hold",
    equipment: "pullup_bar",
    primaryMuscles: ["forearm", "upper-back"],
    secondaryMuscles: [],
    mediaLinks: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

describe("AI routine with variants generation and defensive parsing", () => {
  it("parses fenced JSON with <think>, resolves catalog ids defensively, and materializes shared familyId", async () => {
    const muscleMap = computeMuscleReadiness([], EXERCISES, []);
    const context = buildRoutineVariantsAiContextPreview({
      muscleMap,
      exercises: EXERCISES,
      linkedHabitSummary: "Calistenia: 2 de 3 esta semana (falta 1 hoja antes del domingo)",
    });
    expect(context).toContain("Calistenia: 2 de 3 esta semana");
    expect(context).toContain("Progresiones del catálogo");

    const proposal = await generateRoutineWithVariantsWithAi({
      prompt: "Rutina de tirón para casa con maleta, universidad con barra y express 15 min",
      exercises: EXERCISES,
      muscleMap,
      linkedHabitSummary: "Calistenia: 2 de 3 esta semana",
      runChat: async () => ({
        content: `<think>Planning variants</think>
\`\`\`json
{
  "summary": "Tres opciones de tirón adaptadas a tu espacio.",
  "baseName": "Tirón",
  "kind": "strength",
  "warmupSteps": [
    { "title": "Círculos de hombros", "durationSeconds": 45, "note": "Amplios y sin prisa" },
    { "title": "Activación escapular", "durationSeconds": 45 }
  ],
  "variants": [
    {
      "label": "Casa",
      "exercises": [
        { "exerciseId": "ex-row", "targetSets": 3, "targetRepsOrSec": 12, "restSeconds": 75 },
        { "exerciseId": "hallucinated-id", "targetSets": 3, "targetRepsOrSec": 10, "restSeconds": 60 }
      ]
    },
    {
      "label": "Universidad",
      "exercises": [
        { "exerciseId": "Dominadas", "targetSets": 3, "targetRepsOrSec": 6, "restSeconds": 90 },
        { "exerciseId": "ex-hang", "targetSets": 2, "targetRepsOrSec": 25, "restSeconds": 60 }
      ]
    }
  ]
}
\`\`\``,
        provider: "openai",
        model: "test",
        attempts: [],
        fallbackUsed: false,
      }),
    });

    expect(proposal.variants).toHaveLength(2);
    // Hallucinated id dropped, name-matched "Dominadas" resolved to ex-pullup
    expect(proposal.variants[0]!.exercises.map((e) => e.exerciseId)).toEqual(["ex-row"]);
    expect(proposal.variants[1]!.exercises.map((e) => e.exerciseId)).toEqual(["ex-pullup", "ex-hang"]);

    const templates = materializeRoutineVariantsProposal({ proposal, orderIndexStart: 2 });
    expect(templates).toHaveLength(2);
    expect(templates[0]!.name).toBe("Tirón (Casa)");
    expect(templates[0]!.familyId).toBeUndefined();
    expect(templates[1]!.name).toBe("Tirón (Universidad)");
    expect(templates[1]!.familyId).toBe(templates[0]!.id);
    expect(routineFamily(templates[0]!)).toBe(routineFamily(templates[1]!));
    expect(templates[0]!.customWarmup).toHaveLength(2);
    expect(templates[0]!.customWarmup![0]!.name).toBe("Círculos de hombros");
  });

  it("attaches generated variant to an existing routine familyId", async () => {
    const existing: WorkoutTemplate = {
      id: "tpl-root",
      name: "Tirón",
      kind: "strength",
      orderIndex: 0,
      exercises: [{ exerciseId: "ex-pullup", targetSets: 3, targetRepsOrSec: 6, restSeconds: 90 }],
      mediaLinks: [],
      archived: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    const proposal = await generateRoutineWithVariantsWithAi({
      prompt: "Crea una versión suave para días de poca energía",
      exercises: EXERCISES,
      muscleMap: computeMuscleReadiness([], EXERCISES, []),
      existingTemplate: existing,
      runChat: async () => ({
        content: JSON.stringify({
          summary: "Versión ligera de tirón.",
          baseName: "Tirón",
          kind: "strength",
          variants: [
            {
              label: "Suave",
              exercises: [{ exerciseId: "ex-row", targetSets: 2, targetRepsOrSec: 8, restSeconds: 60 }],
            },
          ],
        }),
        provider: "openai",
        model: "test",
        attempts: [],
        fallbackUsed: false,
      }),
    });

    const created = materializeRoutineVariantsProposal({ proposal, existingTemplate: existing });
    expect(created).toHaveLength(1);
    expect(created[0]!.familyId).toBe("tpl-root");
    expect(created[0]!.name).toBe("Tirón (Suave)");
  });
});
