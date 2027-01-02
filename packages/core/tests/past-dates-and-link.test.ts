import { describe, expect, it } from "vitest";
import {
  buildQuickSession,
  computeMuscleReadiness,
  computeWeeklyPatternBalance,
  findLinkedHabitsForSession,
  resolveWorkoutLeafKind,
  sessionCivilDate,
  updateSessionDate,
  type CalisthenicsExercise,
  type Habit,
  type WorkoutTemplate,
} from "../src/index.ts";

const PULLUP: CalisthenicsExercise = {
  id: "ex-pullup",
  name: "Dominadas",
  pattern: "pull_v",
  mode: "reps",
  equipment: "pullup_bar",
  primaryMuscles: ["upper-back", "biceps"],
  secondaryMuscles: ["forearm"],
  mediaLinks: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const ROPE: CalisthenicsExercise = {
  id: "ex-rope",
  name: "Saltar cuerda",
  pattern: "other",
  mode: "hold",
  equipment: "jump_rope",
  primaryMuscles: ["calves"],
  secondaryMuscles: ["quadriceps"],
  mediaLinks: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("arbitrary past dates in training and fatigue/7d recalculation", () => {
  it("builds a quick session on an arbitrary past date and recalculates fatigue + 7-day sets accurately", () => {
    const now = new Date(2026, 11, 20, 18, 0, 0); // Dec 20, 2026 local
    const session = buildQuickSession({
      title: "Tirón en parque",
      date: "2026-12-17", // 3 days ago
      items: [
        {
          exerciseId: PULLUP.id,
          name: PULLUP.name,
          mode: "reps",
          setsCount: 4,
          repsOrSec: 8,
          detailed: false,
          detailedSets: [],
          isAdHoc: false,
        },
      ],
      exercises: [PULLUP],
      now,
    });

    expect(sessionCivilDate(session)).toBe("2026-12-17");

    // 3 days ago is inside 7-day balance window
    const balanceRecent = computeWeeklyPatternBalance([session], [PULLUP], now);
    expect(balanceRecent.pull).toBe(4);

    // Move session to 10 days ago -> drops out of 7-day window and fatigue decays to fresh
    const moved = updateSessionDate(session, "2026-12-10", now);
    expect(sessionCivilDate(moved)).toBe("2026-12-10");
    const balanceOld = computeWeeklyPatternBalance([moved], [PULLUP], now);
    expect(balanceOld.pull).toBe(0);

    const readinessOld = computeMuscleReadiness([moved], [PULLUP], [], now);
    expect(readinessOld["upper-back"].state).toBe("fresh");
    expect(readinessOld["upper-back"].score).toBe(0);
  });

  it("ignores future-dated sessions in fatigue calculation and clamps future quick-session dates to now", () => {
    const now = new Date(2026, 11, 20, 18, 0, 0);
    const futureAttempt = buildQuickSession({
      title: "Futuro",
      date: "2026-12-25",
      items: [
        {
          exerciseId: PULLUP.id,
          name: PULLUP.name,
          mode: "reps",
          setsCount: 3,
          repsOrSec: 8,
          detailed: false,
          detailedSets: [],
          isAdHoc: false,
        },
      ],
      exercises: [PULLUP],
      now,
    });
    expect(Date.parse(futureAttempt.finishedAt)).toBeLessThanOrEqual(now.getTime());

    const rawFuture = { ...futureAttempt, finishedAt: "2026-12-28T12:00:00.000Z" };
    const readiness = computeMuscleReadiness([rawFuture], [PULLUP], [], now);
    expect(readiness["upper-back"].score).toBe(0);
  });
});

describe("Training <-> Trees automatic link matching and leaf kind", () => {
  const templates: WorkoutTemplate[] = [
    {
      id: "tpl-pull",
      name: "Tirón",
      kind: "strength",
      orderIndex: 0,
      exercises: [],
      mediaLinks: [],
      archived: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "tpl-pull-uni",
      familyId: "tpl-pull",
      name: "Tirón (Universidad)",
      kind: "strength",
      orderIndex: 1,
      exercises: [],
      mediaLinks: [],
      archived: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ];

  const habits: Habit[] = [
    {
      id: "h-any",
      name: "Entrenar",
      type: "positive",
      schedule: "free",
      weeklyTarget: 3,
      linkedTraining: { mode: "any" },
      pinnedToToday: true,
      paused: false,
      order: 0,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "h-pull",
      name: "Dominadas",
      type: "positive",
      schedule: "free",
      weeklyTarget: 2,
      linkedTraining: { mode: "routine", templateId: "tpl-pull", familyId: "tpl-pull" },
      pinnedToToday: false,
      paused: false,
      order: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "h-cardio",
      name: "Cuerda",
      type: "positive",
      schedule: "free",
      weeklyTarget: 3,
      linkedTraining: { mode: "cardio" },
      pinnedToToday: false,
      paused: false,
      order: 2,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ];

  it("matches routine family variants, any workouts, and cardio/jump-rope sessions", () => {
    const variantSession = {
      templateId: "tpl-pull-uni",
      templateName: "Tirón (Universidad)",
      kind: "strength" as const,
      entries: [{ exerciseId: PULLUP.id, sets: [{ repsOrSec: 6, completed: true }] }],
    };
    const matched = findLinkedHabitsForSession(habits, variantSession, templates, [PULLUP, ROPE]);
    expect(matched.map((h) => h.id)).toEqual(["h-any", "h-pull"]);
    expect(resolveWorkoutLeafKind(variantSession)).toBe("full");
    expect(resolveWorkoutLeafKind(variantSession, { gentle: true })).toBe("minimal");

    const ropeSession = {
      templateId: undefined,
      templateName: "Cuerda 15 min",
      kind: "strength" as const,
      entries: [{ exerciseId: ROPE.id, sets: [{ repsOrSec: 60, completed: true }] }],
    };
    const ropeMatched = findLinkedHabitsForSession(habits, ropeSession, templates, [PULLUP, ROPE]);
    expect(ropeMatched.map((h) => h.id)).toEqual(["h-any", "h-cardio"]);
  });
});
