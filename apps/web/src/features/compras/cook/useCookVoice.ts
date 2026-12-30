import { useCallback, useEffect, useRef, useState } from 'react';
import type { RecipeStep, StepDependencyStatus } from '@laifos/core';
import {
  loadCookVoicePrefs,
  saveCookVoicePrefs,
  subscribeCookVoicePrefs,
  type CookVoicePrefs,
} from '../../../lib/voice-engine/cook-voice-prefs';
import { unlockWorkoutAudio } from '../../../lib/voice-engine/pcm-player';
import { useVoiceEngine } from '../../../lib/voice-engine/useVoiceEngine';

export function buildRecipePrefetchLines(steps: readonly RecipeStep[], startIndex = 0): string[] {
  if (!steps.length) return [];
  const start = Math.max(0, Math.min(startIndex, steps.length - 1));
  const seen = new Set<string>();
  const lines: string[] = [];
  const push = (step: RecipeStep | undefined) => {
    const text = step?.text.trim();
    if (!text || seen.has(text)) return;
    seen.add(text);
    lines.push(text);
  };
  for (let i = start; i < steps.length; i += 1) push(steps[i]);
  for (let i = 0; i < start; i += 1) push(steps[i]);
  return lines;
}

type Cue = { text: string; kind: 'step' | 'alert' | 'critical' | 'manual' };

export function useCookVoice(options: { active: boolean; locked?: boolean; initialEnabled?: boolean }) {
  const [prefs, setPrefs] = useState<CookVoicePrefs>(() => {
    const loaded = loadCookVoicePrefs();
    return options.initialEnabled === undefined ? loaded : { ...loaded, enabled: options.initialEnabled };
  });
  const [speaking, setSpeaking] = useState(false);

  const engine = useVoiceEngine({
    active: options.active,
    locked: options.locked,
    mode: 'narration',
  });

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const current = useRef<Cue | null>(null);
  const queue = useRef<Cue[]>([]);

  useEffect(() => {
    return subscribeCookVoicePrefs(() => {
      const next = loadCookVoicePrefs();
      prefsRef.current = next;
      setPrefs(next);
    });
  }, []);

  const stop = useCallback(() => {
    queue.current = [];
    current.current = null;
    engine.stop();
    setSpeaking(false);
  }, [engine.stop]);

  useEffect(() => {
    if (!options.active) stop();
  }, [options.active, stop]);

  const playNext = useCallback(function playNext() {
    if (current.current) return;
    const cue = queue.current.shift();
    if (!cue) {
      setSpeaking(false);
      return;
    }
    const rt = engine.runtimeRef.current;
    if (!rt) {
      setSpeaking(false);
      return;
    }
    current.current = cue;
    void rt
      .speak(cue.text, {
        volume: prefsRef.current.volume,
        onStart: () => {
          if (current.current !== cue) return;
          engine.clearUnavailable();
          setSpeaking(true);
        },
      })
      .finally(() => {
        if (current.current !== cue) return;
        current.current = null;
        playNext();
      });
  }, [engine.runtimeRef, engine.clearUnavailable]);

  const setVoiceEnabled = useCallback(
    (next: boolean) => {
      if (next) unlockWorkoutAudio();
      const updated: CookVoicePrefs = { ...prefsRef.current, enabled: next };
      prefsRef.current = updated;
      setPrefs(updated);
      saveCookVoicePrefs(updated);
      if (!next) stop();
    },
    [stop],
  );

  const toggleVoice = useCallback(() => {
    setVoiceEnabled(!prefsRef.current.enabled);
  }, [setVoiceEnabled]);

  const speak = useCallback(
    (
      line: string,
      opts?: {
        priority?: 'critical' | 'normal';
        force?: boolean;
        instruction?: boolean;
        source?: 'timer' | 'coach';
      },
    ) => {
      const text = line.trim();
      if (!text) return;
      const p = prefsRef.current;
      if (!opts?.force) {
        if (!p.enabled) return;
        if (opts?.instruction && !p.narrateSteps) return;
        if (opts?.source === 'timer' && !p.timerAlerts) return;
      }
      if (opts?.force) unlockWorkoutAudio();
      const kind = opts?.instruction
        ? 'step'
        : opts?.force
          ? 'manual'
          : opts?.priority === 'critical'
            ? 'critical'
            : 'alert';
      // Preserve simultaneous alerts. Only replace narration that has become stale.
      if (kind !== 'alert') {
        queue.current = queue.current.filter((c) => c.kind !== 'step' && c.kind !== 'manual');
        if (current.current?.kind === 'step' || current.current?.kind === 'manual') {
          current.current = null;
          engine.interrupt();
        }
      }
      queue.current.push({ text, kind });
      playNext();
    },
    [engine.interrupt, playNext],
  );

  const prefetch = useCallback(
    (lines: readonly string[]) => {
      const p = prefsRef.current;
      if (!p.enabled || !p.narrateSteps || !p.prefetchNextStep) return;
      engine.runtimeRef.current?.prefetch(lines);
    },
    [engine.runtimeRef],
  );

  return {
    unavailable: engine.unavailable,
    voiceEnabled: prefs.enabled,
    setVoiceEnabled,
    toggleVoice,
    speaking,
    engineLabel: engine.engineLabel,
    speak,
    prefetch,
    stop,
  };
}

export function useStepNarration(
  { voiceEnabled, speak, prefetch }: ReturnType<typeof useCookVoice>,
  step?: RecipeStep,
  status?: StepDependencyStatus,
  prefetchLines?: readonly string[],
) {
  const waiting = status?.waiting[0];
  const instruction = waiting
    ? waiting.visualCue?.trim() || `Revisa el paso anterior. ${waiting.label}.`
    : step?.text.trim();

  useEffect(() => {
    if (!voiceEnabled || !instruction) return;
    // Ignore transient steps while swiping through the recipe.
    const id = window.setTimeout(() => speak(instruction, { instruction: true }), 180);
    return () => window.clearTimeout(id);
  }, [step?.id, instruction, voiceEnabled, speak]);

  const prefetchKey = (prefetchLines ?? []).join('\n');
  useEffect(() => {
    if (!voiceEnabled || !prefetchKey) return;
    // Warm up the recipe steps quietly in RAM + encrypted IDB cache once the user settles.
    const id = window.setTimeout(() => prefetch(prefetchLines!), 450);
    return () => window.clearTimeout(id);
  }, [prefetchKey, voiceEnabled, prefetch]);
}
