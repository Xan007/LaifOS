import { protocol } from "./protocol.ts";
import type { VaultStorageAdapter } from "../storage/storage-adapter.ts";
import type { VaultManager } from "../vault/vault-session.ts";

export const expiredMessage = "La sesión se cerró. Tus datos siguen en este dispositivo. Vuelve a conectarte.";

export function sessionFetch(
  manager: VaultManager,
  storage: VaultStorageAdapter,
  transport: typeof fetch = fetch,
  onExpired?: () => void,
): typeof fetch {
  const signal = manager.signal;
  return async (input, init) => {
    const combined = init?.signal ? AbortSignal.any([signal, init.signal]) : signal;
    combined.throwIfAborted();
    const response = await transport(input, { ...init, signal: combined });
    combined.throwIfAborted();
    if (response.status === 401 && new Headers(init?.headers).has("Authorization")) {
      const code = protocol.error.safeParse(
        await response
          .clone()
          .json()
          .catch(() => null),
      ).data;
      if (code?.error === "INVALID_TOTP" || code?.error === "INVALID_CREDENTIALS") return response;
      const current = await storage.getSyncState();
      const bearer = new Headers(init?.headers).get("Authorization");
      if (current && current.sessionToken && bearer === "Bearer " + current.sessionToken) {
        await storage.clearSyncState();
        onExpired?.();
        throw new Error(expiredMessage);
      }
    }
    return response;
  };
}
