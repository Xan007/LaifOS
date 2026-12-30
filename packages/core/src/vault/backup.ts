import { blobIds, EntityProfile } from "@laifos/entities";
import {
  MAX_BACKUP_BYTES,
  createSalt,
  CryptoError,
  DEFAULT_KDF_PARAMS,
  deriveMasterKey,
  deriveSubkeys,
  packBackup,
  sha256,
  toBase64Url,
  unpackBackup,
  wipeBytes,
  type Argon2idParams,
  type Bytes,
} from "@laifos/crypto";
import {
  campusSchema,
  stageRecordSchema,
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
  cookSessionSchema,
  planSchema,
  todoItemSchema,
  calisthenicsExerciseSchema,
  muscleFeelLogSchema,
  savedWorkoutTimerSchema,
  trainingSettingsSchema,
  trainingWikiNoteSchema,
  workoutSessionSchema,
  workoutTemplateSchema,
  userSettingsSchema,
  albumSceneSchema,
  morningStartDaySchema,
  vaultBackupPayloadSchema,
  type VaultBackupPayload,
  type VaultMeta,
} from "../schemas/index.ts";
import { VaultStaging } from "./staging.ts";
import type { VaultStorageAdapter } from "../storage/storage-adapter.ts";
import type { VaultBackupContext } from "./vault-session.ts";
import { derivePublicSpkiFromSecrets, stageBackupBlobs, stageBackupCollections } from "./backup-helpers.ts";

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
    cook_session,
    plans,
    todos,
    phrases,
    campus,
    stages,
    boundaries,
    settingsList,
    chatThreads,
    chatMessages,
    trainingExercises,
    trainingTemplates,
    trainingSessions,
    muscleFeelLogs,
    trainingWikiNotes,
    trainingSettingsList,
    trainingTimers,
    albumScenes,
    morningStarts,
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
    repo.list("cook_session", cookSessionSchema, listOpts),
    repo.list("plan", planSchema, listOpts),
    repo.list("todo_item", todoItemSchema, listOpts),
    repo.list("phrase", phraseSchema, listOpts),
    repo.list("campus", campusSchema, listOpts),
    repo.list("stage", stageRecordSchema, listOpts),
    repo.list("boundary", boundarySchema, listOpts),
    repo.list("user_settings", userSettingsSchema, listOpts),
    repo.list("chat_thread", chatThreadSchema, listOpts),
    repo.list("chat_message", chatMessageSchema, listOpts),
    repo.list("training_exercise", calisthenicsExerciseSchema, listOpts),
    repo.list("training_template", workoutTemplateSchema, listOpts),
    repo.list("training_session", workoutSessionSchema, listOpts),
    repo.list("muscle_feel_log", muscleFeelLogSchema, listOpts),
    repo.list("training_wiki", trainingWikiNoteSchema, listOpts),
    repo.list("training_settings", trainingSettingsSchema, listOpts),
    repo.list("training_timer", savedWorkoutTimerSchema, listOpts),
    repo.list("album_scene", albumSceneSchema, listOpts),
    repo.list("morning_start", morningStartDaySchema, listOpts),
  ]);

  const entities = await repo.list("entity", EntityProfile, listOpts);
  const blobs = [];
  let encodedSize = 0;
  for (const id of blobIds(entities)) {
    const bytes = await repo.getBlob(id);
    try {
      encodedSize += Math.ceil((bytes.length * 4) / 3);
      if (encodedSize > MAX_BACKUP_BYTES) {
        throw new CryptoError("BACKUP_TOO_LARGE", "Blobs exceed backup limit.");
      }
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
      cook_session,
      plans,
      todos,
      phrases,
      boundaries,
      campus,
      stages,
      settings: settingsList[0] ?? null,
      chatThreads,
      chatMessages,
      trainingExercises,
      trainingTemplates,
      trainingSessions,
      muscleFeelLogs,
      trainingWikiNotes,
      trainingSettings: trainingSettingsList[0] ?? null,
      trainingTimers,
      albumScenes,
      morningStarts,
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
  const sealedBoxPublicKey = await derivePublicSpkiFromSecrets(payload.secrets.sealedBoxPrivateKey);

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
    const staged = await stageBackupBlobs(payload, subkeys.dataKey);
    await stageBackupCollections(repo, payload, timestamp);
    await storage.replaceVault(meta, repo.records, undefined, false, staged);
    return { meta, payload };
  } finally {
    wipeBytes(masterKey);
    wipeBytes(authVerifier);
  }
}
