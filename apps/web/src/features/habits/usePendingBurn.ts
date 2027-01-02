import { useEffect, useRef, useState } from 'react';
import { applyPendingBurn, type HabitBurnedLeaf } from '@laifos/core';
import { useReducedMotion } from 'motion/react';
import { local } from '../schedule/calendar';
import { pendingBurnFor } from './leaves';
import type { Habit } from './types';

const BURN_ANIMATION_MS = 1120;
const REDUCED_BURN_MS = 420;
const RECENT_BURN_WINDOW_MS = 72 * 3_600_000;

function dismissKey(habitId: string, burnId: string): string {
  return `laifos-burn-seen:${habitId}:${burnId}`;
}

function isBurnDismissed(habitId: string, burnId: string): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(dismissKey(habitId, burnId)) === '1';
  } catch {
    return false;
  }
}

export function usePendingBurn(
  habit: Habit,
  update: (patch: Partial<Habit>) => void,
) {
  const reduced = Boolean(useReducedMotion());
  const [burningLeafDate, setBurningLeafDate] = useState<string | null>(null);
  const [justBurned, setJustBurned] = useState<HabitBurnedLeaf | null>(null);
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const startedRef = useRef<string | null>(null);

  useEffect(() => {
    setBurningLeafDate(null);
    setJustBurned(null);
    setDismissedId(null);

    const pending = pendingBurnFor(habit);
    if (!pending) return;

    const token = `${habit.id}:${pending.weekStart}:${pending.burnedDate}`;
    if (startedRef.current === token) return;
    startedRef.current = token;

    const dateKey = local(pending.burnedDate).toDateString();
    setBurningLeafDate(dateKey);

    const timer = window.setTimeout(() => {
      const applied = applyPendingBurn(habit, pending);
      update({
        burnedLeaves: applied.burnedLeaves,
        lastQuotaCheckWeek: applied.lastQuotaCheckWeek,
      });
      setBurningLeafDate(null);
      setJustBurned(applied.entry);
    }, reduced ? REDUCED_BURN_MS : BURN_ANIMATION_MS);

    return () => {
      window.clearTimeout(timer);
    };
    // Run on habit switch or when quota/week changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [habit.id, habit.lastQuotaCheckWeek, habit.weeklyTarget, habit.paused, habit.pausedWeekStart]);

  const latestStored = habit.burnedLeaves?.at(-1) ?? null;
  const candidate = justBurned ?? (
    latestStored && Date.now() - Date.parse(latestStored.burnedAt) <= RECENT_BURN_WINDOW_MS
      ? latestStored
      : null
  );

  const recentBurn =
    candidate &&
    candidate.id !== dismissedId &&
    !isBurnDismissed(habit.id, candidate.id)
      ? candidate
      : null;

  const dismissBurn = () => {
    if (!recentBurn) return;
    setDismissedId(recentBurn.id);
    try {
      sessionStorage.setItem(dismissKey(habit.id, recentBurn.id), '1');
    } catch {
      // Ignore storage quota or private mode errors.
    }
  };

  return { burningLeafDate, recentBurn, dismissBurn };
}
