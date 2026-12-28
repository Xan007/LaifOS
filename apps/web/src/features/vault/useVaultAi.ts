import { useCallback, useMemo, useState } from 'react';
import {
  resolveAiProviders,
  runWithFallback,
  type AiActiveAttempt,
  type AiChatRequest,
  type AiChatResponse,
} from '@laifos/core';
import { createProxyAwareAiFetch } from '../../lib/ai/proxy-fetch';
import { recipients } from '../chat/chatConsent';
import { useVault } from './VaultContext';

export function useVaultAi() {
  const { settings, sync } = useVault();

  const providers = useMemo(() => resolveAiProviders(settings), [settings]);

  const hasConfiguredModel = useMemo(() => recipients(settings).length > 0, [settings]);

  const unavailable = useMemo(() => new WeakMap<AbortSignal, Set<string>>(), []);
  const [activeAttempt, setActiveAttempt] = useState<AiActiveAttempt | null>(null);
  const [reasoning, setReasoning] = useState(false);

  const runChat = useCallback(
    async (request: AiChatRequest): Promise<AiChatResponse> => {
      const skip = request.signal ? (unavailable.get(request.signal) ?? new Set<string>()) : new Set<string>();
      try {
        const result = await runWithFallback(
          {
            ...request,
            signal: request.signal ? AbortSignal.any([request.signal, sync.signal]) : sync.signal,
            onReasoning: () => {
              setReasoning(true);
              request.onReasoning?.();
            },
            onToken: request.onToken
              ? (delta) => {
                  setActiveAttempt(null);
                  setReasoning(false);
                  request.onToken?.(delta);
                }
              : undefined,
          },
          {
            chain: settings.aiFallbackChain.filter((e) => !skip.has(e.provider + '|' + e.model.trim())),
            providers,
            fetchForProvider: id => createProxyAwareAiFetch({ [id]: providers[id] }),
            onAttemptStart: (attempt) => {
              setActiveAttempt(attempt);
              setReasoning(false);
            },
          },
        );
        if (request.signal) {
          for (const attempt of result.attempts)
            if (!attempt.ok) skip.add(attempt.provider + '|' + attempt.model);
          unavailable.set(request.signal, skip);
        }
        return result;
      } finally {
        setActiveAttempt(null);
        setReasoning(false);
      }
    },
    [providers, settings.aiFallbackChain, sync.signal, unavailable],
  );

  return { hasConfiguredModel, runChat, activeAttempt, reasoning };
}

export { formatAiError } from '../../lib/ai/format-error';
