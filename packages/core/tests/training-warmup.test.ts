import { describe, expect, it } from "vitest";
import {
  buildMobilityPresetFromTemplate,
  buildTimerTimeline,
  buildWarmupSequence,
  computeTotalTimerSeconds,
  createMobilityPresetData,
  createOptionalStarterLibrary,
  MOBILITY_PRESETS,
} from "../src/index.ts";

const NOW = "2026-12-24T20:00:00.000Z";

describe("buildWarmupSequence", () => {
  const { exercises, templates } = createOptionalStarterLibrary(NOW);

  it("generates an upper-body warmup between 3 and 4 minutes for push/pull routines", () => {
    const pushTpl = templates.find((t) => t.id === "tpl-starter-push-core")!;
    const seq = buildWarmupSequence(pushTpl, exercises);
    expect(seq.focus).toBe("upper");
    expect(seq.steps.length).toBeGreaterThanOrEqual(4);
    expect(seq.totalSeconds).toBeGreaterThanOrEqual(180);
    expect(seq.totalSeconds).toBeLessThanOrEqual(240);
    expect(computeTotalTimerSeconds(seq.timerConfig)).toBe(seq.totalSeconds);
    const timeline = buildTimerTimeline(seq.timerConfig);
    const workPhases = timeline.filter((p) => p.kind === "work");
    expect(workPhases).toHaveLength(seq.steps.length);
    expect(workPhases[0]!.cue).toBe(seq.steps[0]!.cue);
    expect(workPhases[0]!.durationSec).toBe(seq.steps[0]!.durationSeconds);
  });

  it("generates a lower-body warmup between 3 and 4 minutes for leg routines", () => {
    const legsTpl = templates.find((t) => t.id === "tpl-starter-legs")!;
    const seq = buildWarmupSequence(legsTpl, exercises);
    expect(seq.focus).toBe("lower");
    expect(seq.totalSeconds).toBeGreaterThanOrEqual(180);
    expect(seq.totalSeconds).toBeLessThanOrEqual(240);
    expect(seq.steps.some((s) => s.name.toLowerCase().includes("tobillo"))).toBe(true);
  });

  it("generates a balanced full-body warmup when routine mixes upper and lower muscles", () => {
    const mixedTpl = {
      ...templates[0]!,
      id: "tpl-full",
      exercises: [templates[0]!.exercises[0]!, templates[2]!.exercises[0]!],
    };
    const seq = buildWarmupSequence(mixedTpl, exercises);
    expect(seq.focus).toBe("full");
    expect(seq.totalSeconds).toBeGreaterThanOrEqual(180);
    expect(seq.totalSeconds).toBeLessThanOrEqual(240);
  });

  it("generates pull-specific warmup steps without empuje copy for Tirón routines", () => {
    const pullTpl = templates.find((t) => t.id === "tpl-starter-pull")!;
    const seq = buildWarmupSequence(pullTpl, exercises);
    expect(seq.focus).toBe("upper");
    expect(seq.totalSeconds).toBeGreaterThanOrEqual(180);
    expect(seq.totalSeconds).toBeLessThanOrEqual(240);
    const allText = seq.steps.map((s) => `${s.name} ${s.cue ?? ""}`).join(" ").toLowerCase();
    expect(allText).toContain("espalda");
    expect(allText).toContain("escápul");
    expect(allText).not.toContain("empuje");
  });

  it("generates core-specific warmup steps for core-only routines", () => {
    const coreTpl = {
      ...templates[0]!,
      id: "tpl-core-only",
      name: "Core",
      exercises: [{ exerciseId: "ex-plank", targetSets: 3, targetRepsOrSec: 30, restSeconds: 60 }],
    };
    const seq = buildWarmupSequence(coreTpl, exercises);
    expect(seq.focus).toBe("upper");
    expect(seq.totalSeconds).toBeGreaterThanOrEqual(180);
    expect(seq.totalSeconds).toBeLessThanOrEqual(240);
    const allText = seq.steps.map((s) => `${s.name} ${s.cue ?? ""}`).join(" ").toLowerCase();
    expect(allText).toContain("core");
    expect(allText).not.toContain("empuje");
  });
});

describe("mobility presets and guided timer config", () => {
  it("provides 3 optional mobility presets with timed per-posture cues", () => {
    expect(MOBILITY_PRESETS).toHaveLength(3);
    for (const spec of MOBILITY_PRESETS) {
      const { exercises, template } = createMobilityPresetData(spec.id, NOW);
      expect(template.kind).toBe("mobility");
      expect(exercises.length).toBe(spec.steps.length);
      const timerCfg = buildMobilityPresetFromTemplate(template, exercises);
      expect(timerCfg.rounds).toBe(spec.steps.length);
      expect(timerCfg.restSeconds).toBe(5);
      expect(timerCfg.roundDurationsSec).toHaveLength(spec.steps.length);
      expect(timerCfg.roundCues?.every((c) => c.length > 0)).toBe(true);
    }
  });
});
