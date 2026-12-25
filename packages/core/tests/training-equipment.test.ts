import { describe, expect, it } from "vitest";
import {
  adaptWorkoutWithAi,
  buildTodayAdjustedTemplate,
  buildTrainingAiContextPreview,
  computeMuscleReadiness,
  createOptionalStarterLibrary,
  findIncompatibleExercises,
  formatTodayEquipmentLabel,
  isExerciseCompatibleWithEquipment,
  suggestCompatibleReplacements,
} from "../src/index.ts";

const NOW = "2026-12-25T12:00:00.000Z";

describe("today equipment engine", () => {
  it("treats null as all equipment and always allows floor exercises", () => {
    expect(isExerciseCompatibleWithEquipment({ equipment: "pullup_bar" }, null)).toBe(true);
    expect(isExerciseCompatibleWithEquipment({ equipment: "none" }, ["none"])).toBe(true);
    expect(isExerciseCompatibleWithEquipment({ equipment: "pullup_bar" }, ["none"])).toBe(false);
    expect(isExerciseCompatibleWithEquipment({ equipment: "pullup_bar" }, ["none", "pullup_bar"])).toBe(true);
  });

  it("finds incompatible exercises and suggests compatible replacements without mutating template", () => {
    const { exercises, templates } = createOptionalStarterLibrary(NOW);
    const pullTpl = templates.find((t) => t.id === "tpl-starter-pull")!;
    const originalFirstId = pullTpl.exercises[0]!.exerciseId;

    const incompatible = findIncompatibleExercises(pullTpl, exercises, ["none"]);
    expect(incompatible.length).toBeGreaterThanOrEqual(2);
    expect(incompatible.some((i) => i.exercise.id === "ex-pullup")).toBe(true);

    const pullup = exercises.find((e) => e.id === "ex-pullup")!;
    const suggestions = suggestCompatibleReplacements(pullup, exercises, ["none"]);
    expect(suggestions.every((e) => e.equipment === "none")).toBe(true);
    expect(suggestions.some((e) => e.id === "ex-pullup")).toBe(false);

    const adjusted = buildTodayAdjustedTemplate(pullTpl, { 0: suggestions[0]!.id });
    expect(adjusted.exercises[0]!.exerciseId).toBe(suggestions[0]!.id);
    expect(pullTpl.exercises[0]!.exerciseId).toBe(originalFirstId);
  });

  it("formats compact Spanish equipment labels", () => {
    expect(formatTodayEquipmentLabel(null)).toBe("Equipo: Todo");
    expect(formatTodayEquipmentLabel(["none"])).toBe("Hoy: Solo suelo");
    expect(formatTodayEquipmentLabel(["none", "pullup_bar", "parallettes"])).toBe("Hoy: Parque");
    expect(formatTodayEquipmentLabel(["pullup_bar", "rings"])).toBe("Hoy: Barra, Anillas");
    expect(formatTodayEquipmentLabel(["none", "pullup_bar", "rings", "bands"])).toBe("Hoy: 4 equipos");
  });

  it("filters AI context preview and adaptWorkoutWithAi by todayEquipment", async () => {
    const { exercises, templates } = createOptionalStarterLibrary(NOW);
    const pullTpl = templates.find((t) => t.id === "tpl-starter-pull")!;
    const muscleMap = computeMuscleReadiness([], exercises, [], new Date(NOW));

    const preview = buildTrainingAiContextPreview({
      muscleMap,
      exercises,
      template: pullTpl,
      todayEquipment: ["none"],
    });
    expect(preview).toContain("Equipo disponible HOY: Solo suelo");
    expect(preview).toContain("ex-pushup");
    expect(preview).not.toContain("ex-pullup");

    await expect(
      adaptWorkoutWithAi({
        template: pullTpl,
        exercises,
        muscleMap,
        todayEquipment: ["none"],
        userNote: "Solo tengo suelo hoy",
        runChat: async () => ({
          content: JSON.stringify({
            summary: "Versión con barra",
            exercises: [{ exerciseId: "ex-pullup", targetSets: 2, targetRepsOrSec: 5, restSeconds: 90 }],
          }),
          provider: "openai",
          model: "mock",
          attempts: [],
          fallbackUsed: false,
        }),
      }),
    ).rejects.toThrow("NO_VALID_EXERCISES");

    const ok = await adaptWorkoutWithAi({
      template: pullTpl,
      exercises,
      muscleMap,
      todayEquipment: ["none"],
      userNote: "Solo tengo suelo hoy",
      runChat: async () => ({
        content: JSON.stringify({
          summary: "Versión solo suelo",
          exercises: [{ exerciseId: "ex-plank", targetSets: 2, targetRepsOrSec: 30, restSeconds: 60 }],
        }),
        provider: "openai",
        model: "mock",
        attempts: [],
        fallbackUsed: false,
      }),
    });
    expect(ok.exercises).toHaveLength(1);
    expect(ok.exercises[0]!.exerciseId).toBe("ex-plank");
  });
});
