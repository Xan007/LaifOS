import { describe, expect, it } from "vitest";
import {
  FREE_SESSION_TEMPLATE_ID,
  buildFreeSessionTemplate,
  buildShortSessionTemplate,
  buildTrainingAiContextPreview,
  computeMuscleReadiness,
  createDailyWellbeing,
  createOptionalStarterLibrary,
  getLocalDateKey,
  resolveTodayWellbeing,
  trainingSettingsSchema,
} from "../src/index.ts";

describe("gentle-day helpers", () => {
  it("resolves dailyWellbeing for today and resets automatically on the next date", () => {
    const today = new Date("2026-12-25T10:00:00.000Z");
    const tomorrow = new Date("2026-12-26T10:00:00.000Z");
    const wb = createDailyWellbeing("rest", today);

    expect(wb.date).toBe(getLocalDateKey(today));
    expect(resolveTodayWellbeing({ dailyWellbeing: wb }, today)).toBe("rest");
    expect(resolveTodayWellbeing({ dailyWellbeing: wb }, tomorrow)).toBe("normal");
    expect(resolveTodayWellbeing({ dailyWellbeing: null }, today)).toBe("normal");
    expect(resolveTodayWellbeing(undefined, today)).toBe("normal");
  });

  it("builds a short session without mutating the original template and swaps to easierId when available", () => {
    const { exercises, templates } = createOptionalStarterLibrary("2026-12-20T00:00:00.000Z");
    const original = templates[0]!;
    const snapshotBefore = JSON.stringify(original);

    const short = buildShortSessionTemplate(original, exercises);

    expect(JSON.stringify(original)).toBe(snapshotBefore);
    expect(short.name).toBe(`${original.name} (suave)`);
    expect(short.exercises.length).toBe(original.exercises.length);

    const exById = new Map(exercises.map((e) => [e.id, e]));
    short.exercises.forEach((item, idx) => {
      const origItem = original.exercises[idx]!;
      expect(item.targetSets).toBeLessThanOrEqual(2);
      expect(item.targetSets).toBe(Math.min(2, origItem.targetSets));
      expect(item.targetRepsOrSec).toBe(Math.max(1, Math.round(origItem.targetRepsOrSec * 0.8)));
      const origEx = exById.get(origItem.exerciseId);
      if (origEx?.easierId && exById.has(origEx.easierId)) {
        expect(item.exerciseId).toBe(origEx.easierId);
      } else {
        expect(item.exerciseId).toBe(origItem.exerciseId);
      }
    });
  });

  it("creates an ephemeral free session template with empty exercises", () => {
    const free = buildFreeSessionTemplate("2026-12-25T10:00:00.000Z");
    expect(free.id).toBe(FREE_SESSION_TEMPLATE_ID);
    expect(free.name).toBe("Entreno libre");
    expect(free.kind).toBe("strength");
    expect(free.exercises).toEqual([]);
  });

  it("validates dailyWellbeing in trainingSettingsSchema and stays retrocompatible when omitted", () => {
    const legacy = trainingSettingsSchema.parse({
      id: "training-settings",
      equipment: ["none"],
      schedulingMode: "rotation",
      bodyModel: "male",
      updatedAt: "2026-12-25T10:00:00.000Z",
    });
    expect(legacy.dailyWellbeing).toBeUndefined();

    const withWellbeing = trainingSettingsSchema.parse({
      ...legacy,
      dailyWellbeing: { date: "2026-12-25", status: "light" },
    });
    expect(withWellbeing.dailyWellbeing?.status).toBe("light");
  });

  it("includes today's wellbeing state in buildTrainingAiContextPreview", () => {
    const { exercises } = createOptionalStarterLibrary("2026-12-20T00:00:00.000Z");
    const muscleMap = computeMuscleReadiness([], exercises, []);
    const restPreview = buildTrainingAiContextPreview({
      muscleMap,
      exercises,
      settings: {
        equipment: ["none"],
        dailyWellbeing: createDailyWellbeing("rest"),
      },
    });
    expect(restPreview).toContain("día de descanso elegido");

    const lightPreview = buildTrainingAiContextPreview({
      muscleMap,
      exercises,
      settings: {
        equipment: ["none"],
        dailyWellbeing: createDailyWellbeing("light"),
      },
    });
    expect(lightPreview).toContain("poca energía / modo suave");
  });
});
