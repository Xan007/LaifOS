import { describe, expect, it } from "vitest";
import {
  createSalt,
  deriveMasterKey,
  deriveSubkeys,
  packBackup,
  readBackupHeader,
  unpackBackup,
  utf8Decode,
  utf8Encode,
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

interface SampleVaultBackup {
  readonly journal: readonly { id: string; body: string }[];
  readonly limits: readonly string[];
}

describe("vault-file (.laifos)", () => {
  it("packs and unpacks a backup with matching password", async () => {
    const password = "mi-frase-secreta-de-prueba";
    const salt = createSalt();
    const mk = await deriveMasterKey(password, salt, FAST_KDF);
    const { backupKey } = await deriveSubkeys(mk);
    wipeBytes(mk);

    const payload: SampleVaultBackup = {
      journal: [{ id: "j-1", body: "Primer día con calma." }],
      limits: ["No trabajar después de las 7 pm"],
    };

    const fileBytes = await packBackup(backupKey, salt, FAST_KDF, payload, {
      now: () => new Date("2026-12-20T05:00:00.000Z"),
    });

    const header = readBackupHeader(fileBytes);
    expect(header.format).toBe("laifos-backup");
    expect(header.v).toBe(1);
    expect(header.createdAt).toBe("2026-12-20T05:00:00.000Z");

    const unpacked = await unpackBackup<SampleVaultBackup>(password, fileBytes);
    expect(unpacked).toEqual(payload);
  });

  it("rejects wrong password with INVALID_PASSWORD", async () => {
    const salt = createSalt();
    const mk = await deriveMasterKey("right-password", salt, FAST_KDF);
    const { backupKey } = await deriveSubkeys(mk);
    wipeBytes(mk);

    const fileBytes = await packBackup(backupKey, salt, FAST_KDF, { ok: true });

    await expect(unpackBackup("wrong-password", fileBytes)).rejects.toMatchObject({
      name: "CryptoError",
      code: "INVALID_PASSWORD",
    });
  });

  it("rejects truncated or corrupted files with INVALID_BACKUP", async () => {
    const salt = createSalt();
    const mk = await deriveMasterKey("pw", salt, FAST_KDF);
    const { backupKey } = await deriveSubkeys(mk);
    wipeBytes(mk);

    const fileBytes = await packBackup(backupKey, salt, FAST_KDF, { ok: true });
    const truncated = fileBytes.subarray(0, Math.floor(fileBytes.byteLength / 2));

    await expect(unpackBackup("pw", truncated)).rejects.toMatchObject({
      name: "CryptoError",
      code: "INVALID_BACKUP",
    });

    await expect(unpackBackup("pw", utf8Encode('{"not":"a-backup"}'))).rejects.toMatchObject({
      name: "CryptoError",
      code: "INVALID_BACKUP",
    });
  });

  it("detects header tampering via AAD binding", async () => {
    const password = "header-aad-password";
    const salt = createSalt();
    const mk = await deriveMasterKey(password, salt, FAST_KDF);
    const { backupKey } = await deriveSubkeys(mk);
    wipeBytes(mk);

    const fileBytes = await packBackup(backupKey, salt, FAST_KDF, { ok: true }, {
      now: () => new Date("2026-12-20T05:00:00.000Z"),
    });

    const modified = utf8Decode(fileBytes).replace(
      "2026-12-20T05:00:00.000Z",
      "2026-12-21T05:00:00.000Z",
    );

    await expect(unpackBackup(password, utf8Encode(modified))).rejects.toMatchObject({
      name: "CryptoError",
      code: "INVALID_PASSWORD",
    });
  });
});
