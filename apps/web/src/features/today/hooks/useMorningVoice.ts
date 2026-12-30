import { useCallback, useEffect, useRef, useState } from 'react';
import { resolveVoiceWorkerBase, resolveLocalSpanishVoices } from '../../../lib/voice-engine/providers';
import { createVoiceRuntime } from '../../../lib/voice-engine/voice-runtime';
import { useOptionalVaultVoiceConfig } from '../../vault/VaultVoiceContext';
import { greetingRoute, greetingStyle } from '../morningGreetings';

type Greeting = { text: string; approvedRoute?: string };

// Keep playback attached to the unlocked shell, independent of the displayed view.
export function useMorningVoice(date: string, greeting?: Greeting) {
  const config = useOptionalVaultVoiceConfig();
  const [playing, setPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const active = useRef<AbortController | null>(null);
  const greeted = useRef('');
  const stop = useCallback(() => {
    active.current?.abort();
    active.current = null;
    setPlaying(false);
  }, []);
  const enabled = !!greeting;
  useEffect(() => {
    setUnavailable(false);
    setPlaying(false);
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [date, enabled]);

  async function play() {
    if (!greeting || active.current || document.hidden) return;
    greeted.current = date;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    const voice = config?.voiceSettings;
    const cloud = !!greeting.approvedRoute && greeting.approvedRoute === greetingRoute(voice);
    setPlaying(true);
    setUnavailable(false);
    try {
      if (!cloud) await resolveLocalSpanishVoices(signal);
      if (signal.aborted) return;
      const runtime = createVoiceRuntime({
        voiceSettings: voice,
        geminiApiKey: cloud ? config?.geminiApiKey : undefined,
        geminiApiKeys: cloud ? config?.geminiApiKeys : undefined,
        workerBase: resolveVoiceWorkerBase({ voiceWorkerUrl: voice?.workerUrl }),
        awaitDeviceEnd: true, allowFreeFishLive: true, liveTimeoutMs: 4500,
      });
      signal.addEventListener('abort', () => runtime.dispose(), { once: true });
      const ok = await runtime.speak(greeting.text, {
        localOnly: !cloud, allowCloudDynamic: cloud, style: greetingStyle, volume: 0.85,
      });
      if (!signal.aborted && !ok) setUnavailable(true);
    } catch {
      if (!signal.aborted) setUnavailable(true);
    } finally {
      if (active.current === controller) {
        active.current = null;
        setPlaying(false);
      }
    }
  }

  return {
    text: greeting?.text, playing, unavailable, stop, play,
    greet: () => {
      if (greeted.current !== date) void play();
    },
  };
}
