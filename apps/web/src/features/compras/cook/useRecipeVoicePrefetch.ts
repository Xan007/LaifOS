import { useEffect, useMemo, useState } from 'react';
import {
  resolveFishApiKeys,
  resolveProviderApiKeys,
  resolveVoiceProviderOrder,
  type RecipeStep,
} from '@laifos/core';
import {
  loadCookVoicePrefs,
  subscribeCookVoicePrefs,
} from '../../../lib/voice-engine/cook-voice-prefs';
import { resolveVoiceWorkerBase } from '../../../lib/voice-engine/providers';
import {
  createNarrationVoiceRuntime,
  type VoiceRuntime,
} from '../../../lib/voice-engine/voice-runtime';
import { useOptionalVaultVoiceConfig } from '../../vault/VaultVoiceContext';
import { buildRecipePrefetchLines } from './useCookVoice';

export function useRecipeVoicePrefetch(
  steps: readonly RecipeStep[],
  options?: { enabled?: boolean; delayMs?: number },
): void {
  const enabled = options?.enabled ?? true;
  const delayMs = options?.delayMs ?? 1000;
  const vaultVoice = useOptionalVaultVoiceConfig();
  const [prefs, setPrefs] = useState(loadCookVoicePrefs);

  useEffect(() => {
    return subscribeCookVoicePrefs(() => {
      setPrefs(loadCookVoicePrefs());
    });
  }, []);

  const voiceSettings = vaultVoice?.voiceSettings;
  const geminiApiKey = vaultVoice?.geminiApiKey;
  const geminiApiKeys = vaultVoice?.geminiApiKeys;

  const hasCloudProvider = useMemo(() => {
    if (!vaultVoice) return false;
    const order = resolveVoiceProviderOrder(voiceSettings);
    const fishKeys = resolveFishApiKeys(voiceSettings);
    const gemKeys = resolveProviderApiKeys(geminiApiKey, geminiApiKeys);
    return order.some(
      (provider) =>
        (provider === 'fish' && fishKeys.length > 0) ||
        (provider === 'gemini' && gemKeys.length > 0),
    );
  }, [vaultVoice, voiceSettings, geminiApiKey, geminiApiKeys]);

  const lines = useMemo(() => buildRecipePrefetchLines(steps, 0), [steps]);
  const linesKey = lines.join('\n');

  useEffect(() => {
    if (
      !enabled ||
      !prefs.enabled ||
      !prefs.narrateSteps ||
      !prefs.prefetchNextStep ||
      !hasCloudProvider ||
      !linesKey
    ) {
      return;
    }

    let rt: VoiceRuntime | null = null;
    const timer = window.setTimeout(() => {
      rt = createNarrationVoiceRuntime({
        voiceSettings,
        geminiApiKey,
        geminiApiKeys,
        workerBase: resolveVoiceWorkerBase({ voiceWorkerUrl: voiceSettings?.workerUrl }),
      });
      rt.prefetch(linesKey.split('\n'));
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      rt?.dispose();
    };
  }, [
    enabled,
    delayMs,
    prefs.enabled,
    prefs.narrateSteps,
    prefs.prefetchNextStep,
    hasCloudProvider,
    linesKey,
    voiceSettings,
    geminiApiKey,
    geminiApiKeys,
  ]);
}
