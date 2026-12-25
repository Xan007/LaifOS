import { describe, expect, it } from "vitest";
import {
  buildFreeSessionTemplate,
  getSupersetGroups,
  isLinkedWithNext,
  linkExerciseWithNext,
  normalizeSupersetGroups,
  resolvePostSetAdvance,
  unlinkExercise,
  workoutTemplateExerciseSchema,
} from "../src/index.ts";

describe("free session and supersets", () => {
  it("accepts optional groupId on workoutTemplateExerciseSchema without breaking legacy items", () => {
    const legacy = workoutTemplateExerciseSchema.parse({
      exerciseId: "ex-1",
      targetSets: 3,
      targetRepsOrSec: 8,
      restSeconds: 90,
    });
    expect(legacy.groupId).toBeUndefined();

    const grouped = workoutTemplateExerciseSchema.parse({
      exerciseId: "ex-1",
      targetSets: 3,
      targetRepsOrSec: 8,
      restSeconds: 90,
      groupId: "grp-a",
    });
    expect(grouped.groupId).toBe("grp-a");
  });

  it("links pairs and circuits, merges adjacent groups, and cleans orphan singletons", () => {
    const base: Array<{ exerciseId: string; groupId?: string }> = [
      { exerciseId: "a" },
      { exerciseId: "b" },
      { exerciseId: "c" },
      { exerciseId: "d" },
    ];

    expect(getSupersetGroups(base).size).toBe(0);

    const paired = linkExerciseWithNext(base, 0, "grp-1");
    const pairMap = getSupersetGroups(paired);
    expect(pairMap.get(0)?.kind).toBe("pair");
    expect(pairMap.get(0)?.labelEs).toBe("En pareja");
    expect(pairMap.get(1)?.isLast).toBe(true);
    expect(isLinkedWithNext(paired, 0)).toBe(true);
    expect(isLinkedWithNext(paired, 1)).toBe(false);

    // Extending to 3 exercises becomes a circuit
    const circuit = linkExerciseWithNext(paired, 1, "grp-2");
    const circuitMap = getSupersetGroups(circuit);
    expect(circuitMap.get(0)?.kind).toBe("circuit");
    expect(circuitMap.get(0)?.labelEs).toBe("Circuito");
    expect(circuitMap.get(2)?.position).toBe(2);

    // Unlinking middle splits cleanly and removes orphan singletons
    const unlinked = unlinkExercise(circuit, 1);
    expect(getSupersetGroups(unlinked).size).toBe(0);
    expect(unlinked.every((item) => item.groupId === undefined)).toBe(true);

    // Removing one from a pair normalizes the remaining singleton
    const afterRemove = normalizeSupersetGroups(paired.filter((_, i) => i !== 0));
    expect(afterRemove[0]?.groupId).toBeUndefined();
  });

  it("runs A1 -> B1 -> Rest -> A2 -> B2 -> Rest for pairs and keeps normal sets untouched", () => {
    const normalItems = [
      { sets: [{ completed: true }, { completed: false }] },
      { sets: [{ completed: false }, { completed: false }] },
    ];
    expect(resolvePostSetAdvance(normalItems, 0, 0)).toEqual({
      action: "rest",
      targetIdx: 0,
    });

    // Pair A + B: complete A1 -> jump directly to B1 (no rest)
    const afterA1 = [
      { groupId: "g1", sets: [{ completed: true }, { completed: false }] },
      { groupId: "g1", sets: [{ completed: false }, { completed: false }] },
    ];
    expect(resolvePostSetAdvance(afterA1, 0, 0)).toEqual({
      action: "jump",
      targetIdx: 1,
    });

    // Pair A + B: complete B1 -> rest and prepare Ronda 2 back on A
    const afterB1 = [
      { groupId: "g1", sets: [{ completed: true }, { completed: false }] },
      { groupId: "g1", sets: [{ completed: true }, { completed: false }] },
    ];
    expect(resolvePostSetAdvance(afterB1, 1, 0)).toEqual({
      action: "rest",
      targetIdx: 0,
      nextRoundNumber: 2,
      nextExerciseIdx: 0,
    });

    // Pair A + B: complete A2 -> jump to B2
    const afterA2 = [
      { groupId: "g1", sets: [{ completed: true }, { completed: true }] },
      { groupId: "g1", sets: [{ completed: true }, { completed: false }] },
    ];
    expect(resolvePostSetAdvance(afterA2, 0, 1)).toEqual({
      action: "jump",
      targetIdx: 1,
    });

    // Pair A + B: complete B2 -> rest without next round hint
    const afterB2 = [
      { groupId: "g1", sets: [{ completed: true }, { completed: true }] },
      { groupId: "g1", sets: [{ completed: true }, { completed: true }] },
    ];
    expect(resolvePostSetAdvance(afterB2, 1, 1)).toEqual({
      action: "rest",
      targetIdx: 1,
    });
  });

  it("supports free sessions with no templateId required on save", () => {
    const free = buildFreeSessionTemplate();
    expect(free.exercises.length).toBe(0);
    expect(free.name).toBe("Entreno libre");
  });
});
