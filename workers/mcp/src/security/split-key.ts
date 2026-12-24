import {
  bytesEqual,
  decryptPayload,
  encryptPayload,
  fromBase64Url,
  importAesGcmKey,
  randomBytes,
  sha256,
  toBase64Url,
  toOwnedBytes,
  utf8Decode,
  utf8Encode,
  wipeBytes,
  type AeadEnvelope,
} from "@laifos/crypto";
import { z } from "zod";

const delegatedBundleSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("d1"),
    dataKeyB64: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  }),
  z.object({
    kind: z.literal("dropbox"),
    dataKeyB64: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    dropboxRefreshToken: z.string().min(10).max(2048),
    dropboxClientId: z.string().min(4).max(256),
  }),
]);

export type DelegatedBundle = z.infer<typeof delegatedBundleSchema>;

export type UnwrappedDelegatedSession =
  | { readonly kind: "d1"; readonly dataKey: CryptoKey }
  | {
      readonly kind: "dropbox";
      readonly dataKey: CryptoKey;
      readonly dropboxRefreshToken: string;
      readonly dropboxClientId: string;
    };

export const TOKEN_PREFIX = {
  code: "lc1",
  access: "la1",
  refresh: "lr1",
} as const;

export type TokenKind = keyof typeof TOKEN_PREFIX;

const wrappedEnvelopeSchema = z.object({
  v: z.literal(1),
  alg: z.literal("AES-256-GCM"),
  iv: z.string().regex(/^[A-Za-z0-9_-]{16}$/),
  ct: z.string().min(22).max(8192).regex(/^[A-Za-z0-9_-]+$/),
});

export function isValidSecret(value: unknown): value is string {
  return typeof value === "string" && value.trim().length >= 32;
}

export async function hashOpaqueId(id: string): Promise<string> {
  return toBase64Url(await sha256(utf8Encode(id)));
}

/** Generates a 32-byte random grant secret (never stored in D1). */
export function generateGrantSecret(): string {
  return toBase64Url(randomBytes(32));
}

/** Formats an opaque split-key token: `<prefix>.<tokenId>.<grantSecret>`. */
export async function issueSplitToken(
  kind: TokenKind,
  grantSecret: string,
): Promise<{ token: string; idHash: string }> {
  const tokenId = toBase64Url(randomBytes(24));
  const idHash = await hashOpaqueId(tokenId);
  return {
    token: `${TOKEN_PREFIX[kind]}.${tokenId}.${grantSecret}`,
    idHash,
  };
}

/** Parses and validates a split-key token without revealing which part failed. */
export function parseSplitToken(
  kind: TokenKind,
  rawToken: string,
): { tokenId: string; grantSecret: string } | null {
  const parts = rawToken.split(".");
  if (parts.length !== 3) return null;
  const [prefix, tokenId, grantSecret] = parts;
  if (prefix !== TOKEN_PREFIX[kind]) return null;
  if (!tokenId || !/^[A-Za-z0-9_-]{24,64}$/.test(tokenId)) return null;
  if (!grantSecret || !/^[A-Za-z0-9_-]{32,64}$/.test(grantSecret)) return null;
  return { tokenId, grantSecret };
}

/**
 * Derives an AES-256-GCM Key Encryption Key (KEK) from TWO independent halves:
 * - Half 1: `serverKekSecret` (Cloudflare Worker Secret, never in D1)
 * - Half 2: `grantSecret` (embedded only in Gemini's OAuth token, never in D1)
 */
async function deriveSplitKek(
  serverKekSecret: string,
  grantSecret: string,
  grantId: string,
): Promise<CryptoKey> {
  if (!isValidSecret(serverKekSecret)) {
    throw new Error("Invalid MCP_KEK_SECRET.");
  }
  const serverBytes = utf8Encode(serverKekSecret.trim());
  const clientBytes = fromBase64Url(grantSecret);
  const ikm = new Uint8Array(serverBytes.byteLength + clientBytes.byteLength);
  ikm.set(serverBytes, 0);
  ikm.set(clientBytes, serverBytes.byteLength);

  try {
    const hkdfKey = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
    const salt = await sha256(utf8Encode(`laifos-mcp-v1|salt|${grantId}`));
    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt,
        info: utf8Encode(`laifos-mcp-v1|kek|${grantId}`),
      },
      hkdfKey,
      256,
    );
    const kekBytes = toOwnedBytes(new Uint8Array(derivedBits));
    try {
      return await importAesGcmKey(kekBytes, false);
    } finally {
      wipeBytes(kekBytes);
      wipeBytes(salt);
    }
  } finally {
    wipeBytes(ikm);
    wipeBytes(clientBytes);
  }
}

