import { describe, expect, it } from "vitest";
import { draftExerciseWithAi, sanitizeExerciseDraft } from "../src/ai/exercise-draft.ts";

describe("draftExerciseWithAi", () => {
  it("parses fenced JSON with <think> tags and deduplicates secondary muscles against primary", async () => {
    const result = await draftExerciseWithAi({
      name: "planch lean",
      runChat: async () => ({
        provider: "gemini",
        model: "demo-model",
        attempts: [],
        fallbackUsed: false,
        content: `<think>Analizando planche lean...</think>
\`\`\`json
{
  "name": "Planche lean",
  "alias": "Planche Lean",
  "pattern": "push_h",
  "mode": "hold",
  "equipment": "none",
  "primaryMuscles": ["deltoids", "chest"],
  "secondaryMuscles": ["chest", "abs", "triceps", "abs"],
  "cue": "Bloquea los codos, empuja las escápulas y desplaza los hombros por delante de las muñecas."
}
\`\`\``,
      }),
    });

    expect(result.name).toBe("Planche lean");
    expect(result.alias).toBe("Planche Lean");
    expect(result.pattern).toBe("push_h");
    expect(result.mode).toBe("hold");
    expect(result.equipment).toBe("none");
    expect(result.primaryMuscles).toEqual(["deltoids", "chest"]);
    expect(result.secondaryMuscles).toEqual(["abs", "triceps"]);
    expect(result.cue).toContain("escápulas");
  });

  it("rejects empty names and non-JSON responses", async () => {
    await expect(
      draftExerciseWithAi({
        name: "   ",
        runChat: async () => ({ provider: "gemini", model: "gemini", attempts: [], fallbackUsed: false, content: "{}" }),
      }),
    ).rejects.toThrow("EXERCISE_NAME_REQUIRED");

    await expect(
      draftExerciseWithAi({
        name: "Planche lean",
        runChat: async () => ({ provider: "gemini", model: "gemini", attempts: [], fallbackUsed: false, content: "No sé." }),
      }),
    ).rejects.toThrow("INVALID_EXERCISE_DRAFT_JSON");
  });

  it("rejects unknown muscle names during sanitization", () => {
    expect(() =>
      sanitizeExerciseDraft({
        pattern: "push_h",
        mode: "hold",
        equipment: "none",
        primaryMuscles: ["made-up-muscle"],
      }),
    ).toThrow();
  });
});
