import { decryptPayload, encryptPayload, utf8Decode, wipeBytes } from "@laifos/crypto";
import { aeadEnvelopeSchema } from "../schemas/vault.ts";
import { stateSchema } from "../sync/protocol.ts";
import type { SyncState } from "../sync/types.ts";

const storedSchema = stateSchema.omit({ sessionToken: true }).extend({ encryptedToken: aeadEnvelopeSchema });
function aad(state: Pick<SyncState, "serverUrl" | "sessionId">) {
  return JSON.stringify(["laifos-session", state.serverUrl, state.sessionId]);
}
export async function protectSession(state: SyncState, key: CryptoKey) {
  const { sessionToken, ...rest } = stateSchema.parse(state);
  return { ...rest, encryptedToken: await encryptPayload(key, sessionToken, aad(rest)) };
}
export async function readSession(raw: unknown, key?: CryptoKey) {
  const legacy = stateSchema.safeParse(raw);
  if (legacy.success) return { ...legacy.data, sessionToken: key ? legacy.data.sessionToken : "" };
  const { encryptedToken, ...state } = storedSchema.parse(raw);
  if (!key) return { ...state, sessionToken: "" };
  const bytes = await decryptPayload(key, encryptedToken, aad(state));
  try {
    return stateSchema.parse({ ...state, sessionToken: utf8Decode(bytes) });
  } finally {
    wipeBytes(bytes);
  }
}
