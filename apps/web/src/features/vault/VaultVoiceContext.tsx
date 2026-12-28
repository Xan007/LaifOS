import { createContext, useContext, useMemo } from 'react';
import type { UserSettings, VoiceSettings } from '@laifos/core';

export interface VaultVoiceConfig {
  voiceSettings?: VoiceSettings;
  geminiApiKey?: string;
  geminiApiKeys?: readonly string[];
  shoppingWorkerUrl?: string;
  syncServerUrl?: string;
  assistantTone?: string;
}

export const VaultVoiceContext = createContext<VaultVoiceConfig | null>(null);

export function useOptionalVaultVoiceConfig(): VaultVoiceConfig | null {
  return useContext(VaultVoiceContext);
}

export function useVaultVoiceConfig(status: string, settings: UserSettings, serverUrl?: string) {
  const { voice, aiProviders, shopping, assistantTone } = settings;
  const { apiKey, apiKeys } = aiProviders?.gemini ?? {};
  const workerUrl = shopping?.workerUrl;
  return useMemo<VaultVoiceConfig | null>(() => status === 'unlocked' ? {
    voiceSettings: voice, geminiApiKey: apiKey, geminiApiKeys: apiKeys,
    shoppingWorkerUrl: workerUrl, syncServerUrl: serverUrl, assistantTone,
  } : null, [status, voice, apiKey, apiKeys, workerUrl, serverUrl, assistantTone]);
}
