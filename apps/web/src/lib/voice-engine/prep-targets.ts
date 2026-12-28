import { resolveDeliveryStyle, resolveFishApiKeys, resolveProviderApiKeys, resolveVoiceProviderOrder, type VoiceSettings, type TtsProvider } from '@laifos/core';
import type { VoicePrepTarget } from './voice-prep-manager';

export function resolvePrepTarget(
  voice: VoiceSettings,
  geminiApiKeys: readonly string[],
  workerBase: string,
  selectedProvider: TtsProvider,
): VoicePrepTarget | null {
  if (selectedProvider === 'device') return null;

  const fishKeys = resolveFishApiKeys(voice);
  const gemKeys = resolveProviderApiKeys(undefined, geminiApiKeys);
  const deliveryStyle = resolveDeliveryStyle(voice) || undefined;
  if (selectedProvider === 'fish') {
    if (fishKeys.length === 0) return null;
    const fishVoiceId = voice.fishVoiceId?.trim() || '';
    return {
      provider: 'fish',
      providerLabel: voice.fishVoiceName ? `Fish (${voice.fishVoiceName})` : 'Fish Audio',
      cacheVoiceId: `${voice.fishModel}:${fishVoiceId || 'default'}`,
      speed: voice.speed,
      deliveryStyle,
      fishApiKeys: fishKeys,
      fishModel: voice.fishModel,
      fishVoiceId,
      geminiApiKeys: gemKeys,
      geminiVoice: voice.geminiVoice,
      cueOverrides: voice.cueOverrides,
      workerBase,
    };
  }
  if (gemKeys.length === 0) return null;
  return {
    provider: 'gemini',
    providerLabel: `Gemini (${voice.geminiVoice})`,
    cacheVoiceId: voice.geminiVoice,
    speed: voice.speed,
    deliveryStyle,
    fishApiKeys: fishKeys,
    fishModel: voice.fishModel,
    fishVoiceId: voice.fishVoiceId?.trim() || '',
    geminiApiKeys: gemKeys,
    geminiVoice: voice.geminiVoice,
    cueOverrides: voice.cueOverrides,
    workerBase,
  };
}

export function orderedPrepTargets(voice: VoiceSettings, geminiKeys: readonly string[], workerBase: string) {
  const targets: VoicePrepTarget[] = [];
  for (const provider of resolveVoiceProviderOrder(voice)) {
    if (provider === 'device') break;
    const target = resolvePrepTarget(voice, geminiKeys, workerBase, provider);
    if (target) targets.push(target);
  }
  return targets;
}
