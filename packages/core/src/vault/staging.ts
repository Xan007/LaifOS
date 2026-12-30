import { liveWorkoutSchema } from "../schemas/training-live.ts";
import { EntityProfile } from "@laifos/entities";
import { decryptPayload, encryptPayload, utf8Decode, wipeBytes } from "@laifos/crypto";
import type { ZodType, ZodTypeDef } from "zod";
import {
  type EncryptedRecord,
  type EntityType,
  vaultSecretsSchema,
  journalEntrySchema,
  journalTemplateSchema,
  thoughtSchema,
  emotionCatalogItemSchema,
  habitSchema,
  habitLogSchema,
  shoppingListSchema,
  shoppingGroupSchema,
  priceBookSchema,
  cookSessionSchema,
  planSchema,
  todoItemSchema,
  phraseSchema,
  campusSchema,
  stageRecordSchema,
  albumSceneSchema,
  morningStartDaySchema,
  boundarySchema,
  userSettingsSchema,
  chatThreadSchema,
  chatMessageSchema,
  calisthenicsExerciseSchema,
  workoutTemplateSchema,
  workoutSessionSchema,
  muscleFeelLogSchema,
  trainingWikiNoteSchema,
  trainingSettingsSchema,
  savedWorkoutTimerSchema,
} from "../schemas/index.ts";
import { buildRecordAad } from "../storage/encrypted-repo.ts";

const schemas = {
  entity: EntityProfile,
  vault_secrets: vaultSecretsSchema,
  journal_entry: journalEntrySchema,
  journal_template: journalTemplateSchema,
  thought: thoughtSchema,
  emotion_item: emotionCatalogItemSchema,
  habit: habitSchema,
  habit_log: habitLogSchema,
  shopping_list: shoppingListSchema,
  shopping_group: shoppingGroupSchema,
  price_book: priceBookSchema,
  cook_session: cookSessionSchema,
  training_live: liveWorkoutSchema,
  plan: planSchema,
  todo_item: todoItemSchema,
  phrase: phraseSchema,
  campus: campusSchema,
  stage: stageRecordSchema,
  album_scene: albumSceneSchema,
  morning_start: morningStartDaySchema,
  boundary: boundarySchema,
  user_settings: userSettingsSchema,
  chat_thread: chatThreadSchema,
  chat_message: chatMessageSchema,
  training_exercise: calisthenicsExerciseSchema,
  training_template: workoutTemplateSchema,
  training_session: workoutSessionSchema,
  muscle_feel_log: muscleFeelLogSchema,
  training_wiki: trainingWikiNoteSchema,
  training_settings: trainingSettingsSchema,
  training_timer: savedWorkoutTimerSchema,
};

export async function validateRecord(key: CryptoKey, record: EncryptedRecord) {
  const bytes = await decryptPayload(key, record.envelope, buildRecordAad(record.entityType, record.id));
  try {
    const value = schemas[record.entityType].parse(JSON.parse(utf8Decode(bytes)));
    if (value.id !== record.id) throw new Error("Identificador de registro inválido.");
    return value;
  } finally {
    wipeBytes(bytes);
  }
}

export class VaultStaging {
  readonly records: EncryptedRecord[] = [];
  constructor(private readonly key: CryptoKey) {}
  async put<T extends { id: string }>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    value: T,
    options: { updatedAt: string; deletedAt?: string | null },
  ) {
    const data = schema.parse(value);
    const envelope = await encryptPayload(
      this.key,
      JSON.stringify(data),
      buildRecordAad(entityType, data.id),
    );
    this.records.push({
      id: data.id,
      entityType,
      envelope,
      version: 1,
      updatedAt: options.updatedAt,
      deletedAt: options.deletedAt ?? null,
    });
  }
}
