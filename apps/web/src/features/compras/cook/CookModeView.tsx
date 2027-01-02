import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, List, Lock, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import {
  ACTIVE_COOK_SESSION_ID,
  computeSmartExtendSeconds,
  cookProgressKey,
  deriveRecipeTracks,
  findParallelSuggestion,
  matchStepTrackId,
  mergeCookCoachMessages,
  remainingTimerMs,
  resolveStepDependencies,
  type CookActiveSwap,
  type CookCoachMessage,
  type CookSession,
  type CookTimer,
  type CookTimerReminder,
  type CookVoiceCommand,
  type PriceBookEntry,
  type ShoppingGroup,
  type StepTimeDelta,
} from '@laifos/core';
import { FocusScope } from '../../../components/ui/FocusScope';
import { useBodyScrollLock } from '../../../components/ui/hooks/useBodyScrollLock';
import { useBackHandler } from '../../../lib/navigation-history';
import { useImmersiveMode } from '../../../lib/immersive-mode';
import { SPRING_GENTLE } from '../../../lib/motion';
import { useSmartWakeLock } from '../../training/hooks/useSmartWakeLock';
import { Button } from '../Controls';
import { clearActiveShoppingScratchpad, writeCookScratchpad } from '../shoppingScratchpad';
import type { Vault } from '../types';
import { CookAskSheet } from './CookAskSheet';
import { CookCoachBanner } from './CookCoachBanner';
import { CookDone, type CookFinishPayload } from './CookDone';
import { CookMise } from './CookMise';
import { CookOverviewSheet } from './CookOverviewSheet';
import { CookStep } from './CookStep';
import { CookSwapSheet } from './CookSwapSheet';
import { CookTimersBar, CustomTimerSheet } from './CookTimersBar';
import { CookTracksBar } from './CookTracksBar';
import { savedScale, scaledRecipe } from './cookScale';
import { useCookCalibration } from './useCookCalibration';
import { useCookLiveSync } from './useCookLiveSync';
import { useCookTimers } from './useCookTimers';
import { buildRecipePrefetchLines, useCookVoice, useStepNarration } from './useCookVoice';
import { useCookVoiceCommands } from './useCookVoiceCommands';
import './cook.css';
import './cookFocus.css';

type CookStage = 'mise' | 'done' | number;
const AUTO_TIMER_KEY = 'laifos:cook-auto-timer';

function loadAutoTimerPref(): boolean {
  try {
    return localStorage.getItem(AUTO_TIMER_KEY) === '1';
  } catch {
    return false;
  }
}

function loadProgress(groupId: string): {
  stage: CookStage;
  timers: CookTimer[];
  completedStepIds: string[];
  coachMessages: CookCoachMessage[];
} {
  try {
    const raw = localStorage.getItem(cookProgressKey(groupId));
    if (!raw) return { stage: 'mise', timers: [], completedStepIds: [], coachMessages: [] };
    const parsed = JSON.parse(raw) as {
      stage?: CookStage;
      timers?: CookTimer[];
      completedStepIds?: string[];
      coachMessages?: CookCoachMessage[];
    };
    return {
      stage:
        parsed.stage === 'mise' || parsed.stage === 'done' || typeof parsed.stage === 'number'
          ? parsed.stage
          : 'mise',
      timers: Array.isArray(parsed.timers) ? parsed.timers : [],
      completedStepIds: Array.isArray(parsed.completedStepIds) ? parsed.completedStepIds : [],
      coachMessages: Array.isArray(parsed.coachMessages) ? parsed.coachMessages : [],
    };
  } catch {
    return { stage: 'mise', timers: [], completedStepIds: [], coachMessages: [] };
  }
}

