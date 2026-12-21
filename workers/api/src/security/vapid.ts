function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/**
 * Builds a VAPID `Authorization` header (RFC 8292) using Web Crypto ES256.
 * Accepts a raw 32-byte P-256 private scalar `d` and uncompressed 65-byte public key
 * both encoded in Base64URL.
 */
export async function createVapidAuthHeader(options: {
  endpoint: string;
  publicKey: string;
  privateKey: string;
  subject: string;
  ttlSeconds?: number;
}): Promise<{ authorization: string; cryptoKey: string; ttl: string }> {
  const audience = new URL(options.endpoint).origin;
  const pubBytes = fromBase64Url(options.publicKey);
  if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error("INVALID_VAPID_PUBLIC_KEY");
  }
  const x = toBase64Url(pubBytes.slice(1, 33));
  const y = toBase64Url(pubBytes.slice(33, 65));
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x, y, d: options.privateKey },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );

  const enc = new TextEncoder();
  const header = toBase64Url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const exp = Math.floor(Date.now() / 1000) + 12 * 60 * 60;
  const payload = toBase64Url(enc.encode(JSON.stringify({ aud: audience, exp, sub: options.subject })));
  const signingInput = `${header}.${payload}`;
  const sig = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      enc.encode(signingInput),
    ),
  );
  const jwt = `${signingInput}.${toBase64Url(sig)}`;
  return {
    authorization: `vapid t=${jwt}, k=${options.publicKey}`,
    cryptoKey: `p256ecdsa=${options.publicKey}`,
    ttl: String(options.ttlSeconds ?? 3600),
  };
}
