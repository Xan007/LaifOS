import { describe, expect, it } from "vitest";
import {
  buildTimerTimeline,
  computeTotalTimerSeconds,
  createTimerState,
  defaultPresetForMode,
  incrementAmrapRound,
  pauseTimer,
  recordStopwatchLap,
  resolveTimerSnapshot,
  resumeTimer,
  stepTimerPhase,
  vaultBackupPayloadSchema,
} from "../src/index.ts";

describe("Timer Plus engine", () => {
  it("computes Tabata total without trailing rest (5 prep + 8×20 work + 7×10 rest = 235s)", () => {
    const tabata = defaultPresetForMode("tabata");
    const timeline = buildTimerTimeline(tabata);
    expect(timeline.at(-1)?.kind).toBe("work");
    expect(computeTotalTimerSeconds(tabata)).toBe(235);
  });

  it("supports HIIT with cycles and cycleRestSeconds", () => {
    const cfg = {
      ...defaultPresetForMode("intervals"),
      prepSeconds: 5,
      workSeconds: 30,
      restSeconds: 10,
      rounds: 2,
      cycles: 2,
      cycleRestSeconds: 45,
      roundLabels: ["Push", "Squat"],
    };
    // 5 + (30+10+30) + 45 + (30+10+30) = 190
    expect(computeTotalTimerSeconds(cfg)).toBe(190);
    const tl = buildTimerTimeline(cfg);
    expect(tl.some((p) => p.kind === "cycle_rest")).toBe(true);
    expect(tl.at(-1)?.kind).toBe("work");
  });

  it("survives +45s background suspension via real timestamps", () => {
    const cfg = { ...defaultPresetForMode("tabata"), prepSeconds: 5 };
    const t0 = 1_000_000;
    const state = createTimerState(cfg, t0, true);

    // Jump +45s: 5s prep + 20s work(R1) + 10s rest(R1) + 10s into work(R2)
    const { state: advanced, snapshot } = resolveTimerSnapshot(state, t0 + 45_000);
    expect(snapshot.status).toBe("running");
    expect(snapshot.currentPhase.kind).toBe("work");
    expect(snapshot.currentPhase.round).toBe(2);
    expect(Math.round(snapshot.remainingMs / 1000)).toBe(10);

    // Pause and resume preserve exact remaining ms
    const paused = pauseTimer(advanced, t0 + 45_000);
    const stillPaused = resolveTimerSnapshot(paused, t0 + 95_000);
    expect(Math.round(stillPaused.snapshot.remainingMs / 1000)).toBe(10);
    const resumed = resumeTimer(paused, t0 + 95_000);
    const after3 = resolveTimerSnapshot(resumed, t0 + 98_000);
    expect(Math.round(after3.snapshot.remainingMs / 1000)).toBe(7);

    // Step forward skips to rest R2
    const stepped = stepTimerPhase(resumed, 1, t0 + 98_000);
    expect(stepped.timeline[stepped.phaseIndex]?.kind).toBe("rest");
  });

  it("emits EMOM 10-second warning, AMRAP rounds, and Stopwatch laps", () => {
    const emom = { ...defaultPresetForMode("emom"), prepSeconds: 0, rounds: 3 };
    const s0 = createTimerState(emom, 0, true);
    const warn = resolveTimerSnapshot(s0, 50_000).snapshot;
    expect(warn.emomTenSecWarn).toBe(true);

    const amrap = incrementAmrapRound(createTimerState(defaultPresetForMode("amrap"), 0, true));
    expect(resolveTimerSnapshot(amrap, 10_000).snapshot.amrapRounds).toBe(1);

    const sw = recordStopwatchLap(createTimerState(defaultPresetForMode("stopwatch"), 0, true), 12_500);
    expect(resolveTimerSnapshot(sw, 15_000).snapshot.lapsMs).toEqual([12_500]);
  });

  it("round-trips SavedWorkoutTimer in .laifos backup schema", () => {
    const now = "2026-12-25T05:00:00.000Z";
    const parsed = vaultBackupPayloadSchema.parse({
      v: 1,
      vaultId: "vault-1",
      exportedAt: now,
      secrets: { id: "secrets", sealedBoxPrivateKey: { kty: "RSA" }, totpEnabled: false, updatedAt: now },
      collections: {
        journalEntries: [],
        journalTemplates: [],
        emotions: [],
        habits: [],
        habitLogs: [],
        plans: [],
        todos: [],
        phrases: [],
        boundaries: [],
        settings: null,
        chatThreads: [],
        chatMessages: [],
        entities: [],
        blobs: [],
        trainingTimers: [
          {
            id: "tmr-1",
            name: "Tabata Core",
            config: defaultPresetForMode("tabata"),
            createdAt: now,
            updatedAt: now,
          },
        ],
      },
    });
    expect(parsed.collections.trainingTimers).toHaveLength(1);
    expect(parsed.collections.trainingTimers?.[0]?.name).toBe("Tabata Core");
  });
});
