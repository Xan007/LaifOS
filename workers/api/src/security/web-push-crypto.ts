import { createVapidAuthHeader } from "./vapid.ts";

const textEncoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0;
  for (const arr of arrays) total += arr.length;
  const buffer = new ArrayBuffer(total);
  const out = new Uint8Array(buffer);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

async function hkdfExpand(
  prk: Uint8Array<ArrayBuffer>,
  info: Uint8Array<ArrayBuffer>,
  length: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey("raw", prk, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const input = concatBytes(info, new Uint8Array([1]));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, input));
  const out = new Uint8Array(new ArrayBuffer(length));
  out.set(sig.slice(0, length));
  return out;
}

async function hkdfExtract(
  salt: Uint8Array<ArrayBuffer>,
  ikm: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey("raw", salt, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, ikm));
}

export async function hashDeviceToken(token: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", textEncoder.encode(token)));
  return toBase64Url(digest);
}

/**
 * Encrypts a Web Push payload using RFC 8291 (`aes128gcm`) with pure Web Crypto API.
 * Compatible with Cloudflare Workers runtime (zero Node-only dependencies).
 */
export async function encryptWebPushPayload(
  payload: Uint8Array,
  p256dhBase64Url: string,
  authBase64Url: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const receiverPublicKeyBytes = fromBase64Url(p256dhBase64Url);
  const authSecret = fromBase64Url(authBase64Url);
  if (receiverPublicKeyBytes.length !== 65 || receiverPublicKeyBytes[0] !== 0x04) {
    throw new Error("INVALID_SUBSCRIPTION_P256DH");
  }
  if (authSecret.length !== 16) {
    throw new Error("INVALID_SUBSCRIPTION_AUTH");
  }

  const receiverKey = await crypto.subtle.importKey(
    "raw",
    receiverPublicKeyBytes,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );

  const localKeyPair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const localPublicKeyBytes = new Uint8Array(await crypto.subtle.exportKey("raw", localKeyPair.publicKey));
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: receiverKey }, localKeyPair.privateKey, 256),
  );

  // RFC 8291 section 3.3: IKM derivation
  const keyInfo = concatBytes(
    textEncoder.encode("WebPush: info\0"),
    receiverPublicKeyBytes,
    localPublicKeyBytes,
  );
  const authPrk = await hkdfExtract(authSecret, sharedSecret);
  const ikm = await hkdfExpand(authPrk, keyInfo, 32);

  // RFC 8188 content encryption
  const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const prk = await hkdfExtract(salt, ikm);
  const cek = await hkdfExpand(prk, concatBytes(textEncoder.encode("Content-Encoding: aes128gcm\0")), 16);
  const nonce = await hkdfExpand(prk, concatBytes(textEncoder.encode("Content-Encoding: nonce\0")), 12);

  const contentKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  // Add RFC 8188 delimiter byte 0x02 for final record
  const paddedPayload = concatBytes(payload, new Uint8Array([0x02]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, contentKey, paddedPayload),
  );

  // RFC 8188 header: salt (16) || rs (4, BE) || idlen (1) || keyid (65)
  const recordSize = 4096;
  const header = new Uint8Array(new ArrayBuffer(16 + 4 + 1 + localPublicKeyBytes.length));
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, recordSize, false);
  header[20] = localPublicKeyBytes.length;
  header.set(localPublicKeyBytes, 21);

  return concatBytes(header, ciphertext);
}

export async function sendWebPushNotification(options: {
  endpoint: string;
  p256dh: string;
  auth: string;
  payload: { title: string; body: string; url: string };
  publicKey: string;
  privateKey: string;
  subject: string;
  ttlSeconds?: number;
}): Promise<{ ok: boolean; status: number; expired: boolean }> {
  const vapid = await createVapidAuthHeader({
    endpoint: options.endpoint,
    publicKey: options.publicKey,
    privateKey: options.privateKey,
    subject: options.subject,
    ttlSeconds: options.ttlSeconds,
  });
  const encodedPayload = textEncoder.encode(JSON.stringify(options.payload));
  const encryptedBody = await encryptWebPushPayload(encodedPayload, options.p256dh, options.auth);

  const res = await fetch(options.endpoint, {
    method: "POST",
    headers: {
      Authorization: vapid.authorization,
      "Crypto-Key": vapid.cryptoKey,
      TTL: vapid.ttl,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
    },
    body: encryptedBody,
    redirect: "error",
  }).catch(() => null);

  if (!res) {
    return { ok: false, status: 0, expired: false };
  }
  const expired = res.status === 404 || res.status === 410;
  return { ok: res.ok, status: res.status, expired };
}
