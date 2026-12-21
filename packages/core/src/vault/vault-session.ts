import { enqueueSealed } from "./seal.ts";
import {
  bytesEqual,
  createSalt,
  CryptoError,
  DEFAULT_KDF_PARAMS,
  deriveMasterKey,
  deriveSubkeys,
  exportPrivateKeyJwk,
  exportPublicKeySpki,
  fromBase64Url,
  generateSealedBoxKeyPair,
  sha256,
  toBase64Url,
  wipeBytes,
  type Argon2idParams,
  type Bytes,
  type RsaModulusLength,
} from "@laifos/crypto";
import {
  encryptedRecordSchema,
  offlineSealedPayloadSchema,
  vaultMetaSchema,
  vaultSecretsSchema,
  type EncryptedRecord,
  type OfflineSealedPayload,
  type OfflineSealedRecord,
  type VaultMeta,
  type VaultSecrets,
} from "../schemas/vault.ts";
import { EncryptedRepo } from "../storage/encrypted-repo.ts";
import type { VaultStorageAdapter } from "../storage/storage-adapter.ts";

import type { ActiveSession,VaultSessionOptions,UnlockVaultResult,VaultBackupContext } from "./session-types.ts";
export type { UnlockedOfflineNote,SealedImportSummary,VaultSessionOptions,UnlockVaultResult,VaultBackupContext } from "./session-types.ts";
import { VaultStaging,validateRecord } from "./staging.ts";
import { importSealed, drainOfflineQueue } from "./sealed-import.ts";
import { rekey } from "./rekey.ts";

export class VaultManager {
  private readonly storage: VaultStorageAdapter;
  private readonly defaultKdfParams: Argon2idParams;
  private readonly rsaModulusLength: RsaModulusLength;
  private readonly now: () => Date;
  private session: ActiveSession | null = null;

  constructor(storage: VaultStorageAdapter, options: VaultSessionOptions = {}) {
    this.storage = storage;
    storage.bindSessionKey(()=>this.session?.dataKey);
    this.defaultKdfParams = options.kdfParams ?? DEFAULT_KDF_PARAMS;
    this.rsaModulusLength = options.rsaModulusLength ?? 2048;
    this.now = options.now ?? (() => new Date());
  }

