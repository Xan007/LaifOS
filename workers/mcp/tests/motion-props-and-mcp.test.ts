import { describe, expect, it } from "vitest";
import { getMotionAnimationGuide, MOTION_PROP_KINDS } from "@laifos/core";
import { TRAINING_TOOLS } from "../src/mcp/tools-training.ts";
import { createFakeRepo } from "./training-timersFixtures.ts";

const animTool = TRAINING_TOOLS.find((t) => t.name === "laifos_training_animation")!;
const mutateTool = TRAINING_TOOLS.find((t) => t.name === "laifos_training_mutate")!;
const getTool = TRAINING_TOOLS.find((t) => t.name === "laifos_training_get")!;

function assertGeminiStrictSchema(node: unknown, path = "root") {
  if (!node || typeof node !== "object") return;
  const obj = node as Record<string, unknown>;
  expect(obj.oneOf, `${path}.oneOf`).toBeUndefined();
  expect(obj.anyOf, `${path}.anyOf`).toBeUndefined();
  if (obj.type === "array") {
    expect(obj.items, `${path}.items`).toBeTruthy();
    assertGeminiStrictSchema(obj.items, `${path}.items`);
  }
  if (obj.properties && typeof obj.properties === "object") {
    for (const [k, v] of Object.entries(obj.properties as Record<string, unknown>)) {
      assertGeminiStrictSchema(v, `${path}.${k}`);
    }
  }
}

