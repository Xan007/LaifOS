import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  advanceTimerRound,
  checkTimerReminders,
  createTimerSeconds,
  extendTimer,
  pruneStaleTimers,
  remainingTimerMs,
  resetTimer,
  toggleTimer,
  type CookTimer,
  type CookTimerReminder,
} from '@laifos/core';

const REPEAT_ALERT_INTERVAL_MS = 8_000;
const MAX_REPEAT_ALERTS = 2;

function playToneChord(notes: readonly number[], spacing = 0.14, peak = 0.09) {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * spacing;
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
    window.setTimeout(() => {
      void ctx.close();
    }, 950);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

function playWarmCookChime() {
  playToneChord([523.25, 659.25, 783.99], 0.14, 0.09); // C5 - E5 - G5 calm finish chord
}

function playWarmReminderChime() {
  playToneChord([587.33, 739.99], 0.13, 0.075); // D5 - F#5 gentle mid-way checkpoint chime
}

export interface UseCookTimersOptions {
  onReminderTriggered?: (timer: CookTimer, reminder: CookTimerReminder) => void;
  onTimerFinished?: (timer: CookTimer, timers: readonly CookTimer[], now: number) => void;
}

export function useCookTimers(initial: CookTimer[] = [], options?: UseCookTimersOptions) {
  const [timers, setTimers] = useState<CookTimer[]>(() => pruneStaleTimers(initial));
  const [now, setNow] = useState(() => Date.now());
  const alertStateRef = useRef<Map<string, { count: number; lastAt: number }>>(new Map());
  const callbacksRef = useRef(options);
  callbacksRef.current = options;

  useEffect(() => {
    if (timers.length === 0) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);

      // 1. Mid-way checkpoint reminders
      const remCheck = checkTimerReminders(timers, current);
      if (remCheck.changed) {
        setTimers(remCheck.updatedTimers);
        navigator.vibrate?.([110, 60, 110]);
        playWarmReminderChime();
        for (const item of remCheck.triggered) {
          callbacksRef.current?.onReminderTriggered?.(item.timer, item.reminder);
        }
      }

      // 2. Finished timers (first finish triggers callback + chime; repeats gently until acknowledged)
      let shouldChime = false;
      for (const t of timers) {
        if (t.pausedRemainingMs == null && remainingTimerMs(t, current) === 0) {
          const prev = alertStateRef.current.get(t.id);
          if (!prev) {
            alertStateRef.current.set(t.id, { count: 1, lastAt: current });
            shouldChime = true;
            callbacksRef.current?.onTimerFinished?.(t, timers, current);
          } else if (prev.count < MAX_REPEAT_ALERTS && current - prev.lastAt >= REPEAT_ALERT_INTERVAL_MS) {
            alertStateRef.current.set(t.id, { count: prev.count + 1, lastAt: current });
            shouldChime = true;
          }
        }
      }
      if (shouldChime) {
        navigator.vibrate?.([180, 90, 180]);
        playWarmCookChime();
      }
    };
    // Background execution is best effort. Always reconcile wall time on return.
    const id = window.setInterval(tick, 500);
    const onVisible = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [timers]);

  const startTimerSeconds = useCallback(
    (
      label: string,
      seconds: number,
      stepId?: string,
      extra?: {
        track?: string;
        reminders?: CookTimerReminder[];
        smartExtendSeconds?: number;
        roundTotal?: number;
        roundLabel?: string;
      },
    ) => {
      const id = `timer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const current = Date.now();
      setNow(current);
      setTimers((prev) => [...prev, createTimerSeconds(id, label, seconds, current, stepId, extra)]);
      return id;
    },
    [],
  );

  const startTimer = useCallback(
    (label: string, minutes: number, stepId?: string) =>
      startTimerSeconds(label, Math.max(1, minutes) * 60, stepId),
    [startTimerSeconds],
  );

  const toggle = useCallback((id: string) => {
    const current = Date.now();
    setNow(current);
    setTimers((prev) => prev.map((t) => (t.id === id ? toggleTimer(t, current) : t)));
  }, []);

  const extend = useCallback((id: string, deltaSeconds: number) => {
    const current = Date.now();
    alertStateRef.current.delete(id);
    setNow(current);
    setTimers((prev) => prev.map((t) => (t.id === id ? extendTimer(t, deltaSeconds, current) : t)));
  }, []);

  const restart = useCallback((id: string) => {
    const current = Date.now();
    alertStateRef.current.delete(id);
    setNow(current);
    setTimers((prev) => prev.map((t) => (t.id === id ? resetTimer(t, current) : t)));
  }, []);

  const advanceRound = useCallback((id: string) => {
    const current = Date.now();
    alertStateRef.current.delete(id);
    setNow(current);
    setTimers((prev) => prev.map((t) => (t.id === id ? advanceTimerRound(t, current) : t)));
  }, []);

  const remove = useCallback((id: string) => {
    alertStateRef.current.delete(id);
    setTimers((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const replaceTimers = useCallback((next: CookTimer[]) => {
    const current = Date.now();
    setNow(current);
    const pruned = pruneStaleTimers(next, current);
    const nextIds = new Set(pruned.map((t) => t.id));
    for (const k of alertStateRef.current.keys()) {
      if (!nextIds.has(k)) alertStateRef.current.delete(k);
    }
    setTimers(pruned);
  }, []);

  const resetAll = useCallback(() => {
    alertStateRef.current.clear();
    setTimers([]);
  }, []);

  const soonest = useMemo(
    () =>
      timers.length
        ? [...timers].sort((a, b) => remainingTimerMs(a, now) - remainingTimerMs(b, now))[0]
        : undefined,
    [timers, now],
  );

  const nextRunningEndsAt = useMemo(() => {
    const running = timers
      .filter((t) => t.pausedRemainingMs == null && t.endsAt > now)
      .sort((a, b) => a.endsAt - b.endsAt);
    return running[0]?.endsAt ?? null;
  }, [timers, now]);

  return {
    timers,
    now,
    soonest,
    nextRunningEndsAt,
    startTimer,
    startTimerSeconds,
    extend,
    restart,
    advanceRound,
    toggle,
    remove,
    replaceTimers,
    resetAll,
  };
}
