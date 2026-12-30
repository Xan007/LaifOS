import { useCallback, useEffect, useRef, useState } from 'react';
import { recipients } from '../chat/chatConsent';
import { useVault } from '../vault/VaultContext';
import { useOptionalVaultVoiceConfig } from '../vault/VaultVoiceContext';
import { resolveVoiceWorkerBase } from '../../lib/voice-engine/providers';
import { createWorkoutVoiceRuntime, type WorkoutVoiceRuntime } from '../../lib/voice-engine/workout-voice-runtime';
import {
  fallbackBlockLines,
  generateBlockCoachScript,
  resolveBlockCheckpoint,
  type BlockCheckpoint,
  type BlockCoachScript,
} from './blockCoach';

export type BlockVoiceMode = 'ai' | 'local' | 'off';

export function useBlockVoiceCoach({
  active,
  paused,
  done,
  title,
  minutes,
  elapsedSec,
  totalSec,
  voiceMode,
  startedAt,
}: {
  active: boolean;
  paused: boolean;
  done: boolean;
  title: string;
  minutes: number;
  elapsedSec: number;
  totalSec: number;
  voiceMode: BlockVoiceMode;
  startedAt?: number;
}) {
  const { settings } = useVault();
  const vaultVoice = useOptionalVaultVoiceConfig();
  const [muted, setMuted] = useState(voiceMode === 'off');
  const [speaking, setSpeaking] = useState(false);
  const [engineLabel, setEngineLabel] = useState('Voz del dispositivo');
  const [caption, setCaption] = useState('');

  const runtimeRef = useRef<WorkoutVoiceRuntime | null>(null);
  const scriptRef = useRef<BlockCoachScript>(fallbackBlockLines(title, minutes));
  const firedRef = useRef<Set<BlockCheckpoint>>(new Set());
  const nudgeIdxRef = useRef(0);
  const speakTimerRef = useRef<number | null>(null);
  const startTimerRef = useRef<number | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const stop = useCallback(() => {
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    setSpeaking(false);
    runtimeRef.current?.stop();
  }, []);

  const speakLine = useCallback(
    (line: string, priority: 'critical' | 'normal' = 'normal') => {
      const clean = line.trim();
      if (!clean) return;
      setCaption(clean);
      if (mutedRef.current) return;
      const rt = runtimeRef.current;
      if (!rt) return;
      setSpeaking(true);
      if (speakTimerRef.current !== null) window.clearTimeout(speakTimerRef.current);
      const estMs = Math.min(6500, Math.max(1800, clean.length * 68));
      speakTimerRef.current = window.setTimeout(() => setSpeaking(false), estMs);
      void rt.speak(clean, {
        allowCloudDynamic: true,
        priority,
        volume: 0.95,
      });
    },
    [],
  );

  // Sync voice runtime lifecycle with active block.
  useEffect(() => {
    if (!active) return;
    const rt = createWorkoutVoiceRuntime({
      voiceSettings: vaultVoice?.voiceSettings,
      geminiApiKey: vaultVoice?.geminiApiKey,
      geminiApiKeys: vaultVoice?.geminiApiKeys,
      workerBase: resolveVoiceWorkerBase({ voiceWorkerUrl: vaultVoice?.voiceSettings?.workerUrl }),
      liveTimeoutMs: 4500,
      onActiveEngineChange: setEngineLabel,
    });
    runtimeRef.current = rt;
    setEngineLabel(rt.getEngineLabel());
    return () => {
      if (speakTimerRef.current !== null) {
        window.clearTimeout(speakTimerRef.current);
        speakTimerRef.current = null;
      }
      if (startTimerRef.current !== null) {
        window.clearTimeout(startTimerRef.current);
        startTimerRef.current = null;
      }
      rt.dispose(false);
      runtimeRef.current = null;
    };
  }, [active, vaultVoice?.voiceSettings, vaultVoice?.geminiApiKey, vaultVoice?.geminiApiKeys]);

  // Reset script, fired checkpoints, and generate optional AI script on each new block start.
  useEffect(() => {
    if (!active || !startedAt) return;
    firedRef.current = new Set();
    nudgeIdxRef.current = 0;
    scriptRef.current = fallbackBlockLines(title, minutes);
    const shouldMute = voiceMode === 'off';
    setMuted(shouldMute);
    mutedRef.current = shouldMute;

    if (shouldMute) {
      setCaption(scriptRef.current.start);
      return;
    }

    const canUseAi = voiceMode === 'ai' && recipients(settings).length > 0;
    if (!canUseAi) {
      firedRef.current.add('start');
      speakLine(scriptRef.current.start);
      return;
    }

    const abort = new AbortController();
    let startSpoken = false;
    const triggerStart = () => {
      if (startSpoken || abort.signal.aborted || firedRef.current.has('start')) return;
      startSpoken = true;
      firedRef.current.add('start');
      speakLine(scriptRef.current.start);
    };

    // Wait briefly so the very first line can be personalized by AI without feeling dead.
    startTimerRef.current = window.setTimeout(triggerStart, 1600);

    void generateBlockCoachScript(settings, title, minutes, abort.signal).then((generated) => {
      if (abort.signal.aborted || !generated) return;
      scriptRef.current = generated;
      if (!startSpoken) {
        if (startTimerRef.current !== null) {
          window.clearTimeout(startTimerRef.current);
          startTimerRef.current = null;
        }
        triggerStart();
      }
    });

    return () => {
      abort.abort();
      if (startTimerRef.current !== null) {
        window.clearTimeout(startTimerRef.current);
        startTimerRef.current = null;
      }
    };
    // Re-run only when a new block starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, startedAt]);

  // Trigger checkpoint speech during the active block.
  useEffect(() => {
    if (!active || paused) return;
    const checkpoint: BlockCheckpoint | null = done ? 'done' : resolveBlockCheckpoint(elapsedSec, totalSec);
    if (!checkpoint || checkpoint === 'start' || firedRef.current.has(checkpoint)) return;
    firedRef.current.add(checkpoint);
    speakLine(scriptRef.current[checkpoint], checkpoint === 'done' ? 'critical' : 'normal');
  }, [active, paused, done, elapsedSec, totalSec, speakLine]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      if (next) stop();
      return next;
    });
  }, [stop]);

  const speakNudge = useCallback(() => {
    const nudges = scriptRef.current.nudges;
    if (!nudges.length) return;
    const line = nudges[nudgeIdxRef.current % nudges.length]!;
    nudgeIdxRef.current += 1;
    if (mutedRef.current) {
      setMuted(false);
      mutedRef.current = false;
    }
    speakLine(line, 'normal');
  }, [speakLine]);

  return { muted, toggleMute, speaking, caption, engineLabel, speakNudge, stop };
}
