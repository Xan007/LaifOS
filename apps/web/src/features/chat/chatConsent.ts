import { shouldUseAiProxy } from '../../lib/ai/proxy-fetch';
import {
  getAiProviderMeta,
  resolveAiProviders,
  resolveProviderApiKeys,
  type AiChatMessage,
  type UserSettings,
} from '@laifos/core';

export function recipients(settings: UserSettings) {
  const providers = resolveAiProviders(settings);
  return settings.aiFallbackChain
    .filter(({ provider, enabled, model }) => {
      const config = providers[provider];
      const meta = getAiProviderMeta(provider, config);
      const hasKey = resolveProviderApiKeys(config?.apiKey, config?.apiKeys).length > 0;
      return enabled && model.trim() && (!config || config.enabled) && (!meta.requiresApiKey || hasKey);
    })
    .map(({ provider, model }) => ({
      provider,
      model,
      endpoint: providers[provider]?.baseUrl ?? '',
      viaWorker: shouldUseAiProxy(providers[provider]?.baseUrl ?? '', providers[provider]?.useProxy),
    }));
}

export function routeNames(settings: UserSettings) {
  return Array.from(new Set(recipients(settings).map(r =>
    r.provider + (r.viaWorker ? ' vía Worker' : '')))).join(' → ');
}

// A grant covers only the exact conversation already exchanged in this unlocked session.
export class ChatConsent {
  private threads = new Map<string, { route: string; messages: readonly AiChatMessage[] }>();
  covers(threadId: string, route: string, history: readonly AiChatMessage[]) {
    if (!history.length) return true;
    const grant = this.threads.get(threadId);
    return (
      grant?.route === route &&
      grant.messages.length === history.length &&
      history.every((m, i) => {
        const old = grant.messages[i];
        return m.role !== 'tool' && old.role === m.role && old.content === m.content;
      })
    );
  }
  remember(threadId: string, route: string, messages: readonly AiChatMessage[], reply?: string) {
    this.threads.set(threadId, {
      route,
      messages: reply === undefined ? [...messages] : [...messages, { role: 'assistant', content: reply }],
    });
  }
  forget(threadId: string) {
    this.threads.delete(threadId);
  }
}
