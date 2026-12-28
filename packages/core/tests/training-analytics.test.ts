import { describe, expect, it } from "vitest";
import {
  computeExerciseHistory,
  computeTrainingProgress,
  computeWeeklyPatternBalance,
  createOptionalStarterLibrary,
  isPersonalRecord,
  workoutSessionSchema,
  workoutTemplateSchema,
  type WorkoutSession,
} from "../src/index.ts";

const NOW = new Date("2026-12-24T20:00:00.000Z");
const daysAgoIso = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe("training analytics", () => {
  const { exercises } = createOptionalStarterLibrary(daysAgoIso(30));

  const sessions: WorkoutSession[] = [
    {
      id: "ses-1",
      templateName: "Empuje y Core",
      kind: "strength",
      startedAt: daysAgoIso(12),
      finishedAt: daysAgoIso(12),
      entries: [
        {
          exerciseId: "ex-pushup",
          loadNote: "Peso corporal",
          exerciseNote: "Mantener codos a 45",
          sets: [
            { repsOrSec: 7, completed: true },
            { repsOrSec: 6, completed: true },
          ],
        },
      ],
      updatedAt: daysAgoIso(12),
    },
    {
      id: "ses-2",
      templateName: "Empuje y Core",
      kind: "strength",
      warmedUp: true,
      startedAt: daysAgoIso(3),
      finishedAt: daysAgoIso(3),
      entries: [
        {
          exerciseId: "ex-pushup",
          loadNote: "+5 kg",
          exerciseNote: "Bajar más lento en excéntrica",
          sets: [
            { repsOrSec: 10, completed: true },
            { repsOrSec: 9, completed: true },
            { repsOrSec: 8, completed: false },
          ],
        },
        {
          exerciseId: "ex-plank",
          sets: [{ repsOrSec: 40, completed: true }],
        },
      ],
      updatedAt: daysAgoIso(3),
    },
    {
      id: "ses-3",
      templateName: "Tirón",
      kind: "strength",
      startedAt: daysAgoIso(2),
      finishedAt: daysAgoIso(2),
      entries: [
        {
          exerciseId: "ex-pullup",
          sets: [
            { repsOrSec: 6, completed: true },
            { repsOrSec: 5, completed: true },
          ],
        },
      ],
      updatedAt: daysAgoIso(2),
    },
    {
      id: "ses-4",
      templateName: "Piernas",
      kind: "strength",
      startedAt: daysAgoIso(1),
      finishedAt: daysAgoIso(1),
      entries: [
        {
          exerciseId: "ex-squat",
          sets: [
            { repsOrSec: 14, completed: true },
            { repsOrSec: 12, completed: true },
            { repsOrSec: 12, completed: true },
          ],
        },
      ],
      updatedAt: daysAgoIso(1),
    },
    {
      id: "ses-mob",
      templateName: "Movilidad completa suave",
      kind: "mobility",
      startedAt: daysAgoIso(1),
      finishedAt: daysAgoIso(1),
      entries: [],
      updatedAt: daysAgoIso(1),
    },
  ];

  it("merges repeated exercises and attributes the load to the best completed set", () => {
    const session = sessions[0]!;
    const history = computeExerciseHistory("ex-pushup", [{
      ...session,
      entries: [...session.entries, { exerciseId: "ex-pushup", sets: [
        { repsOrSec: 11, completed: true, loadNote: "Banda" },
        { repsOrSec: 30, completed: false },
      ] }],
    }]);
    expect(history.points).toHaveLength(1);
    expect(history.lastSession).toMatchObject({ bestSet: 11, totalVolume: 24, loadNote: "Banda" });
  });

  it("separates adjacent local weeks and counts practice once per day", () => {
    const start = new Date(NOW);
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    const current = { ...sessions[0]!, finishedAt: start.toISOString() };
    const result = computeTrainingProgress([
      current,
      { ...current, id: "other", finishedAt: new Date(+start - 1).toISOString() },
      { ...current, id: "deleted", deletedAt: NOW.toISOString() },
      { ...current, id: "later", finishedAt: new Date(+NOW + 1).toISOString() },
      { ...current, id: "empty", finishedAt: NOW.toISOString(), entries: [
        { exerciseId: "ex-pushup", sets: [{ completed: true, repsOrSec: 0 }] },
      ] },
      { ...current, id: "mob", kind: "mobility", entries: [] },
    ], exercises, NOW);
    expect(result.balance.push).toBe(2);
    expect(result.previous.push).toBe(2);
    expect(result.days.filter(day => day.active)).toHaveLength(2);
  });

  it("computes chronological exercise history, best set, last note and loadNote", () => {
    const history = computeExerciseHistory("ex-pushup", sessions);
    expect(history.points).toHaveLength(2);
    expect(history.points[0]!.bestSet).toBe(7);
    expect(history.points[1]!.bestSet).toBe(10);
    expect(history.points[1]!.totalVolume).toBe(19);
    expect(history.bestSet).toBe(10);
    expect(history.lastLoadNote).toBe("+5 kg");
    expect(history.lastNote).toBe("Bajar más lento en excéntrica");
  });

  it("detects personal records only when beating an existing prior record", () => {
    expect(isPersonalRecord("ex-pushup", 11, sessions)).toBe(true);
    expect(isPersonalRecord("ex-pushup", 10, sessions)).toBe(false);
    expect(isPersonalRecord("ex-pushup", 8, sessions)).toBe(false);
    // First ever session for an exercise should NOT trigger a PR
    expect(isPersonalRecord("ex-diamond-pushup", 15, sessions)).toBe(false);
    expect(isPersonalRecord("ex-pushup", 0, sessions)).toBe(false);
  });

  it("computes 7-day weekly balance strictly excluding older sessions", () => {
    const balance = computeWeeklyPatternBalance(sessions, exercises, NOW);
    // ses-1 (12 days ago) is excluded; ses-2 has 2 completed pushup sets + 1 plank set
    expect(balance.push).toBe(2);
    expect(balance.core).toBe(1);
    expect(balance.pull).toBe(2);
    expect(balance.legs).toBe(3);
    expect(balance.mobilitySessions).toBe(1);
    expect(balance.totalStrengthSets).toBe(8);
    expect(balance.hasActivity).toBe(true);

    const empty = computeWeeklyPatternBalance([], exercises, NOW);
    expect(empty.hasActivity).toBe(false);
  });

  it("preserves backward compatibility for legacy templates and sessions without kind/loadNote/warmedUp", () => {
    const legacyTpl = workoutTemplateSchema.parse({
      id: "tpl-legacy",
      name: "Empuje viejo",
      orderIndex: 0,
      exercises: [],
      createdAt: daysAgoIso(10),
      updatedAt: daysAgoIso(10),
    });
    expect(legacyTpl.kind).toBeUndefined();

    const legacySes = workoutSessionSchema.parse({
      id: "ses-legacy",
      templateName: "Empuje viejo",
      startedAt: daysAgoIso(2),
      finishedAt: daysAgoIso(2),
      entries: [{ exerciseId: "ex-pushup", sets: [{ repsOrSec: 8, completed: true }] }],
      updatedAt: daysAgoIso(2),
    });
    expect(legacySes.kind).toBeUndefined();
    expect(legacySes.warmedUp).toBeUndefined();
    expect(legacySes.entries[0]!.loadNote).toBeUndefined();
  });
});
