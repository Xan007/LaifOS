import type { Argon2idParams, Bytes, RsaModulusLength } from "@laifos/crypto";
import type { VaultMeta, VaultSecrets } from "../schemas/vault.ts";
import type { EncryptedRepo } from "../storage/encrypted-repo.ts";
export interface UnlockedOfflineNote {
  readonly id: string;
  readonly createdAt: string;
  readonly text: string;
}

export interface SealedImportSummary {
  readonly journalEntries: number;
  readonly todos: number;
  readonly habitNotes: number;
}

export interface UnlockVaultResult {
  readonly meta: VaultMeta;
  readonly secrets: VaultSecrets;
  readonly offlineNotes: readonly UnlockedOfflineNote[];
  readonly sealedSummary: SealedImportSummary;
}

export interface VaultSessionOptions {
  readonly kdfParams?: Argon2idParams;
  readonly rsaModulusLength?: RsaModulusLength;
  readonly now?: () => Date;
}

export interface VaultBackupContext {
  readonly meta: VaultMeta;
  readonly secrets: VaultSecrets;
  readonly repo: EncryptedRepo;
  readonly backupKey: CryptoKey;
  readonly salt: Bytes;
}

export interface ActiveSession {
  meta: VaultMeta;
  secrets: VaultSecrets;
  salt: Bytes;
  masterKey: Bytes;
  dataKey: CryptoKey;
  backupKey: CryptoKey;
  authVerifier: Bytes;
  repo: EncryptedRepo;
}
