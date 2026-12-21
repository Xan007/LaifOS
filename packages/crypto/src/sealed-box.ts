/**
 * Hybrid sealed boxes for offline / locked-vault note capture.
 *
 * Uses RSA-OAEP (SHA-256) to wrap an ephemeral per-note AES-256-GCM key,
 * removing RSA plaintext size limits while keeping the vault's private key
 * encrypted at rest under `dataKey`.
 */

import {
  fromBase64Url,
  randomBytes,
  toBase64Url,
  toOwnedBytes,
  utf8Decode,
  utf8Encode,
  wipeBytes,
} from "./encoding.ts";
import { CryptoError } from "./errors.ts";
import { decryptPayload, encryptPayload, isAeadEnvelope, type AeadEnvelope } from "./aead.ts";

export const SEALED_BOX_VERSION = 1 as const;
export const SEALED_BOX_ALG = "RSA-OAEP-256+AES-256-GCM" as const;
export const SEALED_BOX_AAD = "laifos-v1|sealed-box|v1";

export type RsaModulusLength = 2048 | 4096;

export interface SealedBoxEnvelope {
  readonly v: typeof SEALED_BOX_VERSION;
  readonly alg: typeof SEALED_BOX_ALG;
  /** Ephemeral AES-256 key wrapped with the recipient RSA-OAEP public key (Base64URL). */
  readonly wrappedKey: string;
  /** AES-256-GCM envelope carrying the note payload. */
  readonly payload: AeadEnvelope;
}

export interface SealedBoxKeyPair {
  readonly publicKey: CryptoKey;
  readonly privateKey: CryptoKey;
}

const RSA_PARAMS: Omit<RsaHashedKeyGenParams, "modulusLength"> = {
  name: "RSA-OAEP",
  publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
  hash: "SHA-256",
};

/** Generates an extractable RSA-OAEP (SHA-256) key pair for offline sealed notes. */
export async function generateSealedBoxKeyPair(
  modulusLength: RsaModulusLength = 2048,
): Promise<SealedBoxKeyPair> {
  if (modulusLength !== 2048 && modulusLength !== 4096) {
    throw new CryptoError("INVALID_INPUT", "RSA modulus length must be 2048 or 4096.");
  }
  const pair = await crypto.subtle.generateKey(
    { ...RSA_PARAMS, modulusLength },
    true,
    ["encrypt", "decrypt"],
  );
  return { publicKey: pair.publicKey, privateKey: pair.privateKey };
}

export async function exportPublicKeyJwk(publicKey: CryptoKey): Promise<JsonWebKey> {
  return crypto.subtle.exportKey("jwk", publicKey);
}

export async function exportPrivateKeyJwk(privateKey: CryptoKey): Promise<JsonWebKey> {
  return crypto.subtle.exportKey("jwk", privateKey);
}

export async function exportPublicKeySpki(publicKey: CryptoKey): Promise<string> {
  const der = await crypto.subtle.exportKey("spki", publicKey);
  return toBase64Url(new Uint8Array(der));
}

export async function importPublicKeyJwk(jwk: JsonWebKey): Promise<CryptoKey> {
  try {
    return await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSA-OAEP", hash: "SHA-256" },
      true,
      ["encrypt"],
    );
  } catch {
    throw new CryptoError("INVALID_KEY", "Invalid RSA-OAEP public JWK.");
  }
}

export async function importPrivateKeyJwk(jwk: JsonWebKey): Promise<CryptoKey> {
  try {
    return await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSA-OAEP", hash: "SHA-256" },
      true,
      ["decrypt"],
    );
  } catch {
    throw new CryptoError("INVALID_KEY", "Invalid RSA-OAEP private JWK.");
  }
}

export async function importPublicKeySpki(spkiBase64Url: string): Promise<CryptoKey> {
  const bytes = fromBase64Url(spkiBase64Url);
  try {
    return await crypto.subtle.importKey(
      "spki",
      bytes,
      { name: "RSA-OAEP", hash: "SHA-256" },
      true,
      ["encrypt"],
    );
  } catch {
    throw new CryptoError("INVALID_KEY", "Invalid RSA-OAEP SPKI public key.");
  }
}

/**
 * Seals an arbitrarily large UTF-8 note using a fresh ephemeral AES-256-GCM key
 * wrapped under the recipient's RSA-OAEP public key.
 */
export async function sealOfflineNote(
  publicKey: CryptoKey,
  plaintext: string,
): Promise<SealedBoxEnvelope> {
  const ephemeralRaw = randomBytes(32);
  try {
    const contentKey = await crypto.subtle.importKey(
      "raw",
      ephemeralRaw,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt"],
    );
    const wrappedBuffer = await crypto.subtle.encrypt(
      { name: "RSA-OAEP" },
      publicKey,
      ephemeralRaw,
    );
    const payload = await encryptPayload(contentKey, utf8Encode(plaintext), SEALED_BOX_AAD);
    return {
      v: SEALED_BOX_VERSION,
      alg: SEALED_BOX_ALG,
      wrappedKey: toBase64Url(new Uint8Array(wrappedBuffer)),
      payload,
    };
  } catch (error) {
    if (error instanceof CryptoError) throw error;
    throw new CryptoError("INVALID_KEY", "Failed to seal note with provided public key.");
  } finally {
    wipeBytes(ephemeralRaw);
  }
}

/** Opens a sealed offline note using the vault's RSA-OAEP private key. */
export async function openSealedNote(
  privateKey: CryptoKey,
  sealed: SealedBoxEnvelope,
): Promise<string> {
  if (typeof sealed !== "object" || sealed === null) {
    throw new CryptoError("INVALID_SEALED_BOX", "Sealed envelope must be an object.");
  }
  if (sealed.v !== SEALED_BOX_VERSION) {
    throw new CryptoError("UNSUPPORTED_VERSION", "Unsupported sealed box version.");
  }
  if (sealed.alg !== SEALED_BOX_ALG || typeof sealed.wrappedKey !== "string" || !isAeadEnvelope(sealed.payload)) {
    throw new CryptoError("INVALID_SEALED_BOX", "Malformed sealed box envelope.");
  }

  let wrappedKeyBytes: Uint8Array;
  try {
    wrappedKeyBytes = fromBase64Url(sealed.wrappedKey);
  } catch {
    throw new CryptoError("INVALID_SEALED_BOX", "Invalid wrapped key encoding.");
  }

  let ephemeralRaw: Uint8Array | undefined;
  try {
    const unwrapped = await crypto.subtle.decrypt(
      { name: "RSA-OAEP" },
      privateKey,
      toOwnedBytes(wrappedKeyBytes),
    );
    ephemeralRaw = toOwnedBytes(new Uint8Array(unwrapped));
    if (ephemeralRaw.byteLength !== 32) {
      throw new CryptoError("INVALID_SEALED_BOX", "Unwrapped content key has invalid length.");
    }
    const contentKey = await crypto.subtle.importKey(
      "raw",
      toOwnedBytes(ephemeralRaw),
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"],
    );
    const plaintextBytes = await decryptPayload(contentKey, sealed.payload, SEALED_BOX_AAD);
    return utf8Decode(plaintextBytes);
  } catch (error) {
    if (error instanceof CryptoError && error.code === "INVALID_SEALED_BOX") {
      throw error;
    }
    throw new CryptoError(
      "INVALID_SEALED_BOX",
      "Failed to open sealed note: invalid private key or corrupted envelope.",
    );
  } finally {
    wipeBytes(ephemeralRaw);
  }
}
