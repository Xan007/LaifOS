import { cancelVoicePrep } from '../../lib/voice-engine/voice-prep-manager';
import { useLayoutEffect, useRef, useState } from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';
import type { TtsProvider, VoiceSettings } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { unlockWorkoutAudio } from '../../lib/voice-engine/pcm-player';
import { resolveVoiceWorkerBase } from '../../lib/voice-engine/providers';
import { createVoiceRuntime, type VoiceRuntime } from '../../lib/voice-engine/voice-runtime';

export function useVoicePreview(voice: VoiceSettings, geminiApiKeys?: readonly string[]) {
  const [testState, setTestState] = useState<{ provider: TtsProvider; status: 'loading' | 'playing' } | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const activeRuntimeRef = useRef<VoiceRuntime | null>(null);
  const providerOrderKey = voice.providerOrder?.join(',') ?? '';

  useLayoutEffect(() => {
    return () => {
      cancelVoicePrep();
      activeRuntimeRef.current?.dispose();
      activeRuntimeRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    if (activeRuntimeRef.current) stopTest();
  }, [voice.provider, providerOrderKey, voice.deviceVoiceUri, voice.fishVoiceId, voice.fishModel, voice.geminiVoice, voice.workerUrl]);

  const workerBase = resolveVoiceWorkerBase({ voiceWorkerUrl: voice.workerUrl });
  const stopTest = () => {
    cancelVoicePrep();
    activeRuntimeRef.current?.dispose();
    activeRuntimeRef.current = null;
    setTestState(null);
    setStatusMsg(null);
  };

  const handleTestVoice = async (overrideProvider?: TtsProvider, sampleText?: string) => {
    const target = overrideProvider ?? voice.provider;
    if (testState?.provider === target) {
      stopTest();
      return;
    }
    stopTest();
    unlockWorkoutAudio();
    setTestState({ provider: target, status: 'loading' });
    setStatusMsg({
      kind: 'ok',
      text:
        target === 'fish' && voice.fishModel !== 's3-pro'
          ? 'Fish Gratis puede tardar más de 20 s. Toca de nuevo para cancelar.'
          : 'Preparando audio…',
    });
    const runtime = createVoiceRuntime({
      voiceSettings: { ...voice, provider: target, providerOrder: [target] },
      geminiApiKey: geminiApiKeys?.[0],
      geminiApiKeys,
      workerBase,
      allowDynamicCloud: true,
      allowFreeFishLive: true,
      awaitDeviceEnd: true,
    });
    activeRuntimeRef.current = runtime;
    const requestedAt = performance.now();
    let delay = 0;
    const res = await runtime.previewVoice(sampleText ?? 'Diez segundos. Tres, dos, uno.', {
      onAudioStart: () => {
        if (activeRuntimeRef.current === runtime) setStatusMsg(null);
        delay = Math.round(performance.now() - requestedAt);
        if (activeRuntimeRef.current === runtime) setTestState({ provider: target, status: 'playing' });
      },
    });
    if (activeRuntimeRef.current === runtime) {
      runtime.dispose();
      activeRuntimeRef.current = null;
      setTestState(null);
      setStatusMsg(
        res.ok
          ? { kind: 'ok', text: delay ? 'Audio listo en ' + delay + ' ms.' : 'Muestra reproducida.' }
          : { kind: 'err', text: res.error || 'No se pudo probar la voz.' },
      );
    }
  };

  const renderTestBtn = (target: TtsProvider, label: string, disabled = false, sampleText?: string) => {
    const isLoading = testState?.provider === target && testState.status === 'loading';
    const isPlaying = testState?.provider === target && testState.status === 'playing';
    return (
      <div className="flex max-w-full flex-wrap items-center gap-1">
        <Button
          type="button"
          variant="quiet"
          disabled={disabled && !isLoading && !isPlaying}
          onClick={() => void handleTestVoice(target, sampleText)}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 text-xs disabled:opacity-45"
        >
          {isLoading ? (
            <Loader2 size={13} className="animate-spin" />
          ) : isPlaying ? (
            <Square size={11} fill="currentColor" />
          ) : (
            <Volume2 size={13} />
          )}
          <span>{isLoading ? 'Cancelar' : isPlaying ? 'Detener' : label}</span>
        </Button>
      </div>
    );
  };

  return { renderTestBtn, stopTest, workerBase, setStatusMsg, statusMsg };
}
