import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveProviderApiKeys } from '@laifos/core';
import { recipients } from '../../chat/chatConsent';
import { useOptionalVault } from '../../vault/vaultAccess';
import { blockPrompt, commentMarks, generateComments, type ExerciseBlock } from '../../../lib/voice-engine/live-comments';
import { orderedPrepTargets } from '../../../lib/voice-engine/prep-targets';
import { resolveVoiceWorkerBase } from '../../../lib/voice-engine/providers';
import type { WorkoutVoiceCoachApi } from './useWorkoutVoiceCoach';

export interface LiveCommentControl {
  plan: string[];
  route: string;
  voices: string;
  style?: string;
  active: boolean;
  status: string;
  activate: (cloud: boolean) => void;
  disable: () => void;
}

type Coach = Pick<WorkoutVoiceCoachApi, 'prefs' | 'announceComment' | 'prepareComments' | 'announceCheer' | 'stop'>;

export function useLiveComments(coach: Coach, plan: string[], block: ExerciseBlock | undefined,
  remainingMs: number | null, paused: boolean, locked = false): LiveCommentControl | undefined {
  const vault = useOptionalVault();
  const settings = !locked && vault?.status === 'unlocked' ? vault.settings : undefined;
  const route = useMemo(() => settings ? recipients(settings).map(r =>
    r.provider + ' (' + r.model + ')' + (r.viaWorker ? ' vía Worker' : '') + (r.endpoint ? ' ' + r.endpoint : '')
  ).join(' → ') : '', [settings]);
  const targets = useMemo(() => {
    if (!settings?.voice) return [];
    const gemini = settings.aiProviders?.gemini;
    return orderedPrepTargets(settings.voice, resolveProviderApiKeys(gemini?.apiKey, gemini?.apiKeys),
      resolveVoiceWorkerBase({ voiceWorkerUrl: settings.voice.workerUrl }));
  }, [settings]);
  const voices = targets.map(target => target.providerLabel).join(' → ');
  const [grant, setGrant] = useState<{ settings: typeof settings; approved: Set<string>; cloud: boolean }>();
  const [status, setStatus] = useState('');
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  const usedLines = useRef(new Set<string>());
  const prefetchedBlocks = useRef(new Map<string, string[]>());
  const ready = useRef(new Map<number, string>());
  const spoken = useRef(new Set<number>());
  const enabled = settings && coach.prefs.mode === 'voice' && !coach.prefs.minimal && coach.prefs.volume > 0;
  const active = Boolean(enabled && grant && grant.settings === settings);
  const content = block ? blockPrompt(block) : '';
  const approved = active && grant?.approved.has(content);
  const duration = block?.segundos ?? 0;
  const seconds = remainingMs === null ? null : Math.ceil(remainingMs / 1000);
  const marks = useMemo(() => commentMarks(duration), [duration]);
  const last = marks.at(-1);
  // Preparation keeps running even if the screen dims or the user switches apps briefly.
  const canPrepare = Boolean(approved && !paused && last !== undefined && (seconds === null || seconds >= last));
  const eligible = canPrepare && visible;

  useEffect(() => {
    if (!active) setGrant(undefined);
  }, [active]);
  useEffect(() => {
    if (!active) return;
    const onVisibility = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [active]);

  useEffect(() => {
    prefetchedBlocks.current.clear();
  }, [grant]);

  useEffect(() => {
    spoken.current.clear();
    ready.current.clear();
    setStatus('');
  }, [content, grant]);

  useEffect(() => {
    if (!canPrepare || !settings || !grant) return;
    const controller = new AbortController();
    if (seconds !== null && last !== undefined && seconds <= last) return;
    const { signal } = controller;
    const deadline = window.setTimeout(() => {
      controller.abort();
      if (!ready.current.size) setStatus('La IA tardó demasiado. Siguen los avisos del reloj.');
    }, 20000);
    const pending = marks.filter(mark => !spoken.current.has(mark) && (seconds === null || seconds > mark));
    const storeLines = (lines: string[] | undefined, targetMarks: number[], intoReady: boolean) => {
      const accepted: string[] = [];
      lines?.forEach((line, i) => {
        const key = line.toLowerCase().replace(/[^a-záéíóúüñ]/g, '');
        if (!key || usedLines.current.has(key)) return;
        usedLines.current.add(key);
        // Keep only recent lines so long sessions don't starve the AI of valid phrases.
        if (usedLines.current.size > 40) usedLines.current.delete(usedLines.current.values().next().value!);
        accepted.push(line);
        if (intoReady) {
          const mark = targetMarks[i];
          if (mark !== undefined && pending.includes(mark) && !spoken.current.has(mark)) {
            ready.current.set(mark, line);
          }
        }
      });
      return accepted;
    };
    async function prepare() {
      if (!pending.length || !settings || !grant || signal.aborted) return;
      if (!ready.current.size) {
        if (prefetchedBlocks.current.has(content)) {
          const cachedLines = prefetchedBlocks.current.get(content) ?? [];
          cachedLines.forEach((line, i) => {
            const mark = marks[i];
            if (mark !== undefined && pending.includes(mark) && !spoken.current.has(mark)) {
              ready.current.set(mark, line);
            }
          });
        } else {
          setStatus('Preparando frases…');
          const lines = await generateComments(settings, content, marks.length, signal);
          if (signal.aborted) return;
          const accepted = storeLines(lines, marks, true);
          if (accepted.length) prefetchedBlocks.current.set(content, accepted);
        }
      }
      const next = pending.flatMap(mark => ready.current.get(mark) ?? []);
      if (grant.cloud && next.length && !signal.aborted) {
        // Kick off audio synthesis for the current set immediately.
        coach.prepareComments(next, signal);
      }
      setStatus(next.length ? 'Frases listas para esta serie.' : 'Sin frases nuevas para esta serie.');

      // Look ahead: pre-generate the next approved block's text in the background
      // without aborting the current block's audio queue.
      const currentIdx = plan.indexOf(content);
      const nextContent = currentIdx >= 0 ? plan[currentIdx + 1] : undefined;
      if (nextContent && grant.approved.has(nextContent) && !prefetchedBlocks.current.has(nextContent) && !signal.aborted) {
        try {
          const parsed = JSON.parse(nextContent) as { segundosRestantes?: unknown[] };
          const count = Array.isArray(parsed.segundosRestantes) ? parsed.segundosRestantes.length : 0;
          if (count > 0) {
            const generated = await generateComments(settings, nextContent, count, signal);
            if (!signal.aborted) {
              const aheadLines = storeLines(generated, [], false);
              prefetchedBlocks.current.set(nextContent, aheadLines);
            }
          }
        } catch {
          // Best-effort lookahead; current block is already ready.
        }
      }
    }
    void Promise.resolve().then(prepare).catch(() => {
      if (!signal.aborted) setStatus('No se pudo generar. Siguen los avisos del reloj.');
    });
    return () => { window.clearTimeout(deadline); controller.abort(); };
    // The clock changes every frame. Only entering or leaving the eligible window restarts preparation.
  }, [content, canPrepare, grant, marks, plan, settings]);

  useEffect(() => {
    if (!eligible || seconds === null || !marks.includes(seconds) || spoken.current.has(seconds) || document.hidden) return;
    spoken.current.add(seconds);
    const line = ready.current.get(seconds);
    if (line) coach.announceComment(line, Boolean(grant?.cloud));
    else coach.announceCheer();
  }, [eligible, seconds, marks, coach, grant]);

  if (!enabled) return;
  return {
    plan, route, voices, style: targets[0]?.deliveryStyle, active,
    status: content && !approved ? 'El ejercicio cambió. Revisa el contexto de nuevo.' : status,
    activate: cloud => {
      if (!route || !plan.length || (cloud && !voices)) return;
      setVisible(!document.hidden);
      setGrant({ settings, cloud, approved: new Set(plan) });
    },
    disable: () => { setGrant(undefined); coach.stop(); },
  };
}
