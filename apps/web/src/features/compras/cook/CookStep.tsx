import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AUTO_COUNTDOWN_SECONDS, useStepTimers } from './useStepTimers';
import { motion, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Timer,
  X,
} from 'lucide-react';
import {
  type CookActiveSwap,
  type CookHeat,
  type CookTimer,
  type CookTimerReminder,
  type CookTrack,
  type RecipeStep,
  type ShoppingGroup,
  type StepDependencyStatus,
} from '@laifos/core';
import { Button } from '../Controls';
import { playCheckSoft, triggerHaptic } from '../../../lib/sound-haptics';
import { CookIllustration } from './scene/CookIllustration';
import { CookStepExtras } from './CookStepExtras';
import { CookTrackIcon } from './CookTrackIcon';

const HEAT_LABEL: Record<CookHeat, string> = {
  bajo: 'Bajo',
  'medio-bajo': 'Medio-bajo',
  medio: 'Medio',
  'medio-alto': 'Medio-alto',
  alto: 'Alto',
  horno: 'Horno',
  airfryer: 'Air fryer',
  frio: 'Frío',
};

function formatHeatBadge(step: Pick<RecipeStep, 'heat' | 'temperatureC'>): { text: string; cold: boolean } | null {
  if (step.temperatureC != null) {
    const prefix = step.heat === 'airfryer' ? 'Air fryer ' : step.heat === 'horno' ? 'Horno ' : '';
    return { text: `${prefix}${step.temperatureC} °C`, cold: step.temperatureC <= 10 || step.heat === 'frio' };
  }
  if (!step.heat) return null;
  return { text: HEAT_LABEL[step.heat], cold: step.heat === 'frio' };
}

