import { z } from "zod";
import {
  bytesEqual,
  decryptPayload,
  encryptPayload,
  fromBase64Url,
  randomBytes,
  sha256,
  toBase64Url,
  utf8Decode,
  utf8Encode,

} from "@laifos/crypto";

const PBKDF2_ITERATIONS = 100_000;
const VERIFIER_HASH_BITS = 256;
const RECOVERY_CODE_COUNT = 8;

/** Normalizes an account alias or email for unique case-insensitive lookup. */
export function normalizeAccountKey(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Generates a random 16-byte Base64URL salt for server-side verifier hashing. */
export function generateServerSalt(): string {
  return toBase64Url(randomBytes(16));
}

/**
 * Hashes the client-derived `authVerifier` with PBKDF2-SHA256 + per-vault `server_salt`.
 * The raw `authVerifier` is never persisted in D1.
 */
export async function hashAuthVerifier(authVerifierBase64: string, serverSaltBase64: string): Promise<string> {
  const verifierBytes = fromBase64Url(authVerifierBase64);
  const saltBytes = fromBase64Url(serverSaltBase64);
  const keyMaterial = await crypto.subtle.importKey("raw", verifierBytes, "PBKDF2", false, [
    "deriveBits",
  ]);
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
    },
    keyMaterial,
    VERIFIER_HASH_BITS,
  );
  return toBase64Url(new Uint8Array(derived));
}

/** Constant-time verification of a candidate `authVerifier` against its stored hash. */
export async function verifyAuthVerifier(
  authVerifierBase64: string,
  serverSaltBase64: string,
  expectedHashBase64: string,
): Promise<boolean> {
  try {
    const candidateHash = fromBase64Url(await hashAuthVerifier(authVerifierBase64, serverSaltBase64));
    const expectedHash = fromBase64Url(expectedHashBase64);
    return bytesEqual(candidateHash, expectedHash);
  } catch {
    return false;
  }
}

/** Generates a random opaque bearer token and returns both plaintext and SHA-256 hash. */
export async function generateSessionToken(): Promise<{ token: string; tokenHash: string }> {
  const token = toBase64Url(randomBytes(32));
  const tokenHash = await hashToken(token);
  return { token, tokenHash };
}

/** Computes the SHA-256 Base64URL digest of a bearer token. */
export async function hashToken(token: string): Promise<string> {
  return toBase64Url(await sha256(utf8Encode(token)));
}

export function validServerKey(value: unknown): value is string {
  return typeof value === "string" && value.trim() === value && value.length >= 32;
}

async function importServerEncKey(serverEncKey: string): Promise<CryptoKey> {
  if (!validServerKey(serverEncKey)) throw new Error("Invalid server key.");
  const digest = await sha256(utf8Encode(serverEncKey));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM", length: 256 }, false, [
    "encrypt",
    "decrypt",
  ]);
}

/** Encrypts a TOTP secret at rest using `SERVER_ENC_KEY`. */
export async function encryptTotpSecret(
  secretBase32: string,
  serverEncKey: string,
  vaultId: string,
): Promise<string> {
  const key = await importServerEncKey(serverEncKey);
  const envelope = await encryptPayload(key, secretBase32, `laifos-totp|${vaultId}`);
  return JSON.stringify(envelope);
}

/** Decrypts a TOTP secret stored in D1. */
export async function decryptTotpSecret(
  encryptedJson: string,
  serverEncKey: string,
  vaultId: string,
): Promise<string> {
  const key = await importServerEncKey(serverEncKey);
  const envelope = z.object({ v:z.literal(1), alg:z.literal("AES-256-GCM"), iv:z.string().length(16), ct:z.string().min(22) }).parse(JSON.parse(encryptedJson));
  const bytes = await decryptPayload(key, envelope, `laifos-totp|${vaultId}`);
  return utf8Decode(bytes);
}

/** Generates 8 single-use recovery codes (format `XXXX-XXXX`). */
export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const bytes = randomBytes(8);
    let raw = "";
    for (let j = 0; j < 8; j += 1) {
      raw += alphabet[(bytes[j] ?? 0) % alphabet.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

export function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export async function hashRecoveryCode(code: string): Promise<string> {
  return toBase64Url(await sha256(utf8Encode(`laifos-recovery|${normalizeRecoveryCode(code)}`)));
}

/**
 * Checks a recovery code against the stored SHA-256 hash list.
 * If matched, returns the remaining hashes (single-use consumption).
 */
export async function consumeRecoveryCode(
  candidate: string,
  storedHashesJson: string | null,
): Promise<{ matched: boolean; remainingJson: string | null }> {
  if (!storedHashesJson) return { matched: false, remainingJson: null };
  const hashes = z.array(z.string().regex(/^[A-Za-z0-9_-]{43}$/)).max(8).parse(JSON.parse(storedHashesJson));
  if (new Set(hashes).size !== hashes.length) throw new Error("Invalid recovery state.");
  const candidateBytes = fromBase64Url(await hashRecoveryCode(candidate));
  let matchedIndex = -1;
  for (let i = 0; i < hashes.length; i += 1) {
    if (bytesEqual(candidateBytes, fromBase64Url(hashes[i]))) matchedIndex = i;
  }

  if (matchedIndex === -1) {
    return { matched: false, remainingJson: storedHashesJson };
  }

  const remaining = hashes.filter((_, idx) => idx !== matchedIndex);
  return { matched: true, remainingJson: JSON.stringify(remaining) };
}
