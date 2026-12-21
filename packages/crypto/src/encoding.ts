/**
 * Binary encoding and buffer utilities.
 *
 * Uses only standard Web APIs (TextEncoder, TextDecoder, btoa, atob,
 * crypto.getRandomValues) so it works identically in browsers,
 * Node 22+, and Cloudflare Workers.
 */

import { CryptoError } from "./errors.ts";

/** Bytes backed by an unshared ArrayBuffer (required by Web Crypto BufferSource). */
export type Bytes = Uint8Array<ArrayBuffer>;

const B64_CHUNK_SIZE = 0x8000;
const MAX_RANDOM_BYTES_PER_CALL = 65_536;
const BASE64_PATTERN = /^[A-Za-z0-9+/]*={0,2}$/;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]*$/;
const HEX_PATTERN = /^(?:[0-9a-fA-F]{2})*$/;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: true });

export function toOwnedBytes(view: Uint8Array): Bytes {
  const copy = new Uint8Array(new ArrayBuffer(view.byteLength));
  copy.set(view);
  return copy;
}

export function utf8Encode(text: string): Bytes {
  return toOwnedBytes(textEncoder.encode(text));
}

export function utf8Decode(bytes: Uint8Array): string {
  try {
    return textDecoder.decode(bytes);
  } catch {
    throw new CryptoError("INVALID_INPUT", "Invalid UTF-8 byte sequence.");
  }
}

export function utf8ByteLength(text: string): number {
  let length = 0;
  for (const ch of text) {
    const point = ch.codePointAt(0) ?? 0;
    length += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
  }
  return length;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += B64_CHUNK_SIZE) {
    binary += String.fromCharCode(...bytes.subarray(i, i + B64_CHUNK_SIZE));
  }
  return btoa(binary);
}

export function fromBase64(value: string): Bytes {
  if (typeof value !== "string" || value.length % 4 !== 0 || !BASE64_PATTERN.test(value)) {
    throw new CryptoError("INVALID_INPUT", "Invalid Base64 string.");
  }
  try {
    const binary = atob(value);
    const out = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    throw new CryptoError("INVALID_INPUT", "Invalid Base64 string.");
  }
}

export function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function fromBase64Url(value: string): Bytes {
  if (typeof value !== "string" || !BASE64URL_PATTERN.test(value) || value.length % 4 === 1) {
    throw new CryptoError("INVALID_INPUT", "Invalid Base64URL string.");
  }
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const paddingLength = (4 - (normalized.length % 4)) % 4;
  return fromBase64(normalized + "=".repeat(paddingLength));
}

export function toHex(bytes: Uint8Array): string {
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  }
  return hex;
}

export function fromHex(hex: string): Bytes {
  if (typeof hex !== "string" || !HEX_PATTERN.test(hex)) {
    throw new CryptoError("INVALID_INPUT", "Invalid hexadecimal string.");
  }
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function concatBytes(...parts: readonly Uint8Array[]): Bytes {
  let total = 0;
  for (const part of parts) {
    total += part.byteLength;
  }
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

/** Constant-time byte comparison to reduce timing side channels. */
export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < a.byteLength; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export function randomBytes(length: number): Bytes {
  if (!Number.isSafeInteger(length) || length < 0) {
    throw new CryptoError("INVALID_INPUT", "Random byte length must be a non-negative integer.");
  }
  const out = new Uint8Array(new ArrayBuffer(length));
  for (let offset = 0; offset < length; offset += MAX_RANDOM_BYTES_PER_CALL) {
    const end = Math.min(offset + MAX_RANDOM_BYTES_PER_CALL, length);
    crypto.getRandomValues(out.subarray(offset, end));
  }
  return out;
}

/**
 * Best-effort overwrite of sensitive byte buffers in memory.
 * Note: JavaScript GC may still retain prior copies, so this reduces
 * exposure window rather than guaranteeing physical erasure.
 */
export function wipeBytes(buf: Uint8Array | null | undefined): void {
  if (!buf) return;
  buf.fill(0);
}

export function bytesToJson(value: unknown): Bytes {
  return utf8Encode(JSON.stringify(value));
}

export function jsonToBytes<T>(bytes: Uint8Array): T {
  try {
    return JSON.parse(utf8Decode(bytes)) as T;
  } catch (error) {
    if (error instanceof CryptoError) throw error;
    throw new CryptoError("INVALID_INPUT", "Invalid JSON payload.");
  }
}