  async hasVault(): Promise<boolean> {
    return (await this.storage.getMeta()) !== null;
  }
  async getMeta(): Promise<VaultMeta | null> {
    const meta = await this.storage.getMeta();
    return meta ? vaultMetaSchema.parse(meta) : null;
  }
  isUnlocked(): boolean {
    return this.session !== null;
  }
  getRepo(): EncryptedRepo {
    if (!this.session) {
      throw new CryptoError("INVALID_KEY", "Vault is locked.");
    }
    return this.session.repo;
  }
  getAuthVerifierBase64(): string {
    if (!this.session) {
      throw new CryptoError("INVALID_KEY", "Vault is locked.");
    }
    return toBase64Url(this.session.authVerifier);
  }
  getDataKey(): CryptoKey {
    if (!this.session) {
      throw new CryptoError("INVALID_KEY", "Vault is locked.");
    }
    return this.session.dataKey;
  }
  /** Returns a copy of the active master key for local wrapping (e.g. WebAuthn PRF). */
  exportMasterKeyForWrapping(): Uint8Array {
    if (!this.session) {
      throw new CryptoError("INVALID_KEY", "Vault is locked.");
    }
    return this.session.masterKey.slice();
  }
  /** Unlocks the vault using a previously unwrapped master key verified against authVerifierHash. */
  async unlockWithMasterKey(masterKeyBytes: Uint8Array): Promise<UnlockVaultResult> {
    const rawMeta = await this.storage.getMeta();
    if (!rawMeta) {
      throw new CryptoError("INVALID_INPUT", "No vault exists on this device.");
    }
    const meta = vaultMetaSchema.parse(rawMeta);
    const salt = fromBase64Url(meta.salt);
    const masterKey = masterKeyBytes.slice();
    let authVerifier: Bytes | undefined;
    let completed = false;
    try {
      const subkeys = await deriveSubkeys(masterKey);
      authVerifier = subkeys.authVerifier;
      const candidateHash = await sha256(authVerifier);
      const expectedHash = fromBase64Url(meta.authVerifierHash);
      if (!bytesEqual(candidateHash, expectedHash)) {
        throw new CryptoError("INVALID_PASSWORD", "Invalid unwrapped master key.");
      }
      const repo = new EncryptedRepo(this.storage, () => subkeys.dataKey, this.now);
      const secrets = await repo.get("vault_secrets", vaultSecretsSchema, "secrets");
      if (!secrets) {
        throw new CryptoError("CORRUPTED_ENVELOPE", "Vault secrets record is missing.");
      }
      const { offlineNotes, sealedSummary } = await drainOfflineQueue(this.storage, secrets, repo);
      this.lockVault();
      this.session = {
        meta,
        secrets,
        salt,
        masterKey,
        dataKey: subkeys.dataKey,
        backupKey: subkeys.backupKey,
        authVerifier,
        repo: this.activeRepo(),
      };
      completed = true;
      return { meta, secrets, offlineNotes, sealedSummary };
    } finally {
      if (!completed) {
        wipeBytes(masterKey);
        wipeBytes(authVerifier);
      }
    }
  }
  async openRemoteSealedRecord(item: OfflineSealedRecord): Promise<boolean> {
    if (!this.session) {
      throw new CryptoError("INVALID_KEY", "Vault is locked.");
    }
    await importSealed(this.storage,this.session.secrets,this.session.repo,item,true);
    return true;
  }
  async restoreFromCloudSync(
    meta: VaultMeta,
    password: string,
    records: readonly EncryptedRecord[] | ((key: CryptoKey) => Promise<readonly EncryptedRecord[]>),
    blobs: import("../storage/storage-adapter.ts").StoredBlob[] = [],
    beforeCommit?: () => void,
  ): Promise<{ meta: VaultMeta; secrets: VaultSecrets }> {
    const salt = fromBase64Url(meta.salt);
    const masterKey = await deriveMasterKey(password, salt, meta.kdfParams);
    let authVerifier: Bytes | undefined;
    let completed = false;

    try {
      const subkeys = await deriveSubkeys(masterKey);
      authVerifier = subkeys.authVerifier;

      const verified = vaultMetaSchema.parse(meta);
      if (!bytesEqual(await sha256(authVerifier), fromBase64Url(meta.authVerifierHash)))
        throw new CryptoError("INVALID_PASSWORD", "Contraseña incorrecta.");
      if (typeof records === "function") records = await records(subkeys.dataKey);
      let secrets: VaultSecrets | undefined;
      for (const record of records) {
        const data = await validateRecord(subkeys.dataKey, encryptedRecordSchema.parse(record));
        if (record.entityType === "vault_secrets") secrets = vaultSecretsSchema.parse(data);
      }
      if (!secrets)
        throw new CryptoError("CORRUPTED_ENVELOPE","Invalid cloud vault.");
      beforeCommit?.();
      await this.storage.replaceVault(verified, records, undefined, true, blobs);

      this.lockVault();
      this.session = {
        meta,
        secrets,
        salt,
        masterKey,
        dataKey: subkeys.dataKey,
        backupKey: subkeys.backupKey,
        authVerifier,
        repo:this.activeRepo(),
      };
      completed = true;
      return { meta, secrets };
    } finally {
      if (!completed) {
        wipeBytes(masterKey);
        wipeBytes(authVerifier);
      }
    }
  }
  getBackupContext(): VaultBackupContext {
    if (!this.session) {
      throw new CryptoError("INVALID_KEY", "Vault is locked.");
    }
    return {
      meta: this.session.meta,
      secrets: this.session.secrets,
      repo: this.session.repo,
      backupKey: this.session.backupKey,
      salt: this.session.salt,
    };
  }

