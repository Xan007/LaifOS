import type { SharedTextPayload } from './types.ts';

export interface ShareListenerHandle {
  remove(): Promise<void>;
}

export interface AndroidShareBridge {
  consumePendingShare(): Promise<{ hasShare: boolean; text?: string; subject?: string }>;
  addListener(
    eventName: 'shareReceived',
    listenerFunc: (event: { text?: string; subject?: string }) => void,
  ): Promise<ShareListenerHandle>;
}

export function subscribeAndroidSharedText(
  loadSharePlugin: (() => Promise<AndroidShareBridge>) | undefined,
  listener: (payload: SharedTextPayload) => void,
): () => void {
  if (!loadSharePlugin) return () => undefined;
  let disposed = false;
  let handle: ShareListenerHandle | null = null;
  void loadSharePlugin()
    .then(async (share) => {
      if (disposed) return;
      const pending = await share.consumePendingShare().catch(() => null);
      if (!disposed && pending?.hasShare && pending.text) {
        listener({ text: pending.text, title: pending.subject || undefined });
      }
      const h = await share.addListener('shareReceived', (event) => {
        if (disposed || !event.text) return;
        void share.consumePendingShare().catch(() => undefined);
        listener({ text: event.text, title: event.subject || undefined });
      });
      if (disposed) void h.remove().catch(() => undefined);
      else handle = h;
    })
    .catch(() => undefined);
  return () => {
    disposed = true;
    void handle?.remove().catch(() => undefined);
  };
}
