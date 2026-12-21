import { AI_PROVIDER_META_MAP, resolveAiProviders, type AiChatMessage, type UserSettings } from '@laifos/core';

export function recipients(settings: UserSettings) {
  const providers = resolveAiProviders(settings);
  return settings.aiFallbackChain
    .filter(({ provider, enabled, model }) => {
      const config = providers[provider];
      return (
        enabled &&
        model.trim() &&
        (!config || config.enabled) &&
        (!AI_PROVIDER_META_MAP[provider].requiresApiKey || config?.apiKey?.trim())
      );
    })
    .map(({ provider, model }) => ({
      provider,
      model,
      endpoint: providers[provider]?.baseUrl ?? '',
    }));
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