  async createVault(
    password: string,
    options: { kdfParams?: Argon2idParams } = {},
  ): Promise<{ meta: VaultMeta; secrets: VaultSecrets }> {
    const kdfParams = options.kdfParams ?? this.defaultKdfParams;
    const salt = createSalt();
    const masterKey = await deriveMasterKey(password, salt, kdfParams);
    let authVerifier: Bytes | undefined;
    let completed = false;

    try {
      const subkeys = await deriveSubkeys(masterKey);
      authVerifier = subkeys.authVerifier;

      const keyPair = await generateSealedBoxKeyPair(this.rsaModulusLength);
      const sealedBoxPublicKey = await exportPublicKeySpki(keyPair.publicKey);
      const sealedBoxPrivateKey = (await exportPrivateKeyJwk(keyPair.privateKey)) as Record<
        string,
        unknown
      >;
      const authVerifierHash = toBase64Url(await sha256(authVerifier));
      const timestamp = this.now().toISOString();

      const meta: VaultMeta = {
        v: 1,
        vaultId: crypto.randomUUID(),
        salt: toBase64Url(salt),
        kdfParams,
        authVerifierHash,
        sealedBoxPublicKey,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      const secrets: VaultSecrets = {
        id: "secrets",
        sealedBoxPrivateKey,
        totpEnabled: false,
        updatedAt: timestamp,
      };

      const stage = new VaultStaging(subkeys.dataKey);
      await stage.put("vault_secrets", vaultSecretsSchema, secrets, { updatedAt: timestamp });
      await this.storage.replaceVault(meta,stage.records);

      this.lockVault();
      this.session = {
        meta,
        secrets,
        salt,
        masterKey,
        dataKey: subkeys.dataKey,
        backupKey: subkeys.backupKey,
        authVerifier,
        repo:this.activeRepo(),
      };
      completed = true;
      return { meta, secrets };
    } finally {
      if (!completed) {
        wipeBytes(masterKey);
        wipeBytes(authVerifier);
      }
    }
  }

  async unlockVault(password: string): Promise<UnlockVaultResult> {
    const rawMeta = await this.storage.getMeta();
    if (!rawMeta) {
      throw new CryptoError("INVALID_INPUT", "No vault exists on this device.");
    }
    const meta = vaultMetaSchema.parse(rawMeta);
    const salt = fromBase64Url(meta.salt);
    const masterKey = await deriveMasterKey(password, salt, meta.kdfParams);
    let authVerifier: Bytes | undefined;
    let completed = false;

    try {
      const subkeys = await deriveSubkeys(masterKey);
      authVerifier = subkeys.authVerifier;

      const candidateHash = await sha256(authVerifier);
      const expectedHash = fromBase64Url(meta.authVerifierHash);
      if (!bytesEqual(candidateHash, expectedHash)) {
        throw new CryptoError("INVALID_PASSWORD", "Incorrect password.");
      }

      const repo = new EncryptedRepo(this.storage, () => subkeys.dataKey, this.now);
      const secrets = await repo.get("vault_secrets", vaultSecretsSchema, "secrets");
      if (!secrets) {
        throw new CryptoError("CORRUPTED_ENVELOPE", "Vault secrets record is missing.");
      }

      const { offlineNotes, sealedSummary } = await drainOfflineQueue(this.storage,secrets,repo);

      this.lockVault();
      this.session = {
        meta,
        secrets,
        salt,
        masterKey,
        dataKey: subkeys.dataKey,
        backupKey: subkeys.backupKey,
        authVerifier,
        repo:this.activeRepo(),
      };
      completed = true;
      return { meta, secrets, offlineNotes, sealedSummary };
    } finally {
      if (!completed) {
        wipeBytes(masterKey);
        wipeBytes(authVerifier);
      }
    }
  }

  private controller = new AbortController();
  get signal() { return this.controller.signal; }

  private activeRepo() {
    const signal = this.signal;
    return new EncryptedRepo(this.storage, () => {
      signal.throwIfAborted();
      return this.getDataKey();
    }, this.now);
  }

  lockVault(): void {
    this.controller.abort();
    this.controller = new AbortController();
    if (!this.session) return;
    this.session.repo.close();
    wipeBytes(this.session.masterKey);
    wipeBytes(this.session.authVerifier);
    wipeBytes(this.session.salt);
    this.session = null;
  }

  async changePassword(currentPassword:string,newPassword:string,options:{kdfParams?:Argon2idParams}={}) {
    const next = await rekey(this.storage,currentPassword,newPassword,options,this.signal);
    this.lockVault();
    this.session = {...next,repo:this.activeRepo()};
    return next.meta;
  }

  async sealOfflineItem(payload:OfflineSealedPayload) {
    return enqueueSealed(this.storage,await this.getMeta(),JSON.stringify(offlineSealedPayloadSchema.parse(payload)),this.now().toISOString());
  }

  async sealOfflineQuickNote(text:string) {
    return enqueueSealed(this.storage,await this.getMeta(),text,this.now().toISOString());
  }
}
