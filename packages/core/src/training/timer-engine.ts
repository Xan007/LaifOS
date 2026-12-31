import type {
  CalisthenicsExercise,
  TimerMode,
  TimerPresetConfig,
  WorkoutTemplate,
} from "../schemas/training.ts";

export type TimerPhaseKind = "prep" | "work" | "rest" | "cycle_rest" | "amrap" | "stopwatch";

export interface TimerPhase {
  index: number;
  kind: TimerPhaseKind;
  label: string;
  durationSec: number;
  round: number;
  totalRounds: number;
  cycle: number;
  totalCycles: number;
  exerciseId?: string;
  cue?: string;
}

export interface TimerState {
  config: TimerPresetConfig;
  timeline: TimerPhase[];
  status: "idle" | "running" | "paused" | "finished";
  phaseIndex: number;
  phaseStartedAtMs: number;
  pausedRemainingMs: number | null;
  amrapRounds: number;
  lapsMs: number[];
}

export interface TimerSnapshot {
  status: TimerState["status"];
  phaseIndex: number;
  currentPhase: TimerPhase;
  nextPhase: TimerPhase | null;
  remainingMs: number;
  elapsedMs: number;
  progress: number;
  countdownTick: 3 | 2 | 1 | null;
  countdownTick5: 5 | 4 | 3 | 2 | 1 | null;
  halfwayReached: boolean;
  tenSecWarn: boolean;
  emomTenSecWarn: boolean;
  amrapRounds: number;
  lapsMs: number[];
}

export function defaultPresetForMode(mode: TimerMode): TimerPresetConfig {
  const base = {
    mode, prepSeconds: mode === "stopwatch" ? 0 : 5, workSeconds: 40, restSeconds: 20,
    rounds: 6, cycles: 1, cycleRestSeconds: 60, amrapMinutes: 12, roundLabels: [], roundExerciseIds: [],
  };
  if (mode === "tabata") return { ...base, workSeconds: 20, restSeconds: 10, rounds: 8 };
  if (mode === "emom") return { ...base, workSeconds: 60, restSeconds: 0, rounds: 10 };
  if (mode === "amrap" || mode === "stopwatch") return { ...base, workSeconds: 0, restSeconds: 0, rounds: 1 };
  return base;
}

export function buildCircuitPresetFromTemplate(
  template: WorkoutTemplate,
  exercises: readonly CalisthenicsExercise[],
): TimerPresetConfig {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const roundLabels = template.exercises.map((item) => byId.get(item.exerciseId)?.name ?? "Ejercicio");
  const roundExerciseIds = template.exercises.map((item) => item.exerciseId);
  const firstHold = template.exercises[0];
  return {
    mode: "intervals",
    prepSeconds: 5,
    workSeconds: firstHold ? Math.max(20, Math.min(120, firstHold.targetRepsOrSec)) : 40,
    restSeconds: firstHold ? Math.max(10, Math.min(90, firstHold.restSeconds || 20)) : 20,
    rounds: Math.max(1, template.exercises.length),
    cycles: Math.max(1, Math.min(5, firstHold?.targetSets ?? 2)),
    cycleRestSeconds: 60,
    amrapMinutes: 12,
    roundLabels,
    roundExerciseIds,
  };
}

