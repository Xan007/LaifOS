/**
 * Key derivation: Argon2id (WASM via hash-wasm) + HKDF-SHA256 (Web Crypto).
 *
 * Parameters are versioned and stored alongside vault/backup metadata so
 * future builds can raise memory or iteration counts without breaking
 * existing vaults.
 */

import { argon2id } from "hash-wasm";
import { randomBytes, toOwnedBytes, utf8Encode, wipeBytes, type Bytes } from "./encoding.ts";
import { CryptoError } from "./errors.ts";

export const KDF_VERSION = 1 as const;
export const MASTER_KEY_BYTES = 32;
export const SALT_BYTES = 16;

export const HKDF_INFO = {
  dataKey: "laifos-v1|subkey|data",
  backupKey: "laifos-v1|subkey|backup",
  authVerifier: "laifos-v1|subkey|auth-verifier",
} as const;

export interface Argon2idParams {
  readonly v: typeof KDF_VERSION;
  readonly alg: "argon2id";
  /** Memory cost in KiB. */
  readonly memorySize: number;
  /** Time cost (passes/iterations). */
  readonly iterations: number;
  /** Degree of parallelism. */
  readonly parallelism: number;
}

/**
 * Default parameters aligned with V1 and above OWASP minimum (19 MiB, t=2, p=1):
 * 64 MiB memory, 3 iterations, parallelism 1 (~0.5–1s on modest mobile hardware).
 */
export const DEFAULT_KDF_PARAMS: Argon2idParams = {
  v: KDF_VERSION,
  alg: "argon2id",
  memorySize: 65_536,
  iterations: 3,
  parallelism: 1,
};

/** Hard upper/lower bounds to prevent DoS from untrusted vault metadata. */
export const KDF_LIMITS = {
  minMemoryKiB: 8,
  maxMemoryKiB: 262_144,
  minIterations: 1,
  maxIterations: 16,
  minParallelism: 1,
  maxParallelism: 16,
  maxMemoryTimesIterations: 1_048_576,
} as const;

export interface DerivedSubkeys {
  /** AES-256-GCM key for encrypting vault records in IndexedDB / sync. */
  readonly dataKey: CryptoKey;
  /** AES-256-GCM key for packing/unpacking `.laifos` backup files. */
  readonly backupKey: CryptoKey;
  /** Derived 32-byte verifier token for local password checks without storing the master key. */
  readonly authVerifier: Bytes;
}

export function createSalt(length: number = SALT_BYTES): Bytes {
  if (!Number.isSafeInteger(length) || length < 16) {
    throw new CryptoError("INVALID_INPUT", "Salt must be at least 16 bytes.");
  }
  return randomBytes(length);
}

export function assertValidKdfParams(params: Argon2idParams): void {
  if (params.v !== KDF_VERSION) {
    throw new CryptoError("UNSUPPORTED_VERSION", "Unsupported KDF parameter version.");
  }
  if (params.alg !== "argon2id") {
    throw new CryptoError("INVALID_KDF_PARAMS", "Unsupported KDF algorithm.");
  }
  const { memorySize, iterations, parallelism } = params;
  const validInts =
    Number.isSafeInteger(memorySize) &&
    Number.isSafeInteger(iterations) &&
    Number.isSafeInteger(parallelism);

  if (
    !validInts ||
    memorySize < KDF_LIMITS.minMemoryKiB ||
    memorySize > KDF_LIMITS.maxMemoryKiB ||
    iterations < KDF_LIMITS.minIterations ||
    iterations > KDF_LIMITS.maxIterations ||
    parallelism < KDF_LIMITS.minParallelism ||
    parallelism > KDF_LIMITS.maxParallelism ||
    memorySize * iterations > KDF_LIMITS.maxMemoryTimesIterations
  ) {
    throw new CryptoError("INVALID_KDF_PARAMS", "KDF parameters are outside allowed bounds.");
  }
}

/**
 * Derives a 256-bit master key from a password and salt using Argon2id.
 * Caller is responsible for calling `wipeBytes(masterKey)` when locking the vault.
 */
