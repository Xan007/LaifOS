import type { PlatformAppAction } from '@laifos/platform';

// Only a route name survives the unlock gate. Never retain an intent, URL or content.
export function createPendingActions() {
  let pending: PlatformAppAction | undefined;
  let consumer: ((action: PlatformAppAction) => void) | undefined;
  function flush() {
    if (!consumer || !pending) return;
    const action = pending;
    pending = undefined;
    consumer(action);
  }
  return {
    offer(action: PlatformAppAction) {
      pending = action;
      flush();
    },
    subscribe(handler: (action: PlatformAppAction) => void) {
      consumer = handler;
      flush();
      return () => {
        if (consumer === handler) consumer = undefined;
      };
    },
  };
}
export const nativeActions = createPendingActions();
