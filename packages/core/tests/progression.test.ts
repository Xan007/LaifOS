import { describe, expect, it } from "vitest";
import {
  computeProgressionSuggestions,
  type CalisthenicsExercise,
  type WorkoutSession,
  type WorkoutTemplate,
} from "../src/index.ts";

const NOW = "2026-12-25T15:00:00.000Z";
const PREV = "2026-12-22T15:00:00.000Z";

const EX_PUSHUP: CalisthenicsExercise = {
  id: "ex-pushup",
  name: "Flexiones",
  pattern: "push_h",
  mode: "reps",
  equipment: "none",
  primaryMuscles: ["chest", "triceps"],
  secondaryMuscles: ["deltoids"],
  mediaLinks: [],
  harderId: "ex-diamond",
  createdAt: PREV,
  updatedAt: PREV,
  deletedAt: null,
};

const EX_DIAMOND: CalisthenicsExercise = {
  id: "ex-diamond",
  name: "Flexiones diamante",
  pattern: "push_h",
  mode: "reps",
  equipment: "none",
  primaryMuscles: ["chest", "triceps"],
  secondaryMuscles: [],
  mediaLinks: [],
  easierId: "ex-pushup",
  createdAt: PREV,
  updatedAt: PREV,
  deletedAt: null,
};

const EX_PLANK: CalisthenicsExercise = {
  id: "ex-plank",
  name: "Plancha frontal",
  pattern: "core",
  mode: "hold",
  equipment: "none",
  primaryMuscles: ["abs"],
  secondaryMuscles: [],
  mediaLinks: [],
  createdAt: PREV,
  updatedAt: PREV,
  deletedAt: null,
};

const EXERCISES = [EX_PUSHUP, EX_DIAMOND, EX_PLANK];

const TEMPLATE: WorkoutTemplate = {
  id: "tpl-push",
  name: "Empuje",
  kind: "strength",
  orderIndex: 0,
  exercises: [
    { exerciseId: "ex-pushup", targetSets: 3, targetRepsOrSec: 8, restSeconds: 90, repRangeMin: 8, repRangeMax: 12 },
    { exerciseId: "ex-plank", targetSets: 2, targetRepsOrSec: 40, restSeconds: 60 },
  ],
  mediaLinks: [],
  archived: false,
  createdAt: PREV,
  updatedAt: PREV,
  deletedAt: null,
};