export async function deriveMasterKey(
  password: string,
  salt: Uint8Array,
  params: Argon2idParams = DEFAULT_KDF_PARAMS,
): Promise<Bytes> {
  if (typeof password !== "string" || password.length === 0) {
    throw new CryptoError("INVALID_INPUT", "Password must be a non-empty string.");
  }
  if (salt.byteLength < 16) {
    throw new CryptoError("INVALID_INPUT", "Salt must be at least 16 bytes.");
  }
  assertValidKdfParams(params);

  const ownedSalt = toOwnedBytes(salt);
  const raw = await argon2id({
    password,
    salt: ownedSalt,
    parallelism: params.parallelism,
    iterations: params.iterations,
    memorySize: params.memorySize,
    hashLength: MASTER_KEY_BYTES,
    outputType: "binary",
  });
  return toOwnedBytes(raw);
}

async function hkdfExpand(baseKey: CryptoKey, info: string, lengthBytes = 32): Promise<Bytes> {
  const emptySalt = new Uint8Array(new ArrayBuffer(32));
  const bits = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: emptySalt,
      info: utf8Encode(info),
    },
    baseKey,
    lengthBytes * 8,
  );
  return toOwnedBytes(new Uint8Array(bits));
}

/**
 * Derives domain-separated subkeys from a 32-byte master key using HKDF-SHA256.
 * `dataKey` and `backupKey` are imported as non-extractable AES-256-GCM CryptoKeys.
 */
export async function deriveSubkeys(masterKey: Uint8Array): Promise<DerivedSubkeys> {
  if (masterKey.byteLength !== MASTER_KEY_BYTES) {
    throw new CryptoError("INVALID_KEY", "Master key must be 32 bytes.");
  }

  const ownedMaster = toOwnedBytes(masterKey);
  const hkdfKey = await crypto.subtle.importKey("raw", ownedMaster, "HKDF", false, ["deriveBits"]);

  let dataBytes: Bytes | undefined;
  let backupBytes: Bytes | undefined;
  let authVerifier: Bytes | undefined;
  let completed = false;

  try {
    dataBytes = await hkdfExpand(hkdfKey, HKDF_INFO.dataKey, 32);
    backupBytes = await hkdfExpand(hkdfKey, HKDF_INFO.backupKey, 32);
    authVerifier = await hkdfExpand(hkdfKey, HKDF_INFO.authVerifier, 32);

    const dataKey = await crypto.subtle.importKey(
      "raw",
      dataBytes,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    const backupKey = await crypto.subtle.importKey(
      "raw",
      backupBytes,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );

    completed = true;
    return { dataKey, backupKey, authVerifier };
  } finally {
    wipeBytes(ownedMaster);
    wipeBytes(dataBytes);
    wipeBytes(backupBytes);
    if (!completed) {
      wipeBytes(authVerifier);
    }
  }
}

/**
 * Derives raw 32-byte `dataKey` and `authVerifier` for one-shot owner-authorized
 * delegation (e.g. Gemini MCP OAuth consent). Callers MUST wipe both returned
 * buffers immediately after use.
 */
export async function deriveDelegatedDataKeyBytes(
  masterKey: Uint8Array,
): Promise<{ readonly dataKeyBytes: Bytes; readonly authVerifier: Bytes }> {
  if (masterKey.byteLength !== MASTER_KEY_BYTES) {
    throw new CryptoError("INVALID_KEY", "Master key must be 32 bytes.");
  }
  const ownedMaster = toOwnedBytes(masterKey);
  const hkdfKey = await crypto.subtle.importKey("raw", ownedMaster, "HKDF", false, ["deriveBits"]);
  try {
    const dataKeyBytes = await hkdfExpand(hkdfKey, HKDF_INFO.dataKey, 32);
    const authVerifier = await hkdfExpand(hkdfKey, HKDF_INFO.authVerifier, 32);
    return { dataKeyBytes, authVerifier };
  } finally {
    wipeBytes(ownedMaster);
  }
}

/** Helper to compute a SHA-256 digest (e.g. for storing a hash of `authVerifier`). */
export async function sha256(input: Uint8Array | string): Promise<Bytes> {
  const data = typeof input === "string" ? utf8Encode(input) : toOwnedBytes(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toOwnedBytes(new Uint8Array(digest));
}
