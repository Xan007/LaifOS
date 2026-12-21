/**
 * Authenticated encryption: AES-256-GCM with fresh 96-bit random IVs
 * and optional Additional Authenticated Data (AAD).
 */

import {
  fromBase64Url,
  randomBytes,
  toBase64Url,
  toOwnedBytes,
  utf8Encode,
  type Bytes,
} from "./encoding.ts";
import { CryptoError } from "./errors.ts";

export const AEAD_VERSION = 1 as const;
export const AEAD_ALGORITHM = "AES-256-GCM" as const;
export const AES_GCM_IV_BYTES = 12;
export const AES_GCM_TAG_BITS = 128;

export interface AeadEnvelope {
  readonly v: typeof AEAD_VERSION;
  readonly alg: typeof AEAD_ALGORITHM;
  /** Random 96-bit IV encoded as Base64URL. */
  readonly iv: string;
  /** Ciphertext + 128-bit GCM auth tag encoded as Base64URL. */
  readonly ct: string;
}

export function isAeadEnvelope(value: unknown): value is AeadEnvelope {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    record.v === AEAD_VERSION &&
    record.alg === AEAD_ALGORITHM &&
    typeof record.iv === "string" &&
    typeof record.ct === "string"
  );
}

function normalizeAad(aad?: Uint8Array | string): Bytes | undefined {
  if (aad === undefined) return undefined;
  return typeof aad === "string" ? utf8Encode(aad) : toOwnedBytes(aad);
}

function buildParams(iv: Bytes, aad?: Bytes): AesGcmParams {
  const params: AesGcmParams = {
    name: "AES-GCM",
    iv,
    tagLength: AES_GCM_TAG_BITS,
  };
  if (aad !== undefined) {
    params.additionalData = aad;
  }
  return params;
}

/** Imports a raw 32-byte key as a Web Crypto AES-256-GCM CryptoKey. */
export async function importAesGcmKey(rawKey: Uint8Array, extractable = false): Promise<CryptoKey> {
  if (rawKey.byteLength !== 32) {
    throw new CryptoError("INVALID_KEY", "AES-256-GCM key must be 32 bytes.");
  }
  return crypto.subtle.importKey(
    "raw",
    toOwnedBytes(rawKey),
    { name: "AES-GCM", length: 256 },
    extractable,
    ["encrypt", "decrypt"],
  );
}

/**
 * Encrypts plaintext bytes (or UTF-8 string) with AES-256-GCM.
 * Generates a fresh 96-bit random IV on every call.
 */
export async function encryptPayload(
  key: CryptoKey,
  plaintext: Uint8Array | string,
  aad?: Uint8Array | string,
): Promise<AeadEnvelope> {
  const data = typeof plaintext === "string" ? utf8Encode(plaintext) : toOwnedBytes(plaintext);
  const aadBytes = normalizeAad(aad);
  const iv = randomBytes(AES_GCM_IV_BYTES);

  const ciphertext = await crypto.subtle.encrypt(buildParams(iv, aadBytes), key, data);
  return {
    v: AEAD_VERSION,
    alg: AEAD_ALGORITHM,
    iv: toBase64Url(iv),
    ct: toBase64Url(new Uint8Array(ciphertext)),
  };
}

/**
 * Decrypts and authenticates a versioned AES-256-GCM envelope.
 * Rejects tampered ciphertext, tampered IV, or mismatched AAD.
 */
export async function decryptPayload(
  key: CryptoKey,
  envelope: AeadEnvelope,
  aad?: Uint8Array | string,
): Promise<Bytes> {
  if (typeof envelope !== "object" || envelope === null) {
    throw new CryptoError("CORRUPTED_ENVELOPE", "Envelope must be an object.");
  }
  if (envelope.v !== AEAD_VERSION) {
    throw new CryptoError("UNSUPPORTED_VERSION", "Unsupported envelope version.");
  }
  if (envelope.alg !== AEAD_ALGORITHM) {
    throw new CryptoError("CORRUPTED_ENVELOPE", "Unsupported envelope algorithm.");
  }

  let iv: Bytes;
  let ct: Bytes;
  try {
    iv = fromBase64Url(envelope.iv);
    ct = fromBase64Url(envelope.ct);
  } catch {
    throw new CryptoError("CORRUPTED_ENVELOPE", "Envelope contains invalid Base64URL data.");
  }

  if (iv.byteLength !== AES_GCM_IV_BYTES) {
    throw new CryptoError("CORRUPTED_ENVELOPE", "Invalid AES-GCM IV length.");
  }
  if (ct.byteLength < AES_GCM_TAG_BITS / 8) {
    throw new CryptoError("CORRUPTED_ENVELOPE", "Ciphertext is shorter than the auth tag.");
  }

  const aadBytes = normalizeAad(aad);
  try {
    const plaintext = await crypto.subtle.decrypt(buildParams(iv, aadBytes), key, ct);
    return toOwnedBytes(new Uint8Array(plaintext));
  } catch {
    if (aadBytes !== undefined) {
      throw new CryptoError(
        "AAD_MISMATCH",
        "Decryption failed: invalid key, corrupted envelope, or AAD mismatch.",
      );
    }
    throw new CryptoError(
      "CORRUPTED_ENVELOPE",
      "Decryption failed: invalid key or corrupted envelope.",
    );
  }
}
