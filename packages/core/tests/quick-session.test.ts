import { describe, expect, it } from "vitest";
import {
  buildQuickSession,
  computeExerciseHistory,
  computeMuscleReadiness,
  computeWeeklyPatternBalance,
  createOptionalStarterLibrary,
  getLastExerciseMark,
  inferQuickPattern,
  isPersonalRecord,
  pickNextSession,
  workoutSessionSchema,
  type WorkoutSession,
} from "../src/index.ts";

describe("quick session (Sesión libre)", () => {
  const now = new Date("2026-12-27T18:00:00.000Z");
  const { exercises, templates } = createOptionalStarterLibrary("2026-12-01T10:00:00.000Z");
  const pushup = exercises.find((e) => e.id === "ex-pushup")!;
  const plank = exercises.find((e) => e.id === "ex-plank")!;

  it("builds a valid free session without templateId using compact mode (3 × 12) and yesterday option", () => {
    const session = buildQuickSession({
      day: "today",
      items: [
        {
          exerciseId: pushup.id,
          name: pushup.name,
          mode: pushup.mode,
          setsCount: 3,
          repsOrSec: 12,
          detailed: false,
          detailedSets: [],
          isAdHoc: false,
        },
      ],
      exercises,
      bodyFeelAfter: "good",
      now,
    });

    const parsed = workoutSessionSchema.parse(session);
    expect(parsed.templateId).toBeUndefined();
    expect(parsed.templateName).toBe("Sesión libre");
    expect(parsed.kind).toBe("strength");
    expect(parsed.bodyFeelAfter).toBe("good");
    expect(parsed.entries[0]!.sets).toEqual([
      { repsOrSec: 12, completed: true },
      { repsOrSec: 12, completed: true },
      { repsOrSec: 12, completed: true },
    ]);

    const yesterday = buildQuickSession({
      title: "Algo rápido de pecho",
      day: "yesterday",
      items: [
        {
          exerciseId: pushup.id,
          name: pushup.name,
          mode: pushup.mode,
          setsCount: 3,
          repsOrSec: 10,
          detailed: true,
          detailedSets: [15, 12, 10],
          isAdHoc: false,
        },
      ],
      exercises,
      now,
    });

    expect(yesterday.templateId).toBeUndefined();
    expect(yesterday.templateName).toBe("Algo rápido de pecho");
    expect(Date.parse(yesterday.finishedAt)).toBe(Date.parse("2026-12-26T18:00:00.000Z"));
    expect(yesterday.entries[0]!.sets).toEqual([
      { repsOrSec: 15, completed: true },
      { repsOrSec: 12, completed: true },
      { repsOrSec: 10, completed: true },
    ]);
  });

  it("updates muscle fatigue, weekly balance, exercise history, PRs, and preserves rotation", () => {
    const prior: WorkoutSession = {
      id: "ses-prior-1",
      templateId: templates[0]!.id,
      templateName: templates[0]!.name,
      kind: "strength",
      startedAt: "2026-12-22T18:00:00.000Z",
      finishedAt: "2026-12-22T18:30:00.000Z",
      entries: [
        {
          exerciseId: pushup.id,
          exerciseName: pushup.name,
          sets: [
            { repsOrSec: 10, completed: true },
            { repsOrSec: 10, completed: true },
          ],
        },
      ],
      updatedAt: "2026-12-22T18:30:00.000Z",
      deletedAt: null,
    };

    const freeSession = buildQuickSession({
      id: "ses-free-1",
      title: "Pecho rápido",
      day: "today",
      items: [
        {
          exerciseId: pushup.id,
          name: pushup.name,
          mode: "reps",
          setsCount: 3,
          repsOrSec: 14,
          detailed: false,
          detailedSets: [],
          isAdHoc: false,
        },
      ],
      exercises,
      now,
    });

    const sessions = [prior, freeSession];
    const readiness = computeMuscleReadiness(sessions, exercises, [], now);
    expect(readiness.chest.state).not.toBe("fresh");
    expect(readiness.chest.source).toBe("workout");

    const balance = computeWeeklyPatternBalance(sessions, exercises, now);
    expect(balance.push).toBe(5);
    expect(balance.totalStrengthSets).toBe(5);

    const history = computeExerciseHistory(pushup.id, sessions);
    expect(history.points).toHaveLength(2);
    expect(history.bestSet).toBe(14);
    expect(isPersonalRecord(pushup.id, 14, [prior])).toBe(true);

    // Rotation still advances from templates[0] (prior), not reset or broken by free session
    const next = pickNextSession(templates, sessions, exercises, readiness, { schedulingMode: "rotation" }, now);
    expect(next.template?.id).toBe(templates[1]!.id);
  });

  it("handles ad-hoc exercises with chosen pattern for fatigue and weekly balance", () => {
    const legAdHoc = buildQuickSession({
      day: "today",
      items: [
        {
          exerciseId: "adhoc-split-squat",
          name: "Sentadilla búlgara",
          mode: "reps",
          setsCount: 3,
          repsOrSec: 10,
          detailed: false,
          detailedSets: [],
          isAdHoc: true,
          quickPattern: inferQuickPattern("Sentadilla búlgara"),
        },
      ],
      exercises,
      now,
    });

    expect(legAdHoc.entries[0]!.pattern).toBe("legs");
    expect(legAdHoc.entries[0]!.primaryMuscles).toContain("quadriceps");
    const readiness = computeMuscleReadiness([legAdHoc], exercises, [], now);
    expect(readiness.quadriceps.state).not.toBe("fresh");
    const balance = computeWeeklyPatternBalance([legAdHoc], exercises, now);
    expect(balance.legs).toBe(3);

    const mobilityAdHoc = buildQuickSession({
      day: "today",
      items: [
        {
          exerciseId: "adhoc-mob",
          name: "Estiramiento de cadera",
          mode: "hold",
          setsCount: 2,
          repsOrSec: 40,
          detailed: false,
          detailedSets: [],
          isAdHoc: true,
          quickPattern: inferQuickPattern("Estiramiento de cadera"),
        },
      ],
      exercises,
      now,
    });

    expect(mobilityAdHoc.kind).toBe("mobility");
    const mobBalance = computeWeeklyPatternBalance([mobilityAdHoc], exercises, now);
    expect(mobBalance.mobilitySessions).toBe(1);
    expect(mobBalance.totalStrengthSets).toBe(0);
  });

  it("preloads last real mark and falls back to 3x12 (reps) or 3x30 (hold)", () => {
    expect(getLastExerciseMark(pushup.id, [], "reps")).toEqual({ setsCount: 3, repsOrSec: 12 });
    expect(getLastExerciseMark(plank.id, [], "hold")).toEqual({ setsCount: 3, repsOrSec: 30 });

    const logged = buildQuickSession({
      day: "yesterday",
      items: [
        {
          exerciseId: pushup.id,
          name: pushup.name,
          mode: "reps",
          setsCount: 4,
          repsOrSec: 15,
          detailed: false,
          detailedSets: [],
          isAdHoc: false,
        },
      ],
      exercises,
      now,
    });
    expect(getLastExerciseMark(pushup.id, [logged], "reps")).toEqual({ setsCount: 4, repsOrSec: 15 });
  });

  it("parses legacy WorkoutSession entries without optional pattern or muscle fields", () => {
    const legacy = workoutSessionSchema.parse({
      id: "legacy-1",
      templateName: "Empuje antiguo",
      startedAt: "2026-12-20T18:00:00.000Z",
      finishedAt: "2026-12-20T18:25:00.000Z",
      entries: [
        {
          exerciseId: "ex-pushup",
          sets: [{ repsOrSec: 10, completed: true }],
        },
      ],
      updatedAt: "2026-12-20T18:25:00.000Z",
    });
    expect(legacy.templateId).toBeUndefined();
    expect(legacy.entries[0]!.pattern).toBeUndefined();
  });
});
