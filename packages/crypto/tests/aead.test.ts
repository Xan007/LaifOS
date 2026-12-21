import { describe, expect, it } from "vitest";
import {
  decryptPayload,
  encryptPayload,
  fromBase64Url,
  importAesGcmKey,
  randomBytes,
  toBase64Url,
  utf8Decode,
  type AeadEnvelope,
} from "../src/index.ts";

describe("aead", () => {
  it("encrypts and decrypts payloads with a versioned envelope and fresh IVs", async () => {
    const key = await importAesGcmKey(randomBytes(32));
    const plaintext = "Hoy fue un día tranquilo.";

    const env1 = await encryptPayload(key, plaintext, "journal:entry-1");
    const env2 = await encryptPayload(key, plaintext, "journal:entry-1");

    expect(env1.v).toBe(1);
    expect(env1.alg).toBe("AES-256-GCM");
    expect(env1.iv).not.toBe(env2.iv);
    expect(fromBase64Url(env1.iv).byteLength).toBe(12);

    const out = await decryptPayload(key, env1, "journal:entry-1");
    expect(utf8Decode(out)).toBe(plaintext);
  });

  it("fails when a single byte of the ciphertext is tampered", async () => {
    const key = await importAesGcmKey(randomBytes(32));
    const env = await encryptPayload(key, "integrity check");

    const ctBytes = fromBase64Url(env.ct);
    ctBytes[0] = (ctBytes[0] ?? 0) ^ 0x01;
    const tampered: AeadEnvelope = { ...env, ct: toBase64Url(ctBytes) };

    await expect(decryptPayload(key, tampered)).rejects.toMatchObject({
      name: "CryptoError",
      code: "CORRUPTED_ENVELOPE",
    });
  });

  it("fails when a single byte of the IV is tampered", async () => {
    const key = await importAesGcmKey(randomBytes(32));
    const env = await encryptPayload(key, "iv integrity check");

    const ivBytes = fromBase64Url(env.iv);
    ivBytes[ivBytes.byteLength - 1] = (ivBytes[ivBytes.byteLength - 1] ?? 0) ^ 0x80;
    const tampered: AeadEnvelope = { ...env, iv: toBase64Url(ivBytes) };

    await expect(decryptPayload(key, tampered)).rejects.toMatchObject({
      name: "CryptoError",
      code: "CORRUPTED_ENVELOPE",
    });
  });

  it("fails with AAD_MISMATCH when AAD differs", async () => {
    const key = await importAesGcmKey(randomBytes(32));
    const env = await encryptPayload(key, "bound payload", "journal:123");

    await expect(decryptPayload(key, env, "journal:456")).rejects.toMatchObject({
      name: "CryptoError",
      code: "AAD_MISMATCH",
    });

    await expect(decryptPayload(key, env)).rejects.toMatchObject({
      name: "CryptoError",
      code: "CORRUPTED_ENVELOPE",
    });
  });
});
