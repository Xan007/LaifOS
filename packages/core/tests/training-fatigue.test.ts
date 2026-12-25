import { describe, expect, it } from "vitest";
import {
  computeMuscleReadiness,
  type BodyFeelAfter,
  type CalisthenicsExercise,
  type MuscleFeelLog,
  type WorkoutSession,
} from "../src/index.ts";

const NOW = new Date("2026-12-24T20:00:00.000Z");
const hoursAgoIso = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

const pushup: CalisthenicsExercise = {
  id: "ex-pushup",
  name: "Flexiones",
  pattern: "push_h",
  mode: "reps",
  equipment: "none",
  primaryMuscles: ["chest", "triceps"],
  secondaryMuscles: ["deltoids", "abs"],
  mediaLinks: [],
  createdAt: hoursAgoIso(400),
  updatedAt: hoursAgoIso(400),
};

const squat: CalisthenicsExercise = {
  id: "ex-squat",
  name: "Sentadilla",
  pattern: "legs",
  mode: "reps",
  equipment: "none",
  primaryMuscles: ["quadriceps", "gluteal"],
  secondaryMuscles: ["abs"],
  mediaLinks: [],
  createdAt: hoursAgoIso(400),
  updatedAt: hoursAgoIso(400),
};

const plank: CalisthenicsExercise = {
  id: "ex-plank",
  name: "Plancha",
  pattern: "core",
  mode: "hold",
  equipment: "none",
  primaryMuscles: ["abs"],
  secondaryMuscles: [],
  mediaLinks: [],
  createdAt: hoursAgoIso(400),
  updatedAt: hoursAgoIso(400),
};

function makeSession(
  hoursAgo: number,
  sets = 4,
  effort: "easy" | "good" | "hard" = "good",
  options?: { exercise?: CalisthenicsExercise; bodyFeelAfter?: BodyFeelAfter; id?: string },
): WorkoutSession {
  const at = hoursAgoIso(hoursAgo);
  const ex = options?.exercise ?? pushup;
  return {
    id: options?.id ?? `ses-${ex.id}-${hoursAgo}`,
    templateName: "Empuje",
    startedAt: at,
    finishedAt: at,
    bodyFeelAfter: options?.bodyFeelAfter,
    entries: [
      {
        exerciseId: ex.id,
        sets: Array.from({ length: sets }, () => ({ repsOrSec: 10, completed: true, effort })),
      },
    ],
    updatedAt: at,
  };
}