describe("computeProgressionSuggestions", () => {
  it("suggests increasing reps when all target sets are completed with effort='easy'", () => {
    const session: WorkoutSession = {
      id: "ses-1",
      templateId: TEMPLATE.id,
      templateName: TEMPLATE.name,
      kind: "strength",
      startedAt: NOW,
      finishedAt: NOW,
      entries: [
        {
          exerciseId: "ex-pushup",
          effort: "easy",
          sets: [
            { repsOrSec: 8, completed: true },
            { repsOrSec: 8, completed: true },
            { repsOrSec: 8, completed: true },
          ],
        },
      ],
      updatedAt: NOW,
      deletedAt: null,
    };

    const suggestions = computeProgressionSuggestions({
      session,
      template: TEMPLATE,
      exercises: EXERCISES,
      priorSessions: [],
    });

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]!.kind).toBe("increase_target");
    expect(suggestions[0]!.suggestedTargetRepsOrSec).toBe(10);
  });

  it("suggests increasing reps when exceeding target with effort='target' (1–2 RIR)", () => {
    const session: WorkoutSession = {
      id: "ses-2",
      templateId: TEMPLATE.id,
      templateName: TEMPLATE.name,
      kind: "strength",
      startedAt: NOW,
      finishedAt: NOW,
      entries: [
        {
          exerciseId: "ex-pushup",
          effort: "target",
          sets: [
            { repsOrSec: 10, completed: true },
            { repsOrSec: 9, completed: true },
            { repsOrSec: 9, completed: true },
          ],
        },
      ],
      updatedAt: NOW,
      deletedAt: null,
    };

    const suggestions = computeProgressionSuggestions({
      session,
      template: TEMPLATE,
      exercises: EXERCISES,
      priorSessions: [],
    });

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]!.kind).toBe("increase_target");
    expect(suggestions[0]!.suggestedTargetRepsOrSec).toBe(9);
  });

  it("suggests upgrading to harderId after 2 consecutive sessions clearing repRangeMax", () => {
    const prevSession: WorkoutSession = {
      id: "ses-prev",
      templateId: TEMPLATE.id,
      templateName: TEMPLATE.name,
      kind: "strength",
      startedAt: PREV,
      finishedAt: PREV,
      entries: [
        {
          exerciseId: "ex-pushup",
          effort: "target",
          sets: [
            { repsOrSec: 12, completed: true },
            { repsOrSec: 12, completed: true },
            { repsOrSec: 12, completed: true },
          ],
        },
      ],
      updatedAt: PREV,
      deletedAt: null,
    };

    const currentSession: WorkoutSession = {
      id: "ses-cur",
      templateId: TEMPLATE.id,
      templateName: TEMPLATE.name,
      kind: "strength",
      startedAt: NOW,
      finishedAt: NOW,
      entries: [
        {
          exerciseId: "ex-pushup",
          effort: "target",
          sets: [
            { repsOrSec: 12, completed: true },
            { repsOrSec: 12, completed: true },
            { repsOrSec: 12, completed: true },
          ],
        },
      ],
      updatedAt: NOW,
      deletedAt: null,
    };

    const suggestions = computeProgressionSuggestions({
      session: currentSession,
      template: TEMPLATE,
      exercises: EXERCISES,
      priorSessions: [prevSession],
    });

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]!.kind).toBe("upgrade_variant");
    expect(suggestions[0]!.suggestedExerciseId).toBe("ex-diamond");
  });

  it("reserves eccentric tempo for repeated movements, never static holds", () => {
    const prevSession: WorkoutSession = {
      id: "ses-prev-plank",
      templateId: TEMPLATE.id,
      templateName: TEMPLATE.name,
      kind: "strength",
      startedAt: PREV,
      finishedAt: PREV,
      entries: [
        {
          exerciseId: "ex-plank",
          effort: "easy",
          sets: [
            { repsOrSec: 45, completed: true },
            { repsOrSec: 45, completed: true },
          ],
        },
      ],
      updatedAt: PREV,
      deletedAt: null,
    };

    const currentSession: WorkoutSession = {
      id: "ses-cur-plank",
      templateId: TEMPLATE.id,
      templateName: TEMPLATE.name,
      kind: "strength",
      startedAt: NOW,
      finishedAt: NOW,
      entries: [
        {
          exerciseId: "ex-plank",
          effort: "target",
          sets: [
            { repsOrSec: 45, completed: true },
            { repsOrSec: 45, completed: true },
          ],
        },
      ],
      updatedAt: NOW,
      deletedAt: null,
    };

    const suggestions = computeProgressionSuggestions({
      session: currentSession,
      template: TEMPLATE,
      exercises: EXERCISES,
      priorSessions: [prevSession],
    });

    expect(suggestions).toHaveLength(0);
    const dynamic = computeProgressionSuggestions({
      session: currentSession,
      template: TEMPLATE,
      exercises: [{ ...EX_PLANK, mode: "reps" }],
      priorSessions: [prevSession],
    });
    expect(dynamic[0]).toMatchObject({ kind: "add_tempo", suggestedTempo: "3-1-1" });
  });

  it("protects joints/recovery: never suggests progression when effort='failure'", () => {
    const session: WorkoutSession = {
      id: "ses-fail",
      templateId: TEMPLATE.id,
      templateName: TEMPLATE.name,
      kind: "strength",
      startedAt: NOW,
      finishedAt: NOW,
      entries: [
        {
          exerciseId: "ex-pushup",
          effort: "failure",
          sets: [
            { repsOrSec: 7, completed: true },
            { repsOrSec: 6, completed: true },
            { repsOrSec: 5, completed: true },
          ],
        },
      ],
      updatedAt: NOW,
      deletedAt: null,
    };

    const suggestions = computeProgressionSuggestions({
      session,
      template: TEMPLATE,
      exercises: EXERCISES,
      priorSessions: [],
    });

    expect(suggestions).toHaveLength(0);
  });
});