describe("laifos_training_animation MCP tool & routine variant animations", () => {
  it("exposes Gemini/OpenAPI strict JSON schema with zero oneOf/anyOf", () => {
    expect(animTool).toBeTruthy();
    assertGeminiStrictSchema(animTool.inputSchema, "laifos_training_animation");
  });

  it("returns compact guide without arguments and detects built-in catalog matches by exerciseName", async () => {
    const repo = createFakeRepo();
    const guideRes = (await animTool.execute(repo, {})) as {
      mode: string;
      guide: ReturnType<typeof getMotionAnimationGuide>;
    };
    expect(guideRes.mode).toBe("guide");
    expect(guideRes.guide.stage.floorY).toBe(136);
    expect(guideRes.guide.builtInCatalogCount).toBe(44);
    expect(guideRes.guide.nativeProps.totalNativeKinds).toContain(String(MOTION_PROP_KINDS.length));
    expect(Object.keys(guideRes.guide.examples)).toContain("homeWeightedStickRow");
    expect(Object.keys(guideRes.guide.examples)).toContain("ringsRow");
    expect(Object.keys(guideRes.guide.examples)).toContain("jumpRope");
    expect(Object.keys(guideRes.guide.examples)).toContain("frontKettlebellPress");
    expect(Object.keys(guideRes.guide.examples)).toContain("russianTwistsKettlebell");

    const builtInHit = (await animTool.execute(repo, { exerciseName: "Dominadas" })) as {
      builtInMatch: { matched: boolean; builtInMotionId?: string };
    };
    expect(builtInHit.builtInMatch).toMatchObject({ matched: true, builtInMotionId: "ex-pullup" });

    const customHit = (await animTool.execute(repo, { exerciseName: "Remo con palo y maleta" })) as {
      builtInMatch: { matched: boolean };
    };
    expect(customHit.builtInMatch.matched).toBe(false);
  });

  it("validates valid specs and catches broken neck, unreachable arm, torso drift, and floor clipping", async () => {
    const repo = createFakeRepo();
    const examples = getMotionAnimationGuide().examples;

    const validRes = (await animTool.execute(repo, { motionSpec: examples.russianTwistsKettlebell })) as {
      mode: string;
      valid: boolean;
      issues: unknown[];
      metrics: { frameCount: number; maxArmReachRatio: number };
      resolvedKeyframes: Array<{ label: string; head: number[]; elbowN: { tag: string }; elbowF: { tag: string } }>;
      normalizedMotionSpec: unknown;
    };
    expect(validRes.mode).toBe("validate");
    expect(validRes.valid).toBe(true);
    expect(validRes.issues).toHaveLength(0);
    expect(validRes.metrics.frameCount).toBe(11);
    expect(validRes.resolvedKeyframes.map((k) => k.label)).toEqual(["start", "mid", "peak", "alt"]);
    expect(validRes.normalizedMotionSpec).toBeTruthy();

    // Broken spec: giraffe bent neck, impossible arm reach, torso shrinking, foot underground.
    const badRes = (await animTool.execute(repo, {
      motionSpec: {
        view: "side",
        tempo: "rep",
        phaseLabel: "Prueba rota",
        props: [{ kind: "floor", y: 136 }, { kind: "step", x: 100, y: 140, w: 30 }],
        start: {
          hip: [120, 95],
          shoulder: [120, 65],
          head: [148, 82], // broken neck angle & length
          handN: [185, 65], // 65px away >> 32.5px max reach
          footN: [120, 146], // underground > 136
        },
        peak: {
          hip: [120, 95],
          shoulder: [120, 82], // torso shrinks from 30 to 13px
          handN: [140, 80],
          footN: [120, 134],
        },
      },
    })) as { valid: boolean; issues: Array<{ code: string; severity: string }> };

    expect(badRes.valid).toBe(false);
    const codes = new Set(badRes.issues.map((i) => i.code));
    expect(codes.has("NECK_LENGTH_OUT_OF_RANGE")).toBe(true);
    expect(codes.has("NECK_ANGLE_EXTREME")).toBe(true);
    expect(codes.has("LIMB_UNREACHABLE")).toBe(true);
    expect(codes.has("TORSO_LENGTH_DRIFT")).toBe(true);
    expect(codes.has("FLOOR_PENETRATION")).toBe(true);
    expect(codes.has("PROP_DISCONNECTED")).toBe(true);
  });

  it("supports Casa vs Universidad routine variants with per-routine motionSpec overrides and builtIn reuse", async () => {
    const repo = createFakeRepo();
    const examples = getMotionAnimationGuide().examples;

    // 1. Exercise covered by builtInMotionCatalog reuses builtin automatically without motionSpec.
    const pullupEx = (await mutateTool.execute(repo, {
      action: "create_exercise",
      name: "Dominadas",
      pattern: "pull_v",
      equipment: "pullup_bar",
    })) as { created: { id: string }; motionStatus: string; builtInMotionId?: string };
    expect(pullupEx.motionStatus).toBe("builtin");
    expect(pullupEx.builtInMotionId).toBe("ex-pullup");

    // 2. Create base routine (Universidad) and Casa variant sharing familyId with weightedStick motionSpec override.
    const uniRoutine = (await mutateTool.execute(repo, {
      action: "create_routine",
      name: "Tirón (Universidad)",
      exercises: [{ exerciseId: pullupEx.created.id, targetSets: 3, targetRepsOrSec: 8, restSeconds: 90 }],
    })) as { created: { id: string } };

    const homeRoutine = (await mutateTool.execute(repo, {
      action: "create_routine",
      name: "Tirón (Casa)",
      familyId: uniRoutine.created.id,
      exercises: [
        {
          exerciseId: pullupEx.created.id,
          targetSets: 4,
          targetRepsOrSec: 12,
          restSeconds: 75,
          note: "Con palo y maleta cargada",
          motionSpec: examples.homeWeightedStickRow,
        },
      ],
    })) as { created: { id: string; familyId?: string; exercises: Array<{ motionSpec?: { props: Array<{ kind: string }> } }> } };

    expect(homeRoutine.created.familyId).toBe(uniRoutine.created.id);
    expect(homeRoutine.created.exercises[0]?.motionSpec?.props.some((p) => p.kind === "weightedStick")).toBe(true);

    const state = (await getTool.execute(repo, {})) as {
      templates: Array<{ id: string; familyId?: string }>;
    };
    expect(state.templates.find((t) => t.id === homeRoutine.created.id)?.familyId).toBe(uniRoutine.created.id);
  });
});
