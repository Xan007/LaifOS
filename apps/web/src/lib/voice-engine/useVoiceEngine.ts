import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TtsProvider } from '@laifos/core';
import { useOptionalVaultVoiceConfig } from '../../features/vault/VaultVoiceContext';
import { unlockWorkoutAudio } from './pcm-player';
import { resolveVoiceWorkerBase } from './providers';
import { createNarrationVoiceRuntime, type VoiceRuntime } from './voice-runtime';
import { createWorkoutVoiceRuntime } from './workout-voice-runtime';

export interface UseVoiceEngineOptions {
  active: boolean;
  locked?: boolean;
  mode?: 'narration' | 'workout';
}

export function useVoiceEngine(options: UseVoiceEngineOptions) {
  const mode = options.mode ?? 'narration';
  const vaultVoice = useOptionalVaultVoiceConfig();
  const voiceSettings = options.locked ? undefined : vaultVoice?.voiceSettings;
  const geminiApiKey = options.locked ? undefined : vaultVoice?.geminiApiKey;
  const geminiApiKeys = options.locked ? undefined : vaultVoice?.geminiApiKeys;

  const runtimeRef = useRef<VoiceRuntime | null>(null);
  const [engineLabel, setEngineLabel] = useState('Voz del dispositivo');
  const [primaryProvider, setPrimaryProvider] = useState<TtsProvider>('device');
  const [unavailable, setUnavailable] = useState(false);

  useLayoutEffect(() => {
    const factory = mode === 'workout' ? createWorkoutVoiceRuntime : createNarrationVoiceRuntime;
    const rt = factory({
      voiceSettings,
      geminiApiKey,
      geminiApiKeys,
      workerBase: resolveVoiceWorkerBase({ voiceWorkerUrl: voiceSettings?.workerUrl }),
      onActiveEngineChange: setEngineLabel,
      onUnavailable: () => setUnavailable(true),
    });
    runtimeRef.current = rt;
    setEngineLabel(rt.getEngineLabel());
    setPrimaryProvider(rt.getPrimaryProvider());
    setUnavailable(false);
    return () => {
      rt.dispose();
      if (runtimeRef.current === rt) runtimeRef.current = null;
    };
  }, [mode, voiceSettings, geminiApiKey, geminiApiKeys]);

  // Keep AudioContext unlocked after user interactions so cloud PCM plays reliably.
  useEffect(() => {
    if (!options.active) {
      runtimeRef.current?.stop();
      return;
    }
    unlockWorkoutAudio();
    const unlock = () => unlockWorkoutAudio();
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock, { capture: true });
      window.removeEventListener('keydown', unlock, { capture: true });
      runtimeRef.current?.stop();
    };
  }, [options.active]);

  const interrupt = useCallback(() => {
    runtimeRef.current?.interrupt();
  }, []);

  const stop = useCallback(() => {
    runtimeRef.current?.stop();
  }, []);

  const clearUnavailable = useCallback(() => {
    setUnavailable(false);
  }, []);

  return {
    runtimeRef,
    engineLabel,
    primaryProvider,
    unavailable,
    clearUnavailable,
    interrupt,
    stop,
  };
}