export function CookModeView({
  group: source,
  book = [],
  scale: requestedScale,
  vault,
  vaultLocked = false,
  initialStage,
  initialTimers,
  initialCompletedStepIds,
  initialMessages,
  onSaveNote,
  onFinishCook,
  onSessionEnded,
  onExit,
}: {
  group: ShoppingGroup;
  book?: PriceBookEntry[];
  scale?: number;
  vault?: Vault;
  vaultLocked?: boolean;
  initialStage?: CookStage;
  initialTimers?: CookTimer[];
  initialCompletedStepIds?: string[];
  initialMessages?: CookCoachMessage[];
  onSaveNote?: (note: string) => Promise<void> | void;
  onFinishCook?: (payload: CookFinishPayload & { scale: number; stepDeltas: StepTimeDelta[] }) => Promise<void> | void;
  onSessionEnded?: () => void;
  onExit: () => void;
}) {
  const [liveSteps, setLiveSteps] = useState<CookSession['adHocSteps']>();
  const adHoc = source.id === ACTIVE_COOK_SESSION_ID;
  const original = useMemo(() => adHoc && liveSteps ? { ...source, steps: liveSteps } : source,
    [source, adHoc, liveSteps]);
  const [scale, setScale] = useState(() => requestedScale ?? savedScale(original.id));
  const [activeSwaps, setActiveSwaps] = useState<CookActiveSwap[]>([]);
  const group = useMemo(() => scaledRecipe(original, scale, activeSwaps), [original, scale, activeSwaps]);
  const calibration = useCookCalibration(original);
  const steps = group.steps ?? [];
  const tracks = useMemo(() => deriveRecipeTracks(group), [group]);
  const [saved] = useState(() => loadProgress(group.id));

  const [stage, setStage] = useState<CookStage>(() => {
    const candidate = initialStage ?? saved.stage;
    if (candidate === 'mise' && !group.items.length && steps.length) return 0;
    return typeof candidate === 'number' && candidate >= 0 && candidate < steps.length
      ? candidate
      : candidate === 'done'
        ? 'done'
        : 'mise';
  });
  const [completedStepIds, setCompletedStepIds] = useState<string[]>(
    () => initialCompletedStepIds ?? saved.completedStepIds,
  );
  const [coachMessages, setCoachMessages] = useState<CookCoachMessage[]>(
    () => initialMessages ?? saved.coachMessages,
  );
  const positions = useRef(new Map<string, string>());
  const [direction, setDirection] = useState(1);
  const [showOverview, setShowOverview] = useState(false);
  const [showAsk, setShowAsk] = useState(false);
  const [askInitialQuestion, setAskInitialQuestion] = useState('');
  const [showSwap, setShowSwap] = useState(false);
  const [showCustomTimer, setShowCustomTimer] = useState(false);
  const [autoStartTimers, setAutoStartTimers] = useState<boolean>(loadAutoTimerPref);
  const spokenIdsRef = useRef<Set<string>>(new Set());
  const didFinishRef = useRef(false);
  const onSessionEndedRef = useRef(onSessionEnded);
  onSessionEndedRef.current = onSessionEnded;

  const activeStep = typeof stage === 'number' ? steps[stage] : undefined;
  const activeTrack = matchStepTrackId(activeStep?.track, tracks);
  useEffect(() => {
    if (activeTrack && activeStep) positions.current.set(activeTrack, activeStep.id);
  }, [activeTrack, activeStep?.id]);
  const voice = useCookVoice({ active: stage !== 'done', locked: vaultLocked });

  const pushLocalCoachMessage = useCallback(
    (msg: Omit<CookCoachMessage, 'id' | 'createdAt'>, priority: 'critical' | 'normal' = 'normal') => {
      const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const entry: CookCoachMessage = {
        ...msg,
        id,
        createdAt: new Date().toISOString(),
      };
      setCoachMessages((prev) => [...prev, entry].slice(-30));
      if (msg.speak !== false) {
        spokenIdsRef.current.add(id);
        voice.speak(msg.text, { priority, source: msg.source === 'timer' ? 'timer' : 'coach' });
      }
    },
    [voice],
  );

  const handleReminderTriggered = useCallback(
    (timer: CookTimer, reminder: CookTimerReminder) => {
      pushLocalCoachMessage({
        text: `${timer.label}: ${reminder.message}`,
        tone: 'warning',
        speak: reminder.speak ?? true,
        source: 'timer',
      });
    },
    [pushLocalCoachMessage],
  );

  const handleTimerFinished = useCallback(
    (timer: CookTimer, timers: readonly CookTimer[], now: number) => {
      const stepForTimer = timer.stepId ? steps.find((s) => s.id === timer.stepId) : undefined;
      const hasNextRound = Boolean(
        timer.roundTotal && timer.roundCurrent && timer.roundCurrent < timer.roundTotal,
      );
      const unlocked =
        !hasNextRound && timer.stepId
          ? steps.find((s) => s.dependsOn?.includes(timer.stepId!) && !completedStepIds.includes(s.id)
              && !timers.some((t) => t.stepId === s.id)
              && resolveStepDependencies(s, steps, completedStepIds, timers, now).ready)
          : undefined;
      const station = tracks.find((t) => t.id === matchStepTrackId(stepForTimer?.track, tracks));
      const prefix = station ? `${station.label}. ` : '';
      const smartExtraSec = computeSmartExtendSeconds(timer);

      if (hasNextRound) {
        const nextNum = (timer.roundCurrent ?? 1) + 1;
        const rLabel = timer.roundLabel ?? 'Lado';
        pushLocalCoachMessage(
          {
            text: `${prefix || timer.label + '. '}Revisa el ${rLabel.toLowerCase()} ${timer.roundCurrent}.`,
            tone: 'urgent',
            speak: true,
            source: 'timer',
            actionTimerSeconds: Math.round((timer.totalMs ?? 60_000) / 1000),
            actionTimerLabel: `${rLabel} ${nextNum}`,
            actionExtendTimerId: `round:${timer.id}`,
          },
          'critical',
        );
        return;
      }

      const cue = stepForTimer?.visualCue ?? 'Revisa el punto.';
      const subject = stepForTimer?.track && station ? station.label : timer.label;

      pushLocalCoachMessage(
        {
          text: `${subject}. Terminó el tiempo. ${cue}`,
          tone: 'urgent',
          speak: true,
          source: 'timer',
          actionTimerSeconds: smartExtraSec,
          actionExtendTimerId: timer.id,
          ...(unlocked ? { actionStepId: unlocked.id } : {}),
        },
        'critical',
      );
    },
    [steps, tracks, completedStepIds, pushLocalCoachMessage],
  );

  const timerState = useCookTimers(initialTimers ?? saved.timers, {
    onReminderTriggered: handleReminderTriggered,
    onTimerFinished: handleTimerFinished,
  });

  // 1:1 live bidirectional sync with Gemini Live / MCP
  const handleRemoteSession = useCallback(
    (remote: CookSession) => {
      if ((remote.groupId ?? ACTIVE_COOK_SESSION_ID) !== group.id) return;
      if (!remote.groupId && remote.adHocSteps) setLiveSteps(remote.adHocSteps);
      timerState.replaceTimers(remote.timers);
      setCompletedStepIds(remote.completedStepIds);
      if (remote.activeStepId) {
        const idx = (remote.adHocSteps ?? steps).findIndex((s) => s.id === remote.activeStepId);
        if (idx >= 0) setStage(idx);
      }
      if (remote.autoStartTimers !== undefined) setAutoStartTimers(remote.autoStartTimers);
      if (remote.voiceEnabled !== undefined) voice.setVoiceEnabled(remote.voiceEnabled);
      if (remote.activeSwaps) setActiveSwaps(remote.activeSwaps);
      setCoachMessages((prev) => {
        const merged = mergeCookCoachMessages(prev, remote.coachMessages);
        for (const m of merged) {
          if (!m.dismissedAt && m.source === 'gemini' && m.speak !== false && !spokenIdsRef.current.has(m.id)) {
            spokenIdsRef.current.add(m.id);
            voice.speak(m.text, { priority: m.tone === 'urgent' ? 'critical' : 'normal' });
          }
        }
        return merged;
      });
    },
    [group.id, steps, timerState, voice],
  );

  const handleRemoteFinished = useCallback(() => {
    didFinishRef.current = true;
    timerState.resetAll();
    voice.stop();
    clearActiveShoppingScratchpad();
    try {
      localStorage.removeItem(cookProgressKey(group.id));
    } catch {
      // ignore
    }
    setStage('done');
    onSessionEndedRef.current?.();
  }, [group.id, timerState, voice]);

  const liveSync = useCookLiveSync({
    vault,
    vaultLocked,
    enabled: stage !== 'done',
    onRemoteSession: handleRemoteSession,
    onRemoteFinished: handleRemoteFinished,
  });

  useSmartWakeLock({
    autoWake: true,
    manualLock: false,
    backgroundAlertAtMs: timerState.nextRunningEndsAt,
    alertTitle: group.name,
    alertBody: timerState.timers.find((t) => t.endsAt === timerState.nextRunningEndsAt)?.label ?? 'Revisa la cocina.',
  });
  useImmersiveMode(true, 'cook-mode');
  useBodyScrollLock(true);
  useBackHandler(true, () => {
    if (showCustomTimer) setShowCustomTimer(false);
    else if (showSwap) setShowSwap(false);
    else if (showAsk) {
      setShowAsk(false);
      setAskInitialQuestion('');
    }
    else if (showOverview) setShowOverview(false);
    else handleExit();
  });

  // Persist local progress, E2EE Split-Lock scratchpad, and 1:1 live cloud session
  useEffect(() => {
    if (stage === 'done') {
      if (didFinishRef.current) return;
      didFinishRef.current = true;
      voice.stop();
      timerState.resetAll();
      setCoachMessages([]);
      try {
        localStorage.removeItem(cookProgressKey(group.id));
      } catch {
        // ignore
      }
      clearActiveShoppingScratchpad();
      onSessionEndedRef.current?.();
      void liveSync.finishSession({
        ...(adHoc ? { adHocSteps: original.steps, adHocItems: original.items } : { groupId: group.id }),
        recipeName: group.name,
        scale,
        completedStepIds,
        coachMessages: [],
        voiceEnabled: voice.voiceEnabled,
        autoStartTimers,
      });
      return;
    }
    didFinishRef.current = false;

    try {
      localStorage.setItem(
        cookProgressKey(group.id),
        JSON.stringify({ stage, scale, timers: timerState.timers, completedStepIds, coachMessages }),
      );
    } catch {
      // ignore
    }

    writeCookScratchpad({
      group: source,
      book,
      scale,
      stage,
      completedStepIds,
      timers: timerState.timers,
      coachMessages,
      activeSwaps,
      autoStartTimers,
    });

    const activeStepIds = timerState.timers
      .filter((t) => t.stepId && t.pausedRemainingMs == null)
      .map((t) => t.stepId!);

    liveSync.publishSession({
      id: ACTIVE_COOK_SESSION_ID,
      ...(adHoc ? { adHocSteps: original.steps, adHocItems: original.items } : { groupId: group.id }),
      recipeName: group.name,
      scale,
      status: 'active',
      activeStepId: activeStep?.id,
      activeTrack: activeTrack ?? undefined,
      completedStepIds,
      activeStepIds,
      timers: timerState.timers,
      coachMessages,
      tracks: tracks.length ? tracks : undefined,
      equipment: group.equipment,
      activeSwaps: activeSwaps.length ? activeSwaps : undefined,
      voiceEnabled: voice.voiceEnabled,
      autoStartTimers,
    });
  }, [
    original,
    group,
    book,
    stage,
    scale,
    activeStep?.id,
    activeTrack,
    completedStepIds,
    timerState.timers,
    coachMessages,
    activeSwaps,
    tracks,
    voice.voiceEnabled,
    autoStartTimers,
    liveSync.publishSession,
    liveSync.finishSession,
  ]);

  const unreadMessages = useMemo(
    () => coachMessages.filter((m) => !m.dismissedAt),
    [coachMessages],
  );
  const visibleMessages = unreadMessages.filter((m) =>
    m.source !== 'timer' || (!m.actionExtendTimerId && timerState.now - Date.parse(m.createdAt) < 20_000),
  );
  const topCoachMessage = visibleMessages.at(-1);

  const activeStepTrack = useMemo(() => {
    if (!activeStep?.track || tracks.length === 0) return undefined;
    const tid = matchStepTrackId(activeStep.track, tracks);
    return tracks.find((t) => t.id === tid);
  }, [activeStep?.track, tracks]);

  const dependencyStatus = useMemo(() => {
    if (!activeStep) return undefined;
    return resolveStepDependencies(activeStep, steps, completedStepIds, timerState.timers, timerState.now);
  }, [activeStep, steps, completedStepIds, timerState.timers, timerState.now]);

  const recipePrefetchLines = useMemo(() => {
    if (vaultLocked || stage === 'done') return [];
    const startIdx = stage === 'mise' ? 0 : stage + 1;
    return buildRecipePrefetchLines(steps, startIdx);
  }, [vaultLocked, stage, steps]);

  useStepNarration(
    voice,
    vaultLocked ? undefined : activeStep,
    dependencyStatus,
    recipePrefetchLines,
  );

  const parallelSuggestion = useMemo(() => {
    if (!activeStep) return null;
    return findParallelSuggestion(steps, activeStep, completedStepIds, timerState.timers, timerState.now);
  }, [activeStep, steps, completedStepIds, timerState.timers, timerState.now]);

  const parallelTrack = useMemo(() => {
    const raw = parallelSuggestion?.step.track;
    if (!raw) return undefined;
    const tid = matchStepTrackId(raw, tracks);
    return tracks.find((t) => t.id === tid);
  }, [parallelSuggestion, tracks]);

  const progress =
    stage === 'mise'
      ? 0
      : stage === 'done'
        ? 1
        : steps.length
          ? Math.max((stage + 1) / steps.length, completedStepIds.length / steps.length)
          : 1;

  function jumpToStep(nextIndex: number) {
    if (nextIndex < 0 || nextIndex >= steps.length) return;
    setDirection(typeof stage === 'number' && nextIndex < stage ? -1 : 1);
    setStage(nextIndex);
  }

  function handleSelectTrack(trackId: string | null) {
    if (!trackId || activeTrack === trackId) return;
    const last = positions.current.get(trackId);
    const previous = steps.findIndex((s) => s.id === last && !completedStepIds.includes(s.id));
    if (previous >= 0) return jumpToStep(previous);
    const doneSet = new Set(completedStepIds);
    const firstPending = steps.findIndex(
      (s) => matchStepTrackId(s.track, tracks) === trackId && !doneSet.has(s.id),
    );
    const firstAny = steps.findIndex((s) => matchStepTrackId(s.track, tracks) === trackId);
    const target = firstPending >= 0 ? firstPending : firstAny;
    if (target >= 0) jumpToStep(target);
  }

  function toggleStepDone(stepId: string) {
    setCompletedStepIds((prev) =>
      prev.includes(stepId) ? prev.filter((id) => id !== stepId) : [...prev, stepId],
    );
  }

  function markStepDone(stepId: string) {
    setCompletedStepIds((prev) => (prev.includes(stepId) ? prev : [...prev, stepId]));
    // Clear any running/finished timers belonging to the step just confirmed as done
    for (const t of timerState.timers) {
      if (t.stepId === stepId) timerState.remove(t.id);
    }
    const nowIso = new Date().toISOString();
    setCoachMessages((prev) =>
      prev.map((m) =>
        timerState.timers.some(
          (t) =>
            t.stepId === stepId &&
            (m.actionExtendTimerId === t.id || m.actionExtendTimerId === `round:${t.id}`),
        )
          ? { ...m, dismissedAt: m.dismissedAt ?? nowIso }
          : m,
      ),
    );
  }

  const startStepTimer = useCallback(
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
      // Avoid creating duplicate active timers for the exact same step & label
      if (
        stepId &&
        timerState.timers.some(
          (t) =>
            t.stepId === stepId &&
            t.label === label &&
            (t.pausedRemainingMs != null || remainingTimerMs(t, Date.now()) > 0),
        )
      ) {
        return;
      }
      timerState.startTimerSeconds(label, seconds, stepId, extra);
    },
    [timerState],
  );

  function jumpToStepId(stepId: string) {
    const idx = steps.findIndex((s) => s.id === stepId);
    if (idx >= 0) jumpToStep(idx);
  }

  const handleVoiceCommand = useCallback(
    (cmd: CookVoiceCommand) => {
      if (cmd.type === 'next') {
        if (stage === 'mise') setStage(steps.length > 0 ? 0 : 'done');
        else if (typeof stage === 'number') {
          setDirection(1);
          setStage(stage + 1 >= steps.length ? 'done' : stage + 1);
        }
      } else if (cmd.type === 'prev' && typeof stage === 'number' && stage > 0) {
        setDirection(-1);
        setStage(stage - 1);
      } else if (cmd.type === 'repeat' && activeStep) {
        voice.speak(activeStep.text, { force: true });
      } else if (cmd.type === 'toggle_timer' && timerState.soonest) {
        timerState.toggle(timerState.soonest.id);
      } else if (cmd.type === 'extend_timer' && timerState.soonest) {
        const delta = cmd.seconds ?? computeSmartExtendSeconds(timerState.soonest);
        calibration.recordTimerExtend(timerState.soonest, delta);
        timerState.extend(timerState.soonest.id, delta);
      }
    },
    [stage, steps.length, activeStep, voice, timerState, calibration],
  );

  const voiceCommands = useCookVoiceCommands({
    active: stage !== 'done' && !vaultLocked,
    speaking: voice.speaking,
    onCommand: handleVoiceCommand,
  });

  function handleCoachActionTimer(msg: CookCoachMessage) {
    if (!msg.actionTimerSeconds) return;
    if (msg.actionExtendTimerId?.startsWith('round:')) {
      const targetId = msg.actionExtendTimerId.slice('round:'.length);
      timerState.advanceRound(targetId);
    } else if (msg.actionExtendTimerId && timerState.timers.some((t) => t.id === msg.actionExtendTimerId)) {
      const target = timerState.timers.find((t) => t.id === msg.actionExtendTimerId);
      calibration.recordTimerExtend(target, msg.actionTimerSeconds);
      timerState.extend(msg.actionExtendTimerId, msg.actionTimerSeconds);
    } else {
      timerState.startTimerSeconds(
        msg.actionTimerLabel || activeStep?.title?.trim() || 'Extra',
        msg.actionTimerSeconds,
        activeStep?.id,
        { track: activeStepTrack?.id },
      );
    }
    dismissCoachMessage(msg.id);
  }

  function dismissCoachMessage(id: string) {
    const nowIso = new Date().toISOString();
    setCoachMessages((prev) => prev.map((m) => (m.id === id ? { ...m, dismissedAt: nowIso } : m)));
  }

  function handleToggleAuto() {
    setAutoStartTimers((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(AUTO_TIMER_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }

  function clearTimerNotice(id: string) {
    for (const msg of unreadMessages) {
      if (msg.actionExtendTimerId === id || msg.actionExtendTimerId === `round:${id}`) dismissCoachMessage(msg.id);
    }
  }

  function handleRemoveTimer(id: string) {
    const target = timerState.timers.find((t) => t.id === id);
    const wasFinished = Boolean(
      target && target.pausedRemainingMs == null && remainingTimerMs(target, timerState.now) === 0,
    );
    timerState.remove(id);
    if (wasFinished && target?.stepId &&
      (target.roundCurrent ?? 1) >= (target.roundTotal ?? 1) &&
      !timerState.timers.some((t) => t.id !== id && t.stepId === target.stepId)) {
      markStepDone(target.stepId);
    }
    clearTimerNotice(id);
  }

  function handleExit() {
    voice.stop();
    clearActiveShoppingScratchpad();
    const hasRunningTimers = timerState.timers.some(
      (t) => t.pausedRemainingMs == null && remainingTimerMs(t, Date.now()) > 0,
    );
    if (stage === 'done' || !hasRunningTimers) {
      didFinishRef.current = true;
      timerState.resetAll();
      try {
        localStorage.removeItem(cookProgressKey(group.id));
      } catch {
        // ignore
      }
      onSessionEndedRef.current?.();
      void liveSync.finishSession({
        ...(adHoc ? { adHocSteps: original.steps, adHocItems: original.items } : { groupId: group.id }),
        recipeName: group.name,
        scale,
        completedStepIds,
        coachMessages: [],
        voiceEnabled: voice.voiceEnabled,
        autoStartTimers,
      });
    }
    onExit();
  }

  return (
    <FocusScope onClose={handleExit}>
      <div className="cook-overlay" role="dialog" aria-modal="true" aria-label={`Modo cocina: ${group.name}`}>
        {stage !== 'done' && <header className="cook-topbar">
          <Button className="cook-back" aria-label={vaultLocked ? 'Desbloquear' : 'Salir'} onClick={handleExit}>
            <ArrowLeft size={20} />
            {vaultLocked && 'Desbloquear'}
          </Button>

          <div className="cook-progress-wrap">
            <span className="cook-progress-label">
              {vaultLocked && <Lock size={11} className="cook-lock-icon" aria-hidden />}
              {!vaultLocked && liveSync.liveStatus !== 'local' && (
                <span
                  key={liveSync.syncPulse}
                  className={`cook-live-dot ${liveSync.liveStatus === 'syncing' ? 'is-syncing' : ''}`}
                  title="Sincronización 1:1 activa con Gemini"
                  aria-hidden
                />
              )}
              {stage === 'mise'
                ? 'Preparar'
                : `${stage + 1} / ${steps.length}`}
            </span>
            <div className="cook-progress-track" aria-hidden>
              <motion.div
                className="cook-progress-fill"
                animate={{ scaleX: progress }}
                transition={SPRING_GENTLE}
              />
            </div>
          </div>

          <div className="cook-top-actions">
            {voiceCommands.supported && !vaultLocked && (
              <button
                type="button"
                className={`cook-voice-btn ${voiceCommands.listening ? 'is-on' : ''}`}
                aria-pressed={voiceCommands.listening}
                aria-label={voiceCommands.listening ? 'Desactivar comandos por voz' : 'Activar comandos por voz'}
                title={voiceCommands.listening ? 'Escuchando comandos ("siguiente", "pausa")' : 'Comandos por voz'}
                onClick={voiceCommands.toggleListening}
              >
                {voiceCommands.listening ? <Mic size={19} /> : <MicOff size={19} />}
              </button>
            )}
            <button
              type="button"
              className={`cook-voice-btn ${voice.voiceEnabled ? 'is-on' : ''} ${voice.speaking ? 'is-speaking' : ''}`}
              aria-pressed={voice.voiceEnabled}
              aria-label={voice.voiceEnabled ? 'Silenciar voz de cocina' : 'Activar voz de cocina'}
              title={voice.voiceEnabled ? `Voz activa (${voice.engineLabel})` : 'Activar avisos por voz'}
              onClick={voice.toggleVoice}
            >
              {voice.voiceEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}
            </button>
            <Button className="cook-ingredients-btn" aria-label="Ingredientes y pasos" onClick={() => setShowOverview(true)}>
              <List size={20} />

            </Button>
          </div>
        </header>}

        {stage !== 'done' && (
          <CookTimersBar
            timers={timerState.timers}
            steps={steps}
            tracks={tracks}
            currentStepId={activeStep?.id}
            checkingStepId={dependencyStatus?.waiting[0]?.stepId}
            jump={jumpToStepId}
            now={timerState.now}
            onToggle={timerState.toggle}
            onExtend={(id, delta) => {
              const target = timerState.timers.find((t) => t.id === id);
              calibration.recordTimerExtend(target, delta);
              timerState.extend(id, delta);
              clearTimerNotice(id);
            }}
            onRestart={(id) => {
              timerState.restart(id);
              clearTimerNotice(id);
            }}
            onAdvanceRound={(id) => {
              timerState.advanceRound(id);
              clearTimerNotice(id);
            }}
            onRemove={handleRemoveTimer}
            onAddNew={() => setShowCustomTimer(true)}
          />
        )}

        {stage !== 'done' && (
          <CookCoachBanner
            message={topCoachMessage}
            queueCount={visibleMessages.length}
            speaking={voice.speaking}
            onReplay={(text) => voice.speak(text, { force: true })}
            onActionTimer={handleCoachActionTimer}
            onActionStep={(stepId, msgId) => {
              jumpToStepId(stepId);
              dismissCoachMessage(msgId);
            }}
            onDismiss={dismissCoachMessage}
          />
        )}

        <main className="cook-main">
          {voice.unavailable && voice.voiceEnabled && (
            <small className="cook-voice-note" role="status">No hay voz disponible en este momento.</small>
          )}
          <AnimatePresence mode="popLayout" initial={false}>
            {stage === 'mise' && (
              <motion.div
                key="mise"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
              >
                <CookMise
                  items={group.items}
                  equipment={group.equipment}
                  book={book}
                  activeSwaps={activeSwaps}
                  onStart={() => {
                    setDirection(1);
                    setStage(steps.length > 0 ? 0 : 'done');
                  }}
                />
              </motion.div>
            )}

            {activeStep && (
              <CookStep
                trackPicker={tracks.length >= 2 ? (
                  <CookTracksBar
                    tracks={tracks}
                    steps={steps}
                    completedStepIds={completedStepIds}
                    timers={timerState.timers}
                    now={timerState.now}
                    activeTrack={activeTrack ?? null}
                    onSelectTrack={handleSelectTrack}
                  />
                ) : null}
                step={activeStep}
                index={stage as number}
                total={steps.length}
                direction={direction}
                groupItems={group.items}
                track={activeStepTrack}
                isCompleted={completedStepIds.includes(activeStep.id)}
                dependencyStatus={dependencyStatus}
                parallelSuggestion={parallelSuggestion}
                parallelTrack={parallelTrack}
                activeTimers={timerState.timers}
                activeSwaps={activeSwaps}
                autoStartTimers={autoStartTimers}
                onToggleDone={toggleStepDone}
                onMarkStepDone={markStepDone}
                onJumpToStepId={jumpToStepId}
                onJumpToParallel={jumpToStep}
                onSpeakStep={(text) => voice.speak(text, { force: true })}
                onPrev={() => {
                  setDirection(-1);
                  setStage(Math.max(0, (stage as number) - 1));
                }}
                onNext={() => {
                  setDirection(1);
                  if ((stage as number) + 1 >= steps.length) setStage('done');
                  else setStage((stage as number) + 1);
                }}
                onStartTimerSeconds={startStepTimer}
                onOpenCustomTimer={() => setShowCustomTimer(true)}
                onOpenSwap={group.items.length > 0 ? () => setShowSwap(true) : undefined}
                onAsk={!vaultLocked ? () => setShowAsk(true) : undefined}
              />
            )}

            {stage === 'done' && (
              <motion.div
                key="done"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.25 }}
              >
                <CookDone
                  recipeName={group.name}
                  defaultServings={group.servings}
                  proposals={calibration.getProposals()}
                  onFinish={async (payload) => {
                    const stepDeltas = calibration.getStepDeltas();
                    timerState.resetAll();
                    if (!vaultLocked && onFinishCook) {
                      await onFinishCook({ ...payload, scale, stepDeltas });
                    } else if (payload.note && !vaultLocked && onSaveNote) {
                      await onSaveNote(payload.note);
                    }
                    calibration.resetCalibration();
                    handleExit();
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <AnimatePresence>
          {showOverview && (
            <CookOverviewSheet
              group={group}
              book={book}
              tracks={tracks}
              scale={scale}
              onChangeScale={setScale}
              autoStartTimers={autoStartTimers}
              onToggleAutoStart={handleToggleAuto}
              completedStepIds={completedStepIds}
              currentStepId={activeStep?.id}
              timers={timerState.timers}
              now={timerState.now}
              onJumpToStep={jumpToStep}
              onToggleStepDone={toggleStepDone}
              close={() => setShowOverview(false)}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showCustomTimer && (
            <CustomTimerSheet
              defaultLabel={
                activeStep?.timerLabel?.trim() ||
                activeStep?.title?.trim() ||
                (typeof stage === 'number' ? `Paso ${stage + 1}` : group.name)
              }
              defaultTrack={activeStepTrack?.id}
              onStart={timerState.startTimerSeconds}
              close={() => setShowCustomTimer(false)}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showSwap && (
            <CookSwapSheet
              items={original.items}
              activeSwaps={activeSwaps}
              onApplySwap={(swap) => {
                setActiveSwaps((prev) => [
                  ...prev.filter((s) => s.originalName.toLowerCase() !== swap.originalName.toLowerCase()),
                  swap,
                ]);
              }}
              onRemoveSwap={(originalName) => {
                setActiveSwaps((prev) =>
                  prev.filter((s) => s.originalName.toLowerCase() !== originalName.toLowerCase()),
                );
              }}
              onAskAi={!vaultLocked ? (q) => {
                setAskInitialQuestion(q);
                setShowAsk(true);
              } : undefined}
              close={() => setShowSwap(false)}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showAsk && activeStep && !vaultLocked && (
            <CookAskSheet
              vault={vault}
              group={group}
              step={activeStep}
              timers={timerState.timers}
              completedStepIds={completedStepIds}
              initialQuestion={askInitialQuestion}
              onStartTimerSeconds={timerState.startTimerSeconds}
              onSpeak={(text) => voice.speak(text, { force: true })}
              close={() => {
                setShowAsk(false);
                setAskInitialQuestion('');
              }}
            />
          )}
        </AnimatePresence>
      </div>
    </FocusScope>
  );
}