export function buildTimerTimeline(config: TimerPresetConfig): TimerPhase[] {
  const phases: TimerPhase[] = [];
  const push = (phase: Omit<TimerPhase, "index">) => {
    phases.push({ ...phase, index: phases.length });
  };

  if (config.mode === "stopwatch") {
    push({ kind: "stopwatch", label: "Libre", durationSec: 0, round: 1, totalRounds: 1, cycle: 1, totalCycles: 1 });
    return phases;
  }

  if (config.prepSeconds > 0) {
    const firstLabel = config.roundLabels[0] ?? (config.mode === "amrap" ? "AMRAP" : "Preparación");
    push({
      kind: "prep", label: firstLabel, durationSec: config.prepSeconds,
      round: 1, totalRounds: config.mode === "amrap" ? 1 : config.rounds,
      cycle: 1, totalCycles: config.mode === "amrap" ? 1 : config.cycles,
      exerciseId: config.roundExerciseIds[0],
      cue: config.roundCues?.[0],
    });
  }
  if (config.mode === "amrap") {
    push({ kind: "amrap", label: "AMRAP", durationSec: Math.max(60, config.amrapMinutes * 60), round: 1, totalRounds: 1, cycle: 1, totalCycles: 1 });
    return phases;
  }

  const labelCount = config.roundLabels.length;
  const durList = config.roundDurationsSec;
  const cueList = config.roundCues;
  for (let c = 1; c <= config.cycles; c += 1) {
    for (let r = 1; r <= config.rounds; r += 1) {
      const slot = labelCount > 0 ? (r - 1) % labelCount : -1;
      const exId = config.roundExerciseIds.length > 0 ? config.roundExerciseIds[(r - 1) % config.roundExerciseIds.length] : undefined;
      const roundDur = durList && durList.length > 0 ? durList[(r - 1) % durList.length]! : config.workSeconds;
      const roundCue = cueList && cueList.length > 0 ? cueList[(r - 1) % cueList.length] : undefined;
      push({
        kind: "work",
        label: slot >= 0 ? config.roundLabels[slot]! : config.mode === "emom" ? `Minuto ${r}` : "Trabajo",
        durationSec: Math.max(1, roundDur),
        round: r,
        totalRounds: config.rounds,
        cycle: c,
        totalCycles: config.cycles,
        exerciseId: exId,
        cue: roundCue,
      });

      const isLastRoundInCycle = r === config.rounds;
      const isLastCycle = c === config.cycles;
      const restDur = config.roundRestSeconds?.length ? config.roundRestSeconds[(r - 1) % config.roundRestSeconds.length]! : config.restSeconds;
      if (!isLastRoundInCycle && restDur > 0) {
        push({
          kind: "rest", label: config.restLabel ?? "Descanso", durationSec: restDur,
          round: r, totalRounds: config.rounds, cycle: c, totalCycles: config.cycles,
        });
      } else if (isLastRoundInCycle && !isLastCycle && config.cycleRestSeconds > 0) {
        push({
          kind: "cycle_rest", label: "Pausa de ciclo", durationSec: config.cycleRestSeconds,
          round: r, totalRounds: config.rounds, cycle: c, totalCycles: config.cycles,
        });
      }
    }
  }
  return phases;
}

export function computeTotalTimerSeconds(config: TimerPresetConfig): number {
  if (config.mode === "stopwatch") return 0;
  return buildTimerTimeline(config).reduce((sum, p) => sum + p.durationSec, 0);
}

export function createTimerState(config: TimerPresetConfig, nowMs: number = Date.now(), autoStart = true): TimerState {
  const timeline = buildTimerTimeline(config);
  const first = timeline[0]!;
  return {
    config,
    timeline,
    status: autoStart ? "running" : "idle",
    phaseIndex: 0,
    phaseStartedAtMs: nowMs,
    pausedRemainingMs: autoStart ? null : first.durationSec * 1000,
    amrapRounds: 0,
    lapsMs: [],
  };
}

/**
 * Pure timestamp-based resolver: immune to background WebView suspension.
 * Advances cleanly across multiple phases if `nowMs` jumped forward.
 */
