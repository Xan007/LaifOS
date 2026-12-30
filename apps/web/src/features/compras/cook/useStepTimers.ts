import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { detectStepTimers, type CookTimer, type RecipeStep } from '@laifos/core';
import type { CookStep } from './CookStep';

export const AUTO_COUNTDOWN_SECONDS = 5;

function timerLabelForStep(step: RecipeStep, index: number): string {
  if (step.timerLabel?.trim()) return step.timerLabel.trim();
  if (step.title?.trim()) return step.title.trim();
  return `Paso ${index + 1}`;
}

export function useStepTimers(
  step: RecipeStep,
  index: number,
  activeTimers: readonly CookTimer[],
  autoStartTimers: boolean,
  isCompleted: boolean,
  hasWaitingDep: boolean,
  onStartTimerSeconds: ComponentProps<typeof CookStep>['onStartTimerSeconds'],
) {
  const stepLabel = timerLabelForStep(step, index);
  const detected = detectStepTimers(step, stepLabel);
  const stepAlreadyRunning = activeTimers.some((t) => t.stepId === step.id || t.label === stepLabel);
  const shouldAuto =
    (step.autoStartTimer ?? autoStartTimers) &&
    detected.length === 1 &&
    !stepAlreadyRunning &&
    !hasWaitingDep;

  const [autoCountdown, setAutoCountdown] = useState<number | null>(null);
  const autoIntervalRef = useRef<number | null>(null);
  const handledAutoStepsRef = useRef<Set<string>>(new Set());
  const prevAutoEnabledRef = useRef(autoStartTimers);

  if (autoStartTimers && !prevAutoEnabledRef.current) {
    handledAutoStepsRef.current.clear();
  }
  prevAutoEnabledRef.current = autoStartTimers;

  const autoAlreadyHandled = handledAutoStepsRef.current.has(step.id);
  const singleAutoCandidate =
    shouldAuto && !isCompleted && !autoAlreadyHandled ? detected[0] : undefined;

  const cancelAutoCountdown = useCallback(
    (markHandled = false) => {
      if (autoIntervalRef.current !== null) {
        window.clearInterval(autoIntervalRef.current);
        autoIntervalRef.current = null;
      }
      if (markHandled) handledAutoStepsRef.current.add(step.id);
      setAutoCountdown(null);
    },
    [step.id],
  );

  // The parent refreshes on every clock tick. Keep a single countdown per step.
  const startRef = useRef(onStartTimerSeconds);
  startRef.current = onStartTimerSeconds;
  useEffect(() => {
    cancelAutoCountdown(false);
    if (!singleAutoCandidate) return;
    setAutoCountdown(AUTO_COUNTDOWN_SECONDS);
    let left = AUTO_COUNTDOWN_SECONDS;
    autoIntervalRef.current = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        handledAutoStepsRef.current.add(step.id);
        cancelAutoCountdown(true);
        startRef.current(singleAutoCandidate.label, singleAutoCandidate.seconds, step.id, {
          track: singleAutoCandidate.track,
          reminders: singleAutoCandidate.reminders,
          smartExtendSeconds: singleAutoCandidate.smartExtendSeconds,
          roundTotal: singleAutoCandidate.rounds,
          roundLabel: singleAutoCandidate.roundLabel,
        });
      } else {
        setAutoCountdown(left);
      }
    }, 1000);
    return () => cancelAutoCountdown(false);
  }, [
    step.id,
    singleAutoCandidate?.seconds,
    singleAutoCandidate?.label,
    singleAutoCandidate?.track,
    cancelAutoCountdown,
  ]);

  function launchDetectedTimer(idx: number) {
    const t = detected[idx];
    if (!t) return;
    cancelAutoCountdown(true);
    onStartTimerSeconds(t.label, t.seconds, step.id, {
      track: t.track,
      reminders: t.reminders,
      smartExtendSeconds: t.smartExtendSeconds,
      roundTotal: t.rounds,
      roundLabel: t.roundLabel,
    });
  }

  return { stepAlreadyRunning, autoCountdown, cancelAutoCountdown, singleAutoCandidate, detected, launchDetectedTimer };
}
