import { blobIds, EntityProfile } from "@laifos/entities";
import {
  fromBase64Url,
  encryptPayload,
  MAX_BACKUP_BYTES,
  createSalt,
  CryptoError,
  DEFAULT_KDF_PARAMS,
  deriveMasterKey,
  deriveSubkeys,
  exportPublicKeySpki,
  importPrivateKeyJwk,
  packBackup,
  sha256,
  toBase64Url,
  unpackBackup,
  wipeBytes,
  type Argon2idParams,
  type Bytes,
} from "@laifos/crypto";
import {
  boundarySchema,
  chatMessageSchema,
  chatThreadSchema,
  emotionCatalogItemSchema,
  habitLogSchema,
  habitSchema,
  journalEntrySchema,
  journalTemplateSchema,
  thoughtSchema,
  phraseSchema,
  shoppingListSchema,
  shoppingGroupSchema,
  priceBookSchema,
  planSchema,
  todoItemSchema,
  userSettingsSchema,
  vaultBackupPayloadSchema,
  vaultSecretsSchema,
  type VaultBackupPayload,
  type VaultMeta,
} from "../schemas/index.ts";
import { VaultStaging } from "./staging.ts";
import type { VaultStorageAdapter } from "../storage/storage-adapter.ts";
import type { VaultBackupContext } from "./vault-session.ts";

export interface ImportBackupOptions {
  readonly kdfParams?: Argon2idParams;
  readonly now?: () => Date;
}

/** Collects all decrypted collections from an unlocked vault and packs `.laifos` bytes. */
export async function exportVaultBackup(
  context: VaultBackupContext,
  options: { now?: () => Date } = {},
): Promise<Bytes> {
  const { meta, secrets, repo, backupKey, salt } = context;
  const now = options.now ?? (() => new Date());
  const listOpts = { includeDeleted: true } as const;

  const [
    journalEntries,
    journalTemplates,
    thoughts,
    emotions,
    habits,
    habitLogs,
    shopping_list,
    shopping_group,
    price_book,
    plans,
    todos,
    phrases,
    boundaries,
    settingsList,
    chatThreads,
    chatMessages,
  ] = await Promise.all([
    repo.list("journal_entry", journalEntrySchema, listOpts),
    repo.list("journal_template", journalTemplateSchema, listOpts),
    repo.list("thought", thoughtSchema, listOpts),
    repo.list("emotion_item", emotionCatalogItemSchema, listOpts),
    repo.list("habit", habitSchema, listOpts),
    repo.list("habit_log", habitLogSchema, listOpts),
    repo.list("shopping_list", shoppingListSchema, listOpts),
    repo.list("shopping_group", shoppingGroupSchema, listOpts),
    repo.list("price_book", priceBookSchema, listOpts),
    repo.list("plan", planSchema, listOpts),
    repo.list("todo_item", todoItemSchema, listOpts),
    repo.list("phrase", phraseSchema, listOpts),
    repo.list("boundary", boundarySchema, listOpts),
    repo.list("user_settings", userSettingsSchema, listOpts),
    repo.list("chat_thread", chatThreadSchema, listOpts),
    repo.list("chat_message", chatMessageSchema, listOpts),
  ]);

  const entities = await repo.list("entity", EntityProfile, listOpts);
  const blobs = [];
  let encodedSize = 0;
  for (const id of blobIds(entities)) {
    const bytes = await repo.getBlob(id);
    try {
      encodedSize += Math.ceil((bytes.length * 4) / 3);
      if (encodedSize > MAX_BACKUP_BYTES)
        throw new CryptoError("BACKUP_TOO_LARGE", "Blobs exceed backup limit.");
      blobs.push({ id, data: toBase64Url(bytes) });
    } finally {
      wipeBytes(bytes);
    }
  }

  const payload: VaultBackupPayload = vaultBackupPayloadSchema.parse({
    v: 1,
    vaultId: meta.vaultId,
    exportedAt: now().toISOString(),
    secrets,
    collections: {
      entities,
      blobs,
      journalEntries,
      journalTemplates,
      thoughts,
      emotions,
      habits,
      habitLogs,
      shopping_list,
      shopping_group,
      price_book,
      plans,
      todos,
      phrases,
      boundaries,
      settings: settingsList[0] ?? null,
      chatThreads,
      chatMessages,
    },
  });

  return packBackup(backupKey, salt, meta.kdfParams, payload, { now });
}

/**
 * Unpacks, verifies, and validates a `.laifos` archive before replacing local storage.
 * If the password is wrong or the payload fails Zod validation, the existing vault
 * remains untouched.
 */
