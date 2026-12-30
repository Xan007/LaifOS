import { blobIds, EntityProfile } from "@laifos/entities";
import {
  CryptoError,
  encryptPayload,
  exportPublicKeySpki,
  fromBase64Url,
  importPrivateKeyJwk,
  wipeBytes,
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
  phraseSchema,
  planSchema,
  priceBookSchema,
  shoppingGroupSchema,
  shoppingListSchema,
  cookSessionSchema,
  thoughtSchema,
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
  vaultSecretsSchema,
  type VaultBackupPayload,
} from "../schemas/index.ts";
import type { StoredBlob } from "../storage/storage-adapter.ts";
import type { VaultStaging } from "./staging.ts";

export async function derivePublicSpkiFromSecrets(
  sealedBoxPrivateKey: Record<string, unknown>,
): Promise<string> {
  const privJwk = sealedBoxPrivateKey as JsonWebKey;
  await importPrivateKeyJwk(privJwk);
  const publicJwk: JsonWebKey = {
    kty: privJwk.kty,
    n: privJwk.n,
    e: privJwk.e,
    alg: "RSA-OAEP-256",
    ext: true,
    key_ops: ["encrypt"],
  };
  return exportPublicKeySpki(
    await crypto.subtle.importKey("jwk", publicJwk, { name: "RSA-OAEP", hash: "SHA-256" }, true, ["encrypt"]),
  );
}

export async function stageBackupBlobs(
  payload: VaultBackupPayload,
  dataKey: CryptoKey,
): Promise<StoredBlob[]> {
  const required = new Set(blobIds(payload.collections.entities));
  const staged: StoredBlob[] = [];
  for (const { id, data } of payload.collections.blobs) {
    if (!required.delete(id)) throw new CryptoError("INVALID_BACKUP", "Unexpected blob");
    const bytes = fromBase64Url(data);
    try {
      const envelope = await encryptPayload(dataKey, bytes, "laifos-v1|blob|" + id);
      if (envelope.ct.length + 128 > 5 * 1024 * 1024) {
        throw new CryptoError("INVALID_BACKUP", "Blob too large");
      }
      staged.push({ id, envelope });
    } finally {
      wipeBytes(bytes);
    }
  }
  if (required.size) throw new CryptoError("INVALID_BACKUP", "Missing blobs");
  return staged;
}

export async function stageBackupCollections(
  repo: VaultStaging,
  payload: VaultBackupPayload,
  timestamp: string,
): Promise<void> {
  await repo.put("vault_secrets", vaultSecretsSchema, payload.secrets, { updatedAt: timestamp });
  const { collections } = payload;
  const opt = (item: { deletedAt?: string | null; updatedAt: string }) => ({
    deletedAt: item.deletedAt ?? null,
    updatedAt: item.updatedAt,
  });
  const shopOpt = (item: { deletedAt?: string | null; updatedAt?: string }) => ({
    deletedAt: item.deletedAt ?? null,
    updatedAt: item.updatedAt ?? timestamp,
  });

  for (const item of collections.entities) await repo.put("entity", EntityProfile, item, opt(item));
  for (const item of collections.journalEntries) await repo.put("journal_entry", journalEntrySchema, item, opt(item));
  for (const item of collections.journalTemplates) await repo.put("journal_template", journalTemplateSchema, item, opt(item));
  for (const item of collections.thoughts ?? []) await repo.put("thought", thoughtSchema, item, opt(item));
  for (const item of collections.emotions) {
    await repo.put("emotion_item", emotionCatalogItemSchema, item, { deletedAt: item.deletedAt ?? null, updatedAt: item.createdAt });
  }
  for (const item of collections.habits) await repo.put("habit", habitSchema, item, opt(item));
  for (const item of collections.habitLogs) await repo.put("habit_log", habitLogSchema, item, { updatedAt: item.updatedAt });
  for (const item of collections.shopping_list ?? []) await repo.put("shopping_list", shoppingListSchema, item, shopOpt(item));
  for (const item of collections.shopping_group ?? []) await repo.put("shopping_group", shoppingGroupSchema, item, shopOpt(item));
  for (const item of collections.price_book ?? []) await repo.put("price_book", priceBookSchema, item, shopOpt(item));
  for (const item of collections.cook_session ?? []) await repo.put("cook_session", cookSessionSchema, item, shopOpt(item));
  for (const item of collections.plans) await repo.put("plan", planSchema, item, opt(item));
  for (const item of collections.todos) await repo.put("todo_item", todoItemSchema, item, opt(item));
  for (const item of collections.phrases) await repo.put("phrase", phraseSchema, item, opt(item));
  for (const item of collections.campus ?? []) await repo.put("campus", campusSchema, item, opt(item));
  for (const item of collections.stages ?? []) await repo.put("stage", stageRecordSchema, item, opt(item));
  for (const item of collections.boundaries) await repo.put("boundary", boundarySchema, item, opt(item));
  if (collections.settings) {
    await repo.put("user_settings", userSettingsSchema, collections.settings, { updatedAt: collections.settings.updatedAt });
  }
  for (const item of collections.chatThreads) await repo.put("chat_thread", chatThreadSchema, item, opt(item));
  for (const item of collections.chatMessages) {
    await repo.put("chat_message", chatMessageSchema, item, { deletedAt: item.deletedAt ?? null, updatedAt: item.createdAt });
  }
  for (const item of collections.trainingExercises ?? []) {
    await repo.put("training_exercise", calisthenicsExerciseSchema, item, opt(item));
  }
  for (const item of collections.trainingTemplates ?? []) {
    await repo.put("training_template", workoutTemplateSchema, item, opt(item));
  }
  for (const item of collections.trainingSessions ?? []) {
    await repo.put("training_session", workoutSessionSchema, item, opt(item));
  }
  for (const item of collections.muscleFeelLogs ?? []) {
    await repo.put("muscle_feel_log", muscleFeelLogSchema, item, opt(item));
  }
  for (const item of collections.trainingWikiNotes ?? []) {
    await repo.put("training_wiki", trainingWikiNoteSchema, item, opt(item));
  }
  if (collections.trainingSettings) {
    await repo.put("training_settings", trainingSettingsSchema, collections.trainingSettings, {
      updatedAt: collections.trainingSettings.updatedAt,
    });
  }
  for (const item of collections.trainingTimers ?? []) {
    await repo.put("training_timer", savedWorkoutTimerSchema, item, opt(item));
  }
  for (const item of collections.albumScenes ?? []) {
    await repo.put("album_scene", albumSceneSchema, item, opt(item));
  }
  for (const item of collections.morningStarts ?? []) {
    await repo.put("morning_start", morningStartDaySchema, item, opt(item));
  }
}
