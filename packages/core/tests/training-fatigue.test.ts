import { describe, expect, it } from "vitest";
import {
  computeMuscleReadiness,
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
  createdAt: hoursAgoIso(200),
  updatedAt: hoursAgoIso(200),
};

function makeSession(hoursAgo: number, sets = 4, effort: "easy" | "good" | "hard" = "good"): WorkoutSession {
  const at = hoursAgoIso(hoursAgo);
  return {
    id: `ses-${hoursAgo}`,
    templateName: "Empuje",
    startedAt: at,
    finishedAt: at,
    entries: [
      {
        exerciseId: pushup.id,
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

  it("lets subjective MuscleFeelLog strictly override calculated fatigue", () => {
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

    const map = computeMuscleReadiness([makeSession(1, 5, "hard")], [pushup], [feelFresh, feelPain], NOW);
    expect(map.chest.state).toBe("fresh");
    expect(map.chest.source).toBe("feel");
    expect(map.quadriceps.state).toBe("pain");
    expect(map.quadriceps.source).toBe("feel");
    expect(map.quadriceps.detailEs).toContain("Molestia rodilla");
  });
});
