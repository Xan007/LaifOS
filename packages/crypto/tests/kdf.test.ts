import { describe, expect, it } from "vitest";
import {
  bytesEqual,
  createSalt,
  CryptoError,
  DEFAULT_KDF_PARAMS,
  deriveMasterKey,
  deriveSubkeys,
  encryptPayload,
  decryptPayload,
  utf8Decode,
  wipeBytes,
  type Argon2idParams,
} from "../src/index.ts";

const FAST_KDF: Argon2idParams = {
  v: 1,
  alg: "argon2id",
  memorySize: 1024,
  iterations: 1,
  parallelism: 1,
};

describe("kdf", () => {
  it("derives deterministic master key and subkeys for identical password and salt", async () => {
    const salt = createSalt();
    const mk1 = await deriveMasterKey("correct horse battery staple", salt, FAST_KDF);
    const mk2 = await deriveMasterKey("correct horse battery staple", salt, FAST_KDF);

    expect(mk1.byteLength).toBe(32);
    expect(bytesEqual(mk1, mk2)).toBe(true);

    const s1 = await deriveSubkeys(mk1);
    const s2 = await deriveSubkeys(mk2);
    expect(bytesEqual(s1.authVerifier, s2.authVerifier)).toBe(true);

    // dataKey from s1 must decrypt what dataKey from s2 encrypted.
    const env = await encryptPayload(s1.dataKey, "secret entry");
    const decrypted = await decryptPayload(s2.dataKey, env);
    expect(utf8Decode(decrypted)).toBe("secret entry");

    wipeBytes(mk1);
    wipeBytes(mk2);
    expect(mk1.every((b) => b === 0)).toBe(true);
  });

  it("produces distinct keys for different salts or different passwords", async () => {
    const saltA = createSalt();
    const saltB = createSalt();
    const mkBase = await deriveMasterKey("password-one", saltA, FAST_KDF);
    const mkDiffSalt = await deriveMasterKey("password-one", saltB, FAST_KDF);
    const mkDiffPass = await deriveMasterKey("password-two", saltA, FAST_KDF);

    expect(bytesEqual(mkBase, mkDiffSalt)).toBe(false);
    expect(bytesEqual(mkBase, mkDiffPass)).toBe(false);

    wipeBytes(mkBase);
    wipeBytes(mkDiffSalt);
    wipeBytes(mkDiffPass);
  });

  it("keeps dataKey and backupKey domain-separated", async () => {
    const salt = createSalt();
    const mk = await deriveMasterKey("domain-sep-test", salt, FAST_KDF);
    const { dataKey, backupKey } = await deriveSubkeys(mk);

    const env = await encryptPayload(dataKey, "record data");
    await expect(decryptPayload(backupKey, env)).rejects.toMatchObject({
      name: "CryptoError",
      code: "CORRUPTED_ENVELOPE",
    });

    wipeBytes(mk);
  });

  it("rejects out-of-bounds KDF parameters to prevent DoS", async () => {
    const salt = createSalt();
    const abusive: Argon2idParams = {
      v: 1,
      alg: "argon2id",
      memorySize: 512_000,
      iterations: 10,
      parallelism: 1,
    };

    await expect(deriveMasterKey("pw", salt, abusive)).rejects.toThrow(CryptoError);
    await expect(deriveMasterKey("pw", salt, abusive)).rejects.toMatchObject({
      code: "INVALID_KDF_PARAMS",
    });
  });

  it("works end-to-end with DEFAULT_KDF_PARAMS (64 MiB, t=3, p=1)", async () => {
    const salt = createSalt();
    const mk = await deriveMasterKey("laifos-default-check", salt, DEFAULT_KDF_PARAMS);
    expect(mk.byteLength).toBe(32);
    wipeBytes(mk);
  });
});