export async function importVaultBackup(
  storage: VaultStorageAdapter,
  password: string,
  fileBytes: Uint8Array,
  options: ImportBackupOptions = {},
): Promise<{ meta: VaultMeta; payload: VaultBackupPayload }> {
  const rawPayload = await unpackBackup<unknown>(password, fileBytes);
  const parsed = vaultBackupPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new CryptoError("INVALID_BACKUP", "Backup payload failed schema validation.");
  }
  const payload = parsed.data;
  const privateKey = await importPrivateKeyJwk(payload.secrets.sealedBoxPrivateKey as JsonWebKey);
  // Derive public JWK fields cleanly only if available; otherwise derive from private key JWK.
  const privJwk = payload.secrets.sealedBoxPrivateKey as JsonWebKey;
  const publicJwk: JsonWebKey = {
    kty: privJwk.kty,
    n: privJwk.n,
    e: privJwk.e,
    alg: "RSA-OAEP-256",
    ext: true,
    key_ops: ["encrypt"],
  };
  const sealedBoxPublicKey = await exportPublicKeySpki(
    await crypto.subtle.importKey("jwk", publicJwk, { name: "RSA-OAEP", hash: "SHA-256" }, true, ["encrypt"]),
  );
  void privateKey;

  const kdfParams = options.kdfParams ?? DEFAULT_KDF_PARAMS;
  const now = options.now ?? (() => new Date());
  const timestamp = now().toISOString();
  const salt = createSalt();
  const masterKey = await deriveMasterKey(password, salt, kdfParams);
  let authVerifier: Bytes | undefined;

  try {
    const subkeys = await deriveSubkeys(masterKey);
    authVerifier = subkeys.authVerifier;

    const meta: VaultMeta = {
      v: 1,
      vaultId: payload.vaultId,
      salt: toBase64Url(salt),
      kdfParams,
      authVerifierHash: toBase64Url(await sha256(authVerifier)),
      sealedBoxPublicKey,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const repo = new VaultStaging(subkeys.dataKey);
    const required = new Set(blobIds(payload.collections.entities));
    const staged = [];
    for (const { id, data } of payload.collections.blobs) {
      if (!required.delete(id)) throw new CryptoError("INVALID_BACKUP", "Unexpected blob");
      const bytes = fromBase64Url(data);
      try {
        const envelope = await encryptPayload(subkeys.dataKey, bytes, "laifos-v1|blob|" + id);
        if (envelope.ct.length + 128 > 5 * 1024 * 1024)
          throw new CryptoError("INVALID_BACKUP", "Blob too large");
        staged.push({ id, envelope });
      } finally {
        wipeBytes(bytes);
      }
    }
    if (required.size) throw new CryptoError("INVALID_BACKUP", "Missing blobs");

    await repo.put("vault_secrets", vaultSecretsSchema, payload.secrets, { updatedAt: timestamp });
    const { collections } = payload;

    for (const item of collections.entities) {
      await repo.put("entity", EntityProfile, item, { deletedAt: item.deletedAt, updatedAt: item.updatedAt });
    }
    for (const item of collections.journalEntries) {
      await repo.put("journal_entry", journalEntrySchema, item, {
        deletedAt: item.deletedAt ?? null,
        updatedAt: item.updatedAt,
      });
    }
    for (const item of collections.journalTemplates) {
      await repo.put("journal_template", journalTemplateSchema, item, {
        deletedAt: item.deletedAt ?? null,
        updatedAt: item.updatedAt,
      });
    }
    for (const item of collections.thoughts ?? []) {
      await repo.put("thought", thoughtSchema, item, {
        deletedAt: item.deletedAt ?? null,
        updatedAt: item.updatedAt,
      });
    }
    for (const item of collections.emotions) {
      await repo.put("emotion_item", emotionCatalogItemSchema, item, {
        deletedAt: item.deletedAt ?? null,
        updatedAt: item.createdAt,
      });
    }
    for (const item of collections.habits) {
      await repo.put("habit", habitSchema, item, {
        deletedAt: item.deletedAt ?? null,
        updatedAt: item.updatedAt,
      });
    }
    for (const item of collections.habitLogs) {
      await repo.put("habit_log", habitLogSchema, item, { updatedAt: item.updatedAt });
    }
    const shoppingVersion = ({deletedAt, updatedAt}: {deletedAt?: string | null; updatedAt?: string}) => ({
      deletedAt: deletedAt ?? null, updatedAt: updatedAt ?? timestamp,
    });
    for (const item of collections.shopping_list ?? [])
      await repo.put("shopping_list", shoppingListSchema, item, shoppingVersion(item));
    for (const item of collections.shopping_group ?? [])
      await repo.put("shopping_group", shoppingGroupSchema, item, shoppingVersion(item));
    for (const item of collections.price_book ?? [])
      await repo.put("price_book", priceBookSchema, item, shoppingVersion(item));
    for (const item of collections.plans) {
      await repo.put("plan", planSchema, item, {
        deletedAt: item.deletedAt ?? null,
        updatedAt: item.updatedAt,
      });
    }
    for (const item of collections.todos) {
      await repo.put("todo_item", todoItemSchema, item, {
        deletedAt: item.deletedAt ?? null,
        updatedAt: item.updatedAt,
      });
    }
    for (const item of collections.phrases) {
      await repo.put("phrase", phraseSchema, item, {
        deletedAt: item.deletedAt ?? null,
        updatedAt: item.updatedAt,
      });
    }
    for (const item of collections.boundaries) {
      await repo.put("boundary", boundarySchema, item, {
        deletedAt: item.deletedAt ?? null,
        updatedAt: item.updatedAt,
      });
    }
    if (collections.settings) {
      await repo.put("user_settings", userSettingsSchema, collections.settings, {
        updatedAt: collections.settings.updatedAt,
      });
    }
    for (const item of collections.chatThreads) {
      await repo.put("chat_thread", chatThreadSchema, item, {
        deletedAt: item.deletedAt ?? null,
        updatedAt: item.updatedAt,
      });
    }
    for (const item of collections.chatMessages) {
      await repo.put("chat_message", chatMessageSchema, item, {
        deletedAt: item.deletedAt ?? null,
        updatedAt: item.createdAt,
      });
    }

    await storage.replaceVault(meta, repo.records, undefined, false, staged);
    return { meta, payload };
  } finally {
    wipeBytes(masterKey);
    wipeBytes(authVerifier);
  }
}
