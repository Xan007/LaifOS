import { describe, expect, it } from "vitest";
import {
  computeTotalTimerSeconds,
  createOptionalStarterLibrary,
  formatWarmupMinutes,
  resolveWarmupForRoutine,
  type TrainingSettings,
  type WarmupStep,
  type WorkoutTemplate,
} from "../src/index.ts";

const NOW = "2026-12-25T15:00:00.000Z";

const GLOBAL_STEPS: WarmupStep[] = [
  { id: "gw-1", name: "Saltos suaves", durationSeconds: 60, cue: "Ritmo ligero", transitionSeconds: 10 },
  { id: "gw-2", name: "Movilidad articular general", durationSeconds: 90, transitionSeconds: 5 },
  { id: "gw-3", name: "Activación de core", durationSeconds: 60 },
];

const ROUTINE_STEPS: WarmupStep[] = [
  { id: "rw-1", name: "Muñecas en suelo", durationSeconds: 45, cue: "Sin dolor", transitionSeconds: 5 },
  { id: "rw-2", name: "Escápulas colgado", durationSeconds: 50, transitionSeconds: 10 },
  { id: "rw-3", name: "Flexiones inclinadas suaves", durationSeconds: 60 },
];

describe("resolveWarmupForRoutine", () => {
  const { exercises, templates } = createOptionalStarterLibrary(NOW);
  const baseTpl = templates.find((t) => t.id === "tpl-starter-push-core")!;

  const settingsWithGlobal: Pick<TrainingSettings, "globalWarmup"> = {
    globalWarmup: GLOBAL_STEPS,
  };

  it("applies strict priority: routine > global > auto", () => {
    const customTpl: WorkoutTemplate = {
      ...baseTpl,
      customWarmup: ROUTINE_STEPS,
      warmupMode: "custom",
    };

    const resolvedRoutine = resolveWarmupForRoutine(customTpl, settingsWithGlobal, exercises);
    expect(resolvedRoutine.source).toBe("routine");
    expect(resolvedRoutine.steps.map((s) => s.name)).toEqual(ROUTINE_STEPS.map((s) => s.name));
    // 5 prep + (45 + 50 + 60) work + (5 + 10) transitions = 175s
    expect(resolvedRoutine.totalSeconds).toBe(175);
    expect(computeTotalTimerSeconds(resolvedRoutine.timerConfig)).toBe(175);
    expect(formatWarmupMinutes(resolvedRoutine.totalSeconds)).toBe(3);

    const resolvedGlobal = resolveWarmupForRoutine(baseTpl, settingsWithGlobal, exercises);
    expect(resolvedGlobal.source).toBe("global");
    expect(resolvedGlobal.steps.map((s) => s.name)).toEqual(GLOBAL_STEPS.map((s) => s.name));
    // 5 prep + (60 + 90 + 60) work + (10 + 5) transitions = 230s -> 4 min
    expect(resolvedGlobal.totalSeconds).toBe(230);
    expect(computeTotalTimerSeconds(resolvedGlobal.timerConfig)).toBe(230);
    expect(formatWarmupMinutes(resolvedGlobal.totalSeconds)).toBe(4);

    const resolvedAuto = resolveWarmupForRoutine(baseTpl, { globalWarmup: undefined }, exercises);
    expect(resolvedAuto.source).toBe("auto");
    expect(resolvedAuto.steps.length).toBeGreaterThanOrEqual(4);
    expect(computeTotalTimerSeconds(resolvedAuto.timerConfig)).toBe(resolvedAuto.totalSeconds);
  });

  it("inherits global warmup when routine customWarmup is cleared, and falls back to auto when global is cleared", () => {
    const clearedRoutine: WorkoutTemplate = {
      ...baseTpl,
      customWarmup: undefined,
      warmupMode: undefined,
    };
    const afterRoutineClear = resolveWarmupForRoutine(clearedRoutine, settingsWithGlobal, exercises);
    expect(afterRoutineClear.source).toBe("global");

    const afterGlobalClear = resolveWarmupForRoutine(clearedRoutine, { globalWarmup: [] }, exercises);
    expect(afterGlobalClear.source).toBe("auto");
    expect(afterGlobalClear.focus).toBe("upper");
  });

  it("respects explicit warmupMode overrides ('global' and 'auto')", () => {
    const forceGlobal: WorkoutTemplate = {
      ...baseTpl,
      customWarmup: ROUTINE_STEPS,
      warmupMode: "global",
    };
    expect(resolveWarmupForRoutine(forceGlobal, settingsWithGlobal, exercises).source).toBe("global");

    const forceAuto: WorkoutTemplate = {
      ...baseTpl,
      customWarmup: ROUTINE_STEPS,
      warmupMode: "auto",
    };
    expect(resolveWarmupForRoutine(forceAuto, settingsWithGlobal, exercises).source).toBe("auto");
  });
});
