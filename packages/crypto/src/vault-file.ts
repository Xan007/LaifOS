/**
 * Encrypted `.laifos` backup container format (v1).
 *
 * The file is a versioned JSON envelope stored as UTF-8 bytes so it stays
 * inspectable at the header level (format, version, createdAt, KDF params,
 * salt) while keeping all user data encrypted under `backupKey` (AES-256-GCM)
 * with AAD bound to format, version, and creation timestamp.
 */

import {
  bytesToJson,
  fromBase64Url,
  jsonToBytes,
  toBase64Url,
  utf8Decode,
  utf8Encode,
  wipeBytes,
  type Bytes,
} from "./encoding.ts";
import { CryptoError } from "./errors.ts";
import {
  assertValidKdfParams,
  deriveMasterKey,
  deriveSubkeys,
  type Argon2idParams,
} from "./kdf.ts";
import { decryptPayload, encryptPayload, isAeadEnvelope, type AeadEnvelope } from "./aead.ts";

export const BACKUP_FORMAT = "laifos-backup" as const;
export const BACKUP_VERSION = 1 as const;
export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;

export interface BackupHeader {
  readonly format: typeof BACKUP_FORMAT;
  readonly v: typeof BACKUP_VERSION;
  readonly createdAt: string;
  readonly kdf: Argon2idParams;
  /** Argon2id salt encoded as Base64URL. */
  readonly salt: string;
}

export interface BackupFile extends BackupHeader {
  readonly envelope: AeadEnvelope;
}

export interface PackBackupOptions {
  readonly now?: () => Date;
}

function buildBackupAad(createdAt: string): string {
  return `laifos-v1|backup|v${BACKUP_VERSION}|${createdAt}`;
}

function parseBackupFile(fileBytes: Uint8Array): BackupFile {
  if (!(fileBytes instanceof Uint8Array) || fileBytes.byteLength === 0) {
    throw new CryptoError("INVALID_BACKUP", "Backup file is empty.");
  }
  if (fileBytes.byteLength > MAX_BACKUP_BYTES) {
    throw new CryptoError("BACKUP_TOO_LARGE", "Backup file exceeds the 64 MiB limit.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(utf8Decode(fileBytes));
  } catch {
    throw new CryptoError("INVALID_BACKUP", "Backup file is corrupted or not valid JSON.");
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw new CryptoError("INVALID_BACKUP", "Backup file must be a JSON object.");
  }

  const record = parsed as Record<string, unknown>;
  if (record.format !== BACKUP_FORMAT) {
    throw new CryptoError("INVALID_BACKUP", "File is not a valid .laifos backup.");
  }
  if (record.v !== BACKUP_VERSION) {
    throw new CryptoError("UNSUPPORTED_VERSION", "Unsupported backup format version.");
  }
  if (typeof record.createdAt !== "string" || record.createdAt.length === 0) {
    throw new CryptoError("INVALID_BACKUP", "Backup header is missing createdAt.");
  }
  if (typeof record.salt !== "string" || record.salt.length === 0) {
    throw new CryptoError("INVALID_BACKUP", "Backup header is missing salt.");
  }
  if (typeof record.kdf !== "object" || record.kdf === null) {
    throw new CryptoError("INVALID_BACKUP", "Backup header is missing KDF parameters.");
  }
  if (!isAeadEnvelope(record.envelope)) {
    throw new CryptoError("INVALID_BACKUP", "Backup file is missing a valid encrypted envelope.");
  }

  const kdf = record.kdf as Argon2idParams;
  assertValidKdfParams(kdf);

  return {
    format: BACKUP_FORMAT,
    v: BACKUP_VERSION,
    createdAt: record.createdAt,
    kdf,
    salt: record.salt,
    envelope: record.envelope,
  };
}

/** Extracts public backup metadata without decrypting the payload. */
export function readBackupHeader(fileBytes: Uint8Array): BackupHeader {
  const file = parseBackupFile(fileBytes);
  return {
    format: file.format,
    v: file.v,
    createdAt: file.createdAt,
    kdf: file.kdf,
    salt: file.salt,
  };
}

/**
 * Encrypts and packs a backup payload into UTF-8 `.laifos` file bytes.
 */
export async function packBackup<T>(
  backupKey: CryptoKey,
  salt: Uint8Array,
  kdfParams: Argon2idParams,
  payload: T,
  options: PackBackupOptions = {},
): Promise<Bytes> {
  if (salt.byteLength < 16) {
    throw new CryptoError("INVALID_INPUT", "Backup salt must be at least 16 bytes.");
  }
  assertValidKdfParams(kdfParams);

  const createdAt = (options.now ?? (() => new Date()))().toISOString();
  const plaintext = bytesToJson(payload);

  let envelope: AeadEnvelope;
  try {
    envelope = await encryptPayload(backupKey, plaintext, buildBackupAad(createdAt));
  } finally {
    wipeBytes(plaintext);
  }

  const file: BackupFile = {
    format: BACKUP_FORMAT,
    v: BACKUP_VERSION,
    createdAt,
    kdf: {
      v: kdfParams.v,
      alg: kdfParams.alg,
      memorySize: kdfParams.memorySize,
      iterations: kdfParams.iterations,
      parallelism: kdfParams.parallelism,
    },
    salt: toBase64Url(salt),
    envelope,
  };

  const bytes = utf8Encode(JSON.stringify(file));
  if (bytes.byteLength > MAX_BACKUP_BYTES) {
    throw new CryptoError("BACKUP_TOO_LARGE", "Backup file exceeds the 64 MiB limit.");
  }
  return bytes;
}

/**
 * Verifies integrity and unpacks a `.laifos` backup file using the vault password.
 * Throws `INVALID_PASSWORD` when the password is wrong or authentication fails,
 * and `INVALID_BACKUP` / `UNSUPPORTED_VERSION` for corrupted or unknown files.
 */
export async function unpackBackup<T>(password: string, fileBytes: Uint8Array): Promise<T> {
  const file = parseBackupFile(fileBytes);
  let salt: Bytes;
  try {
    salt = fromBase64Url(file.salt);
  } catch {
    throw new CryptoError("INVALID_BACKUP", "Backup header contains an invalid salt.");
  }
  if (salt.byteLength < 16) {
    throw new CryptoError("INVALID_BACKUP", "Backup salt is too short.");
  }

  const masterKey = await deriveMasterKey(password, salt, file.kdf);
  let authVerifier: Bytes | undefined;
  try {
    const subkeys = await deriveSubkeys(masterKey);
    authVerifier = subkeys.authVerifier;

    let plaintext: Bytes;
    try {
      plaintext = await decryptPayload(
        subkeys.backupKey,
        file.envelope,
        buildBackupAad(file.createdAt),
      );
    } catch {
      throw new CryptoError(
        "INVALID_PASSWORD",
        "Could not decrypt backup: wrong password or corrupted file.",
      );
    }

    try {
      return jsonToBytes<T>(plaintext);
    } catch {
      throw new CryptoError("INVALID_BACKUP", "Decrypted backup payload is not valid JSON.");
    } finally {
      wipeBytes(plaintext);
    }
  } finally {
    wipeBytes(masterKey);
    wipeBytes(authVerifier);
  }
}