export function resolveTimerSnapshot(state: TimerState, nowMs: number = Date.now()): {
  state: TimerState;
  snapshot: TimerSnapshot;
} {
  let nextState = state;
  if (state.status === "running" && state.config.mode !== "stopwatch") {
    let idx = state.phaseIndex;
    let startedAt = state.phaseStartedAtMs;
    while (idx < state.timeline.length) {
      const durMs = state.timeline[idx]!.durationSec * 1000;
      const elapsed = Math.max(0, nowMs - startedAt);
      if (elapsed < durMs) break;
      startedAt += durMs;
      idx += 1;
    }
    if (idx >= state.timeline.length) {
      const lastIdx = state.timeline.length - 1;
      nextState = { ...state, status: "finished", phaseIndex: lastIdx, phaseStartedAtMs: startedAt, pausedRemainingMs: 0 };
    } else if (idx !== state.phaseIndex || startedAt !== state.phaseStartedAtMs) {
      nextState = { ...state, phaseIndex: idx, phaseStartedAtMs: startedAt };
    }
  }

  const currentPhase = nextState.timeline[nextState.phaseIndex] ?? nextState.timeline[nextState.timeline.length - 1]!;
  const nextPhase = nextState.phaseIndex + 1 < nextState.timeline.length ? nextState.timeline[nextState.phaseIndex + 1]! : null;
  const durMs = currentPhase.durationSec * 1000;

  let elapsedMs = 0;
  let remainingMs = 0;
  if (currentPhase.kind === "stopwatch") {
    elapsedMs = nextState.status === "running" ? Math.max(0, nowMs - nextState.phaseStartedAtMs) : (nextState.pausedRemainingMs ?? 0);
  } else if (nextState.status === "finished") {
    elapsedMs = durMs;
    remainingMs = 0;
  } else if (nextState.status === "paused" || nextState.status === "idle") {
    remainingMs = Math.max(0, nextState.pausedRemainingMs ?? durMs);
    elapsedMs = Math.max(0, durMs - remainingMs);
  } else {
    elapsedMs = Math.max(0, Math.min(durMs, nowMs - nextState.phaseStartedAtMs));
    remainingMs = Math.max(0, durMs - elapsedMs);
  }

  const progress = durMs > 0 ? Math.min(1, Math.max(0, elapsedMs / durMs)) : 0;
  const secCeil = Math.ceil(remainingMs / 1000);
  const countdownTick: 3 | 2 | 1 | null =
    nextState.status === "running" && currentPhase.kind !== "stopwatch" && secCeil >= 1 && secCeil <= 3
      ? (secCeil as 3 | 2 | 1)
      : null;
  const maxTick5 = currentPhase.durationSec >= 5 ? 5 : 3;
  const countdownTick5: 5 | 4 | 3 | 2 | 1 | null =
    nextState.status === "running" && currentPhase.kind !== "stopwatch" && secCeil >= 1 && secCeil <= maxTick5
      ? (secCeil as 5 | 4 | 3 | 2 | 1) : null;
  const halfwayReached =
    nextState.status === "running" &&
    (currentPhase.kind === "work" || currentPhase.kind === "amrap") &&
    currentPhase.durationSec >= 25 && elapsedMs >= durMs / 2 && elapsedMs < durMs / 2 + 1500;
  const tenSecWarn =
    nextState.status === "running" && (currentPhase.kind === "work" || currentPhase.kind === "amrap") && currentPhase.durationSec >= 30 && secCeil === 10;
  const emomTenSecWarn =
    nextState.status === "running" && nextState.config.mode === "emom" && currentPhase.kind === "work" && currentPhase.durationSec >= 30 && secCeil === 10;

  return {
    state: nextState,
    snapshot: {
      status: nextState.status, phaseIndex: nextState.phaseIndex, currentPhase, nextPhase,
      remainingMs, elapsedMs, progress, countdownTick, countdownTick5,
      halfwayReached, tenSecWarn, emomTenSecWarn, amrapRounds: nextState.amrapRounds, lapsMs: nextState.lapsMs,
    },
  };
}

export function pauseTimer(state: TimerState, nowMs: number = Date.now()): TimerState {
  if (state.status !== "running") return state;
  const { state: resolved, snapshot } = resolveTimerSnapshot(state, nowMs);
  if (resolved.status === "finished") return resolved;
  const holdValue = state.config.mode === "stopwatch" ? snapshot.elapsedMs : snapshot.remainingMs;
  return { ...resolved, status: "paused", pausedRemainingMs: holdValue };
}

export function resumeTimer(state: TimerState, nowMs: number = Date.now()): TimerState {
  if (state.status === "running" || state.status === "finished") return state;
  const current = state.timeline[state.phaseIndex]!;
  if (state.config.mode === "stopwatch") {
    const prevElapsed = state.pausedRemainingMs ?? 0;
    return { ...state, status: "running", phaseStartedAtMs: nowMs - prevElapsed, pausedRemainingMs: null };
  }
  const durMs = current.durationSec * 1000;
  const remMs = Math.max(0, state.pausedRemainingMs ?? durMs);
  return { ...state, status: "running", phaseStartedAtMs: nowMs - (durMs - remMs), pausedRemainingMs: null };
}

export function stepTimerPhase(state: TimerState, delta: -1 | 1, nowMs: number = Date.now()): TimerState {
  const nextIdx = Math.max(0, Math.min(state.timeline.length - 1, state.phaseIndex + delta));
  const nextPhase = state.timeline[nextIdx]!;
  return {
    ...state,
    phaseIndex: nextIdx,
    phaseStartedAtMs: nowMs,
    pausedRemainingMs: state.status === "running" ? null : nextPhase.durationSec * 1000,
    status: state.status === "finished" ? "paused" : state.status,
  };
}

export function incrementAmrapRound(state: TimerState): TimerState {
  return { ...state, amrapRounds: state.amrapRounds + 1 };
}

export function recordStopwatchLap(state: TimerState, nowMs: number = Date.now()): TimerState {
  const { snapshot } = resolveTimerSnapshot(state, nowMs);
  return { ...state, lapsMs: [...state.lapsMs, snapshot.elapsedMs] };
}
