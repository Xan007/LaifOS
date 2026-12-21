/**
 * Time-based One-Time Passwords (TOTP, RFC 6238) using Web Crypto HMAC-SHA1.
 *
 * Supports Base32 secret generation, `otpauth://` URI construction, code
 * generation (useful for tests & diagnostics), and ±1 step verification.
 */

import { bytesEqual, randomBytes, utf8Encode, type Bytes } from "./encoding.ts";
import { CryptoError } from "./errors.ts";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const DEFAULT_PERIOD_SECONDS = 30;
const DEFAULT_DIGITS = 6;
const DEFAULT_WINDOW = 1;

export interface TotpOptions {
  /** Number of digits (6 or 8). Defaults to 6. */
  readonly digits?: 6 | 8;
  /** Time step in seconds. Defaults to 30. */
  readonly period?: number;
}

export interface VerifyTotpOptions extends TotpOptions {
  /** Current timestamp in milliseconds. Defaults to `Date.now()`. */
  readonly timestampMs?: number;
  /** Accepted step drift in both directions. Defaults to 1 (±1 step). */
  readonly window?: number;
}

export interface OtpAuthUriParams extends TotpOptions {
  readonly secret: string;
  readonly issuer: string;
  readonly accountName: string;
}

/** Encodes raw bytes into RFC 4648 Base32 (uppercase, no padding). */
export function toBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";

  for (let i = 0; i < bytes.byteLength; i += 1) {
    value = (value << 8) | (bytes[i] ?? 0);
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31] ?? "";
      bits -= 5;
    }
  }

  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31] ?? "";
  }
  return out;
}

/** Decodes an RFC 4648 Base32 string (case-insensitive, ignores spaces and `=` padding). */
export function fromBase32(input: string): Bytes {
  const normalized = input.toUpperCase().replace(/[\s=-]/g, "");
  if (normalized.length === 0) {
    throw new CryptoError("INVALID_TOTP", "TOTP secret cannot be empty.");
  }

  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i] ?? "";
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new CryptoError("INVALID_TOTP", "TOTP secret contains invalid Base32 characters.");
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  const out = new Uint8Array(new ArrayBuffer(output.length));
  out.set(output);
  return out;
}

/** Generates a random Base32 TOTP secret (default 20 bytes = 160 bits). */
export function generateTotpSecret(byteLength = 20): string {
  if (!Number.isSafeInteger(byteLength) || byteLength < 10 || byteLength > 64) {
    throw new CryptoError("INVALID_INPUT", "TOTP secret length must be between 10 and 64 bytes.");
  }
  return toBase32(randomBytes(byteLength));
}

/** Builds an `otpauth://totp/...` URI compatible with Ente Auth, Aegis, and Google Authenticator. */
export function buildOtpAuthUri(params: OtpAuthUriParams): string {
  const digits = params.digits ?? DEFAULT_DIGITS;
  const period = params.period ?? DEFAULT_PERIOD_SECONDS;
  const issuer = params.issuer.trim();
  const account = params.accountName.trim();
  const secret = params.secret.toUpperCase().replace(/[\s=-]/g, "");

  // Validate Base32 secret before producing URI.
  fromBase32(secret);

  if (!issuer || !account) {
    throw new CryptoError("INVALID_INPUT", "Issuer and accountName are required for otpauth URI.");
  }

  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const query = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: String(digits),
    period: String(period),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

function encodeCounter(counter: number): Bytes {
  const buf = new Uint8Array(new ArrayBuffer(8));
  const view = new DataView(buf.buffer);
  const high = Math.floor(counter / 0x1_0000_0000);
  const low = counter >>> 0;
  view.setUint32(0, high, false);
  view.setUint32(4, low, false);
  return buf;
}

async function hotp(secretBytes: Bytes, counter: number, digits: 6 | 8): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, encodeCounter(counter)));
  const offset = (mac[mac.length - 1] ?? 0) & 0x0f;
  const binary =
    (((mac[offset] ?? 0) & 0x7f) << 24) |
    (((mac[offset + 1] ?? 0) & 0xff) << 16) |
    (((mac[offset + 2] ?? 0) & 0xff) << 8) |
    ((mac[offset + 3] ?? 0) & 0xff);
  const code = binary % 10 ** digits;
  return String(code).padStart(digits, "0");
}

/** Generates a TOTP code for the given Base32 secret and timestamp (ms). */
export async function generateTotpCode(
  secretBase32: string,
  timestampMs: number = Date.now(),
  options: TotpOptions = {},
): Promise<string> {
  const digits = options.digits ?? DEFAULT_DIGITS;
  const period = options.period ?? DEFAULT_PERIOD_SECONDS;
  if (!Number.isFinite(timestampMs) || timestampMs < 0) {
    throw new CryptoError("INVALID_INPUT", "Timestamp must be a non-negative finite number.");
  }
  if (!Number.isSafeInteger(period) || period <= 0) {
    throw new CryptoError("INVALID_INPUT", "TOTP period must be a positive integer.");
  }
  const secretBytes = fromBase32(secretBase32);
  const counter = Math.floor(Math.floor(timestampMs / 1000) / period);
  return hotp(secretBytes, counter, digits);
}

/**
 * Verifies a user-provided TOTP code against a Base32 secret with a symmetric
 * step tolerance window (defaults to ±1 step of 30s).
 */
export async function verifyTotpCode(
  secretBase32: string,
  code: string,
  options: VerifyTotpOptions = {},
): Promise<boolean> {
  return (await matchTotpStep(secretBase32, code, options)) !== null;
}

export async function matchTotpStep(
  secretBase32: string,
  code: string,
  options: VerifyTotpOptions = {},
): Promise<number | null> {
  const digits = options.digits ?? DEFAULT_DIGITS;
  const period = options.period ?? DEFAULT_PERIOD_SECONDS;
  const window = options.window ?? DEFAULT_WINDOW;
  const timestampMs = options.timestampMs ?? Date.now();

  if (typeof code !== "string") return null;
  const cleaned = code.replace(/\s+/g, "");
  if (!/^\d+$/.test(cleaned) || cleaned.length !== digits) return null;
  if (!Number.isSafeInteger(window) || window < 0) {
    throw new CryptoError("INVALID_INPUT", "TOTP window must be a non-negative integer.");
  }

  const secretBytes = fromBase32(secretBase32);
  const baseCounter = Math.floor(Math.floor(timestampMs / 1000) / period);
  const providedBytes = utf8Encode(cleaned);

  let matched: number | null = null;
  for (let offset = -window; offset <= window; offset += 1) {
    const candidateCounter = baseCounter + offset;
    if (candidateCounter < 0) continue;
    const expected = await hotp(secretBytes, candidateCounter, digits);
    if (bytesEqual(providedBytes, utf8Encode(expected))) {
      matched = candidateCounter;
    }
  }
  return matched;
}