function buildWrapAad(grantId: string, vaultId: string): string {
  return `laifos-mcp-v1|grant|${grantId}|${vaultId}`;
}

/** Wraps raw 32-byte vault `dataKey` with the Split-Key KEK for D1 storage. */
export async function wrapDelegatedDataKey(params: {
  rawDataKey: Uint8Array;
  serverKekSecret: string;
  grantSecret: string;
  grantId: string;
  vaultId: string;
}): Promise<string> {
  if (params.rawDataKey.byteLength !== 32) {
    throw new Error("Delegated dataKey must be exactly 32 bytes.");
  }
  const kek = await deriveSplitKek(params.serverKekSecret, params.grantSecret, params.grantId);
  const envelope = await encryptPayload(
    kek,
    params.rawDataKey,
    buildWrapAad(params.grantId, params.vaultId),
  );
  return JSON.stringify(envelope);
}

/** Unwraps `dataKey` into a non-extractable Web Crypto `CryptoKey` for a single request. */
export async function unwrapDelegatedDataKey(params: {
  wrappedJson: string;
  serverKekSecret: string;
  grantSecret: string;
  grantId: string;
  vaultId: string;
}): Promise<CryptoKey> {
  const session = await unwrapDelegatedBundle(params);
  return session.dataKey;
}

/** Wraps a D1 or Dropbox delegated bundle with the Split-Key KEK. */
export async function wrapDelegatedBundle(params: {
  bundle: DelegatedBundle;
  serverKekSecret: string;
  grantSecret: string;
  grantId: string;
  vaultId: string;
}): Promise<string> {
  const validated = delegatedBundleSchema.parse(params.bundle);
  const kek = await deriveSplitKek(params.serverKekSecret, params.grantSecret, params.grantId);
  const payload = utf8Encode(JSON.stringify(validated));
  try {
    const envelope = await encryptPayload(
      kek,
      payload,
      buildWrapAad(params.grantId, params.vaultId),
    );
    return JSON.stringify(envelope);
  } finally {
    wipeBytes(payload);
  }
}

/** Unwraps either a legacy raw 32-byte key or a JSON DelegatedBundle into a session. */
export async function unwrapDelegatedBundle(params: {
  wrappedJson: string;
  serverKekSecret: string;
  grantSecret: string;
  grantId: string;
  vaultId: string;
}): Promise<UnwrappedDelegatedSession> {
  const envelope: AeadEnvelope = wrappedEnvelopeSchema.parse(JSON.parse(params.wrappedJson));
  const kek = await deriveSplitKek(params.serverKekSecret, params.grantSecret, params.grantId);
  const raw = await decryptPayload(kek, envelope, buildWrapAad(params.grantId, params.vaultId));
  try {
    if (raw.byteLength === 32) {
      return { kind: "d1", dataKey: await importAesGcmKey(raw, false) };
    }
    const parsed = delegatedBundleSchema.parse(JSON.parse(utf8Decode(raw)));
    const keyBytes = fromBase64Url(parsed.dataKeyB64);
    try {
      const dataKey = await importAesGcmKey(keyBytes, false);
      if (parsed.kind === "dropbox") {
        return {
          kind: "dropbox",
          dataKey,
          dropboxRefreshToken: parsed.dropboxRefreshToken,
          dropboxClientId: parsed.dropboxClientId,
        };
      }
      return { kind: "d1", dataKey };
    } finally {
      wipeBytes(keyBytes);
    }
  } finally {
    wipeBytes(raw);
  }
}

/** Verifies PKCE S256 (`BASE64URL(SHA256(code_verifier)) === code_challenge`). */
export async function verifyPkceS256(codeVerifier: string, codeChallenge: string): Promise<boolean> {
  if (codeVerifier.length < 43 || codeVerifier.length > 128) return false;
  if (!/^[A-Za-z0-9._~-]+$/.test(codeVerifier)) return false;
  try {
    const computed = await sha256(utf8Encode(codeVerifier));
    const expected = fromBase64Url(codeChallenge);
    return bytesEqual(computed, expected);
  } catch {
    return false;
  }
}

const ALLOWED_GOOGLE_SUFFIXES = [
  ".google.com",
  ".googleusercontent.com",
  ".googleapis.com",
] as const;

/**
 * Validates that an OAuth redirect URI belongs strictly to Google's
 * HTTPS OAuth relay domains (or explicitly configured extra test origins).
 */
export function isAllowedRedirectUri(uri: string, extraOriginsCsv?: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    return false;
  }
  if (parsed.hash) return false;

  const extraOrigins = (extraOriginsCsv ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (extraOrigins.includes(parsed.origin)) {
    return parsed.protocol === "https:" || parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  }

  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  return ALLOWED_GOOGLE_SUFFIXES.some((suffix) => host.endsWith(suffix));
}