export function CookStep({
  step,
  index,
  total,
  direction,
  trackPicker,
  track,
  isCompleted = false,
  dependencyStatus,
  parallelSuggestion,
  parallelTrack,
  activeTimers = [],
  activeSwaps = [],
  autoStartTimers = false,
  onToggleDone,
  onMarkStepDone,
  onJumpToStepId,
  onJumpToParallel,
  onSpeakStep,
  onPrev,
  onNext,
  onStartTimerSeconds,
  onOpenCustomTimer,
  onOpenSwap,
  onAsk,
}: {
  step: RecipeStep;
  index: number;
  total: number;
  direction: number;
  groupItems?: ShoppingGroup['items'];
  trackPicker?: ReactNode;
  track?: CookTrack;
  isCompleted?: boolean;
  dependencyStatus?: StepDependencyStatus;
  parallelSuggestion?: { step: RecipeStep; index: number } | null;
  parallelTrack?: CookTrack;
  activeTimers?: readonly CookTimer[];
  activeSwaps?: readonly CookActiveSwap[];
  autoStartTimers?: boolean;
  onToggleDone?: (stepId: string) => void;
  onMarkStepDone?: (stepId: string) => void;
  onJumpToStepId?: (stepId: string) => void;
  onJumpToParallel?: (index: number) => void;
  onSpeakStep?: (text: string) => void;
  onPrev: () => void;
  onNext: () => void;
  onStartTimerSeconds: (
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
  ) => void;
  onOpenCustomTimer?: () => void;
  onOpenSwap?: () => void;
  onAsk?: () => void;
}) {
  const reduced = useReducedMotion();

  const [pauseDrawing, setPauseDrawing] = useState<boolean>();
  const toggleDrawing = useCallback(() => setPauseDrawing(value => !(value ?? reduced)), [reduced]);
  const [finishing, finish] = useState<string>();
  useEffect(() => finish(undefined), [step.id]);
  const isLast = index === total - 1;
  const firstWaiting = dependencyStatus && !dependencyStatus.ready ? dependencyStatus.waiting[0] : undefined;
  const hasWaitingDep = Boolean(firstWaiting);
  const waitingLabel = activeTimers.find((t) => t.stepId === firstWaiting?.stepId)?.label;
  const swapDeltaSeconds = activeSwaps.reduce((sum, swap) => {
    if (!swap.durationDeltaSeconds) return sum;
    const mentionsOrig =
      step.ingredients?.some((ing) => ing.toLowerCase().includes(swap.replacementName.toLowerCase())) ||
      step.text.toLowerCase().includes(swap.replacementName.toLowerCase());
    return mentionsOrig ? sum + swap.durationDeltaSeconds : sum;
  }, 0);

  const adjustTimerLaunch = (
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
    const adjusted = Math.max(5, seconds + swapDeltaSeconds);
    onStartTimerSeconds(label, adjusted, stepId, extra);
  };

  const {
    stepAlreadyRunning, autoCountdown, cancelAutoCountdown,
    singleAutoCandidate, detected, launchDetectedTimer,
  } = useStepTimers(step, index, activeTimers, autoStartTimers, isCompleted, hasWaitingDep, adjustTimerLaunch);
  const heatBadge = formatHeatBadge(step);
  const stepIngredientLine = step.ingredients?.length ? step.ingredients.join(', ') : '';
  const showParallelPrompt = Boolean(
    !hasWaitingDep && parallelSuggestion && onJumpToParallel && (stepAlreadyRunning || step.kind === 'passive'),
  );

  const shortcut = !isLast && stepAlreadyRunning && showParallelPrompt ? parallelSuggestion : null;
  const checkFinish = isLast && activeTimers.length > 0 && finishing === step.id;
  return (
    <motion.div
      key={step.id}
      className="cook-step-card"
      drag={reduced ? false : 'x'}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.18}
      onDragEnd={(_, info) => {
        if (info.offset.x < -60 && !isLast) onNext();
        else if (info.offset.x > 60 && index > 0) onPrev();
      }}
      initial={reduced ? { opacity: 0 } : { opacity: 0, x: direction >= 0 ? 24 : -24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, x: direction >= 0 ? -24 : 24 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
    >
      {firstWaiting && onMarkStepDone ? (
        <div className="cook-focus-check">
          <p className="cook-focus-label">{waitingLabel || 'Antes de seguir'}</p>
          <h2 className="cook-step-lead">{firstWaiting.visualCue || firstWaiting.label}</h2>
          <div className="cook-check-actions">
          <Button variant="primary" className="cook-btn-lg" onClick={() => {
            triggerHaptic('light');
            onMarkStepDone(firstWaiting.stepId);
          }}>Ya está</Button>
          {onJumpToStepId && (
            <Button className="cook-quiet" onClick={() => onJumpToStepId(firstWaiting.stepId)}>
              Ver paso
            </Button>
          )}
          </div>
        </div>
      ) : checkFinish ? (
        <div className="cook-focus-check">
          <p className="cook-focus-label">Temporizadores activos</p>
          <h2 className="cook-step-lead">¿Cerrar los temporizadores y terminar?</h2>
          <div className="cook-check-actions">
            <Button variant="primary" className="cook-btn-lg" onClick={() => finish(undefined)}>
              Seguir cocinando
            </Button>
            <Button className="cook-quiet" onClick={onNext}>
              Cerrar y terminar
            </Button>
          </div>
        </div>
      ) : (
      <>
      <div className="cook-step-body">
        <CookIllustration step={step} paused={pauseDrawing ?? Boolean(reduced)} toggle={toggleDrawing}/>
        {(track || heatBadge) && (
          <div className="cook-focus-label">
            {track && (
              <span className="cook-focus-track">
                <CookTrackIcon track={track} size={15} />
                {track.label}
              </span>
            )}
            {heatBadge && (
              <span className={`cook-focus-heat ${heatBadge.cold ? 'is-cold' : ''}`}>
                {step.heat && !heatBadge.cold && step.temperatureC == null && !['horno', 'airfryer'].includes(step.heat)
                  ? `Fuego ${heatBadge.text.toLowerCase()}` : heatBadge.text}
              </span>
            )}
          </div>
        )}
        <h2 className="cook-step-lead">{step.text}</h2>
        {stepIngredientLine && (
          <p className="cook-step-ing-inline">{stepIngredientLine}</p>
        )}
        {autoCountdown != null && singleAutoCandidate && (
          <div className="cook-auto-banner" role="status">
            <div className="cook-auto-row">
              <span>
                Iniciando <strong>{singleAutoCandidate.shortLabel}</strong> en {autoCountdown} s
              </span>
              <div className="cook-auto-actions">
                <button
                  type="button"
                  className="cook-auto-now"
                  onClick={() => launchDetectedTimer(0)}
                >
                  Ya
                </button>
                <button
                  type="button"
                  className="cook-auto-cancel"
                  onClick={() => cancelAutoCountdown(true)}
                >
                  <X size={13} />
                  Cancelar
                </button>
              </div>
            </div>
            <motion.span
              key={`auto-bar-${step.id}`}
              className="cook-auto-progress"
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: AUTO_COUNTDOWN_SECONDS, ease: 'linear' }}
              aria-hidden
            />
          </div>
        )}

        <div className="cook-step-tools">
          {autoCountdown == null && detected.map((t, idx) => activeTimers.some(
            (timer) => timer.stepId === step.id && timer.label === t.label,
          ) ? null : (
            <Button
              key={`${t.seconds}-${idx}`}
              className="cook-timer-btn"
              disabled={hasWaitingDep}
              onClick={() => launchDetectedTimer(idx)}
            >
              <Timer size={15} />
              {t.shortLabel}
            </Button>
          ))}
        </div>
      </div>

      <div className={`cook-step-nav cook-step-forward ${index === 0 ? "is-first" : ""}`}>
        <Button
          className="cook-btn-back-icon"
          aria-label="Paso anterior"
          title="Paso anterior"
          onClick={onPrev}
          hidden={index === 0}
        >
          <ChevronLeft size={19} />
        </Button>

        <Button
          variant="primary"
          className="cook-btn-nav"
          title={isLast ? 'Terminar' : shortcut?.step.title || 'Siguiente'}
          onClick={() => {
            playCheckSoft();
            triggerHaptic('light');
            if (shortcut && onJumpToParallel) return onJumpToParallel(shortcut.index);
            if (isLast && activeTimers.length && !checkFinish) return finish(step.id);
            if (!isCompleted && !hasWaitingDep && !stepAlreadyRunning) onToggleDone?.(step.id);
            onNext();
          }}
        >
          {shortcut ? `Ir a ${parallelTrack?.label || 'paso ' + (shortcut.index + 1)}`
            : isLast ? 'Terminar'
            : hasWaitingDep || stepAlreadyRunning || isCompleted ? 'Siguiente' : 'Listo'}
          {!isLast && <ChevronRight size={18} />}
        </Button>
      </div>
      <CookStepExtras
        step={step} trackPicker={trackPicker} onSpeakStep={onSpeakStep} isCompleted={isCompleted}
        onToggleDone={onToggleDone} onOpenCustomTimer={onOpenCustomTimer} onOpenSwap={onOpenSwap} onAsk={onAsk}
        parallelSuggestion={showParallelPrompt ? parallelSuggestion : null}
        parallelTrack={parallelTrack} onJumpToParallel={onJumpToParallel}
      />
      </>
      )}
    </motion.div>
  );
}
