import { describe, expect, it } from "vitest";
import {
  buildQuickSession, computeMuscleReadiness, createOptionalStarterLibrary,
  fresherRoutine, pickDailySession, routineReadiness, type MuscleFeelLog,
} from "../src/index.ts";

const now = new Date("2026-11-15T12:00:00Z");
const { templates, exercises } = createOptionalStarterLibrary(now.toISOString());
const legs = templates[2]!;
const push = templates[0]!;
const pull = templates[1]!;
const yesterday = buildQuickSession({
  now, day: "yesterday", exercises,
  items: [{ exerciseId: "ex-squat", name: "Sentadilla libre", setsCount: 5, repsOrSec: 12,
    mode: "reps", detailed: false, detailedSets: [], isAdHoc: false }],
});
const map = computeMuscleReadiness([yesterday], exercises, [], now);
const ordered = [{ ...legs, orderIndex: -1 }, push, pull];

describe("muscle-specific training suggestions", () => {
  it("offers upper body after an unscheduled leg day without advancing the rotation", () => {
    const rec = pickDailySession(ordered, [yesterday], exercises, map, { schedulingMode: "rotation" }, now);
    expect(rec.template?.id).toBe(pull.id);
    expect(rec.isManualOverride).toBe(false);
    expect(routineReadiness(legs, exercises, map)!.score).toBeLessThan(routineReadiness(push, exercises, map)!.score);
    expect(routineReadiness(push, exercises, map)!.score).toBeLessThan(routineReadiness(pull, exercises, map)!.score);
    expect(rec.whisperEs).toBeNull();
  });

  it("preserves a manual choice and shows a different option", () => {
    const rec = pickDailySession(templates, [yesterday], exercises, map,
      { schedulingMode: "rotation", nextTemplateId: legs.id }, now);
    expect(rec.template?.id).toBe(legs.id);
    expect(rec.alternativeTemplate?.id).toBe(pull.id);
  });

  it("avoids secondary muscle pain, incomplete metadata and archived alternatives", () => {
    const muscle = exercises.find(e => e.id === "ex-pushup")!.secondaryMuscles[0]!;
    const log: MuscleFeelLog = { id: "feel", recordedAt: now.toISOString(), updatedAt: now.toISOString(), muscle, status: "pain" };
    const status = computeMuscleReadiness([yesterday], exercises, [log], now);
    expect(routineReadiness(push, exercises, status)?.pain).toContain(muscle);
    expect(fresherRoutine(legs, [push, { ...pull, archived: true }, { ...pull, exercises: [] }], exercises, status)).toBeNull();
  });
});
