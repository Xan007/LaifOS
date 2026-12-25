import { describe, expect, it } from "vitest";
import {
  computeMuscleReadiness,
  createOptionalStarterLibrary,
  pickNextSession,
  type MuscleFeelLog,
  type WorkoutSession,
} from "../src/index.ts";

const NOW = new Date("2026-12-24T20:00:00.000Z");
const daysAgoIso = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe("pickNextSession", () => {
  const { exercises, templates } = createOptionalStarterLibrary(daysAgoIso(30));

  it("rotates circularly A -> B -> C -> A regardless of days elapsed", () => {
    const lastPush: WorkoutSession = {
      id: "s1",
      templateId: templates[0]!.id,
      templateName: templates[0]!.name,
      startedAt: daysAgoIso(5),
      finishedAt: daysAgoIso(5),
      entries: [],
      updatedAt: daysAgoIso(5),
    };
    const map = computeMuscleReadiness([lastPush], exercises, [], NOW);
    const nextAfterA = pickNextSession(templates, [lastPush], exercises, map, { schedulingMode: "rotation" }, NOW);
    expect(nextAfterA.template?.id).toBe(templates[1]!.id);
    expect(nextAfterA.daysSinceLastWorkout).toBe(5);

    const lastLegs: WorkoutSession = {
      ...lastPush,
      id: "s2",
      templateId: templates[2]!.id,
      templateName: templates[2]!.name,
      finishedAt: daysAgoIso(4),
    };
    const nextAfterC = pickNextSession(templates, [lastLegs, lastPush], exercises, map, { schedulingMode: "rotation" }, NOW);
    expect(nextAfterC.template?.id).toBe(templates[0]!.id);
  });

  it("supports manual nextTemplateId override and free mode", () => {
    const map = computeMuscleReadiness([], exercises, [], NOW);
    const overridden = pickNextSession(
      templates,
      [],
      exercises,
      map,
      { schedulingMode: "rotation", nextTemplateId: templates[2]!.id },
      NOW,
    );
    expect(overridden.template?.id).toBe(templates[2]!.id);
    expect(overridden.isManualOverride).toBe(true);

    const painChest: MuscleFeelLog = {
      id: "f-pain",
      muscle: "chest",
      status: "pain",
      recordedAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    };
    const tiredMap = computeMuscleReadiness([], exercises, [painChest], NOW);
    const freePick = pickNextSession(templates, [], exercises, tiredMap, { schedulingMode: "free" }, NOW);
    expect(freePick.mode).toBe("free");
    expect(freePick.template?.id).not.toBe(templates[0]!.id);
  });

  it("emits a calm whisper and alternative when next routine hits a pain muscle", () => {
    const painBack: MuscleFeelLog = {
      id: "f-back",
      muscle: "upper-back",
      status: "pain",
      recordedAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
    };
    const lastPush: WorkoutSession = {
      id: "s-push",
      templateId: templates[0]!.id,
      templateName: templates[0]!.name,
      startedAt: daysAgoIso(2),
      finishedAt: daysAgoIso(2),
      entries: [],
      updatedAt: daysAgoIso(2),
    };
    const map = computeMuscleReadiness([lastPush], exercises, [painBack], NOW);
    const rec = pickNextSession(templates, [lastPush], exercises, map, { schedulingMode: "rotation" }, NOW);
    expect(rec.template?.id).toBe(templates[1]!.id);
    expect(rec.whisperEs).toContain("molestia");
    expect(rec.alternativeTemplate).not.toBeNull();
  });
});