describe("computeMuscleReadiness", () => {
  it("applies higher load to primary muscles than secondary muscles", () => {
    const map = computeMuscleReadiness([makeSession(2, 4, "good")], [pushup], [], NOW);
    expect(map.chest.score).toBeGreaterThan(map.deltoids.score);
    expect(map.chest.state).toBe("fatigued");
    expect(map.deltoids.state).toBe("recovering");
    expect(map.quadriceps.state).toBe("fresh");
  });

  it("recovers smaller postural muscles faster than upper body, and upper body faster than lower body", () => {
    const absScore = computeMuscleReadiness([makeSession(32, 4, "good", { exercise: plank })], [plank], [], NOW).abs.score;
    const chestScore = computeMuscleReadiness([makeSession(32, 4, "good", { exercise: pushup })], [pushup], [], NOW).chest.score;
    const quadScore = computeMuscleReadiness([makeSession(32, 4, "good", { exercise: squat })], [squat], [], NOW).quadriceps.score;
    expect(quadScore).toBeGreaterThan(chestScore);
    expect(chestScore).toBeGreaterThan(absScore);
  });

  it("incorporates post-session bodyFeelAfter (energized vs drained) into recovery duration", () => {
    const energized24h = computeMuscleReadiness(
      [makeSession(24, 4, "good", { bodyFeelAfter: "energized" })],
      [pushup],
      [],
      NOW,
    ).chest;
    const drained24h = computeMuscleReadiness(
      [makeSession(24, 4, "good", { bodyFeelAfter: "drained" })],
      [pushup],
      [],
      NOW,
    ).chest;

    expect(drained24h.score).toBeGreaterThan(energized24h.score);
    expect(drained24h.state).toBe("fatigued");
    expect(energized24h.state).not.toBe("fatigued");
  });

  it("reflects Repeated Bout Effect (accustomed muscles recover faster than unaccustomed)", () => {
    const unaccustomed = computeMuscleReadiness(
      [makeSession(18, 4, "good")],
      [pushup],
      [],
      NOW,
    ).chest.score;

    const accustomed = computeMuscleReadiness(
      [
        makeSession(18, 4, "good", { id: "s1" }),
        makeSession(140, 4, "good", { id: "s2" }),
        makeSession(240, 4, "good", { id: "s3" }),
      ],
      [pushup],
      [],
      NOW,
    ).chest.score;

    expect(accustomed).toBeLessThan(unaccustomed);
  });

  it("decays fatigue smoothly over 24h / 48h / 72h / 7d", () => {
    const at2h = computeMuscleReadiness([makeSession(2, 4, "good")], [pushup], [], NOW).chest.score;
    const at24h = computeMuscleReadiness([makeSession(24, 4, "good")], [pushup], [], NOW).chest.score;
    const at48h = computeMuscleReadiness([makeSession(48, 4, "good")], [pushup], [], NOW).chest.score;
    const at72h = computeMuscleReadiness([makeSession(72, 4, "good")], [pushup], [], NOW).chest.score;
    const at7d = computeMuscleReadiness([makeSession(168, 4, "good")], [pushup], [], NOW).chest.score;

    expect(at2h).toBeGreaterThan(at24h);
    expect(at24h).toBeGreaterThan(at48h);
    expect(at48h).toBeGreaterThan(at72h);
    expect(at7d).toBe(0);
  });

  it("prioritizes newer subjective MuscleFeelLog, decays it smoothly, and lets newer workouts supersede stale check-ins", () => {
    const feelFresh: MuscleFeelLog = {
      id: "feel-1",
      muscle: "chest",
      status: "fresh",
      recordedAt: hoursAgoIso(0.5),
      updatedAt: hoursAgoIso(0.5),
    };
    const feelPain: MuscleFeelLog = {
      id: "feel-2",
      muscle: "quadriceps",
      status: "pain",
      note: "Molestia rodilla",
      recordedAt: hoursAgoIso(1),
      updatedAt: hoursAgoIso(1),
    };

    const map = computeMuscleReadiness([makeSession(2, 5, "hard")], [pushup], [feelFresh, feelPain], NOW);
    expect(map.chest.state).toBe("fresh");
    expect(map.chest.source).toBe("feel");
    expect(map.quadriceps.state).toBe("pain");
    expect(map.quadriceps.source).toBe("feel");
    expect(map.quadriceps.detailEs).toContain("Molestia rodilla");

    // Subjective 'tired' decays smoothly from fatigued -> recovering after 24h on chest (28h half-life)
    const tired24h: MuscleFeelLog = {
      id: "feel-3",
      muscle: "chest",
      status: "tired",
      recordedAt: hoursAgoIso(24),
      updatedAt: hoursAgoIso(24),
    };
    const decayedFeel = computeMuscleReadiness([], [pushup], [tired24h], NOW).chest;
    expect(decayedFeel.state).toBe("recovering");
    expect(decayedFeel.source).toBe("feel");

    // A workout logged AFTER an older 'fresh' check-in supersedes that stale check-in
    const oldFresh: MuscleFeelLog = {
      id: "feel-4",
      muscle: "chest",
      status: "fresh",
      recordedAt: hoursAgoIso(6),
      updatedAt: hoursAgoIso(6),
    };
    const postWorkout = computeMuscleReadiness([makeSession(1, 4, "good")], [pushup], [oldFresh], NOW).chest;
    expect(postWorkout.source).toBe("workout");
    expect(postWorkout.state).toBe("fatigued");
  });

  it("computes analytical remaining recovery hours for fatigued/recovering muscles and omits countdown for fresh/pain", () => {
    const fatigued = computeMuscleReadiness([makeSession(2, 4, "good")], [pushup], [], NOW).chest;
    expect(fatigued.state).toBe("fatigued");
    expect(fatigued.hoursToRecovering).toBeGreaterThan(0);
    expect(fatigued.hoursToFresh).toBeGreaterThan(fatigued.hoursToRecovering!);
    expect(fatigued.nextTransitionEs).toContain("Recuperando en");
    expect(fatigued.nextTransitionEs).toContain("listo en");

    const recovering = computeMuscleReadiness([makeSession(24, 4, "good")], [pushup], [], NOW).chest;
    expect(recovering.state).toBe("recovering");
    expect(recovering.hoursToRecovering).toBeUndefined();
    expect(recovering.hoursToFresh).toBeGreaterThan(0);
    expect(recovering.nextTransitionEs).toContain("Listo en");

    const fresh = computeMuscleReadiness([], [pushup], [], NOW).chest;
    expect(fresh.hoursToFresh).toBeUndefined();
    expect(fresh.nextTransitionEs).toBeUndefined();

    const pain = computeMuscleReadiness(
      [],
      [pushup],
      [{ id: "p1", muscle: "chest", status: "pain", recordedAt: hoursAgoIso(1), updatedAt: hoursAgoIso(1) }],
      NOW,
    ).chest;
    expect(pain.hoursToFresh).toBeUndefined();
    expect(pain.nextTransitionEs).toBeUndefined();
  });

  it("ignores kind='mobility' sessions so active recovery adds zero muscle fatigue", () => {
    const mobilitySession: WorkoutSession = {
      ...makeSession(1, 5, "hard", { id: "ses-mob-1" }),
      kind: "mobility",
      templateName: "Movilidad completa suave",
    };
    const map = computeMuscleReadiness([mobilitySession], [pushup], [], NOW);
    expect(map.chest.state).toBe("fresh");
    expect(map.chest.score).toBe(0);
    expect(map.chest.lastWorkedAt).toBeUndefined();
    expect(map.triceps.state).toBe("fresh");
  });
});
