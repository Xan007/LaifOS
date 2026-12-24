import { useCallback, useEffect, useRef, useState } from 'react';
import { createTimer, remainingTimerMs, toggleTimer, type CookTimer } from '@laifos/core';

function playDoneBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 660;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
    window.setTimeout(() => {
      void ctx.close();
    }, 400);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export function useCookTimers(initial: CookTimer[] = []) {
  const [timers, setTimers] = useState<CookTimer[]>(initial);
  const [now, setNow] = useState(() => Date.now());
  const notifiedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (timers.length === 0) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      const current = Date.now();
      setNow(current);
      for (const t of timers) {
        if (t.pausedRemainingMs == null && remainingTimerMs(t, current) === 0 && !notifiedRef.current.has(t.id)) {
          notifiedRef.current.add(t.id);
          navigator.vibrate?.(200);
          playDoneBeep();
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [timers]);

  const startTimer = useCallback((label: string, minutes: number) => {
    const id = `timer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const current = Date.now();
    setNow(current);
    setTimers((prev) => [...prev, createTimer(id, label, minutes, current)]);
  }, []);

  const toggle = useCallback((id: string) => {
    const current = Date.now();
    setNow(current);
    setTimers((prev) => prev.map((t) => (t.id === id ? toggleTimer(t, current) : t)));
  }, []);

  const remove = useCallback((id: string) => {
    notifiedRef.current.delete(id);
    setTimers((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const resetAll = useCallback(() => {
    notifiedRef.current.clear();
    setTimers([]);
  }, []);

  const soonest = timers.length
    ? [...timers].sort((a, b) => remainingTimerMs(a, now) - remainingTimerMs(b, now))[0]
    : undefined;

  return { timers, now, soonest, startTimer, toggle, remove, resetAll };
}
