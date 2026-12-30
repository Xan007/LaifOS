import { albumSceneSchema } from "./album.ts";
import { EntityProfile } from "@laifos/entities";
import { z } from "zod";
import type { AeadEnvelope, Argon2idParams, SealedBoxEnvelope } from "@laifos/crypto";
import { idSchema, isoTimestampSchema } from "./common.ts";
import {
  emotionCatalogItemSchema,
  journalContentSchema,
  journalEntrySchema,
  journalTemplateSchema,
} from "./journal.ts";
import { thoughtSchema } from "./thoughts.ts";
import { habitLogSchema, habitSchema } from "./habits.ts";
import { shoppingListSchema, shoppingGroupSchema, priceBookSchema, cookSessionSchema } from "./shopping.ts";
import { planSchema, todoBucketSchema, todoItemSchema } from "./plans.ts";
import { campusSchema, stageRecordSchema } from "./campus.ts";
import { boundarySchema, phraseSchema, userSettingsSchema } from "./anchor.ts";
import { morningStartDaySchema } from "./morning-start.ts";
import { chatMessageSchema, chatThreadSchema } from "./chat.ts";
import {
  calisthenicsExerciseSchema,
  muscleFeelLogSchema,
  savedWorkoutTimerSchema,
  trainingSettingsSchema,
  trainingWikiNoteSchema,
  workoutSessionSchema,
  workoutTemplateSchema,
} from "./training.ts";

export const ENTITY_TYPES = [
  "vault_secrets",
  "journal_entry",
  "journal_template",
  "thought",
  "emotion_item",
  "habit",
  "habit_log",
  "shopping_list",
  "shopping_group",
  "price_book",
  "cook_session",
  "training_live",
  "plan",
  "todo_item",
  "phrase",
  "boundary",
  "campus",
  "stage",
  "user_settings",
  "chat_thread",
  "chat_message",
  "entity",
  "training_exercise",
  "training_template",
  "training_session",
  "muscle_feel_log",
  "training_wiki",
  "training_settings",
  "training_timer",
  "morning_start",
  "album_scene",
] as const;

export const entityTypeSchema = z.enum(ENTITY_TYPES);
export type EntityType = z.infer<typeof entityTypeSchema>;

export const kdfParamsSchema = z.object({
  v: z.literal(1),
  alg: z.literal("argon2id"),
  memorySize: z.number().int().positive(),
  iterations: z.number().int().positive(),
  parallelism: z.number().int().positive(),
}) satisfies z.ZodType<Argon2idParams>;

export const aeadEnvelopeSchema = z.object({
  v: z.literal(1),
  alg: z.literal("AES-256-GCM"),
  iv: z.string().min(1),
  ct: z.string().min(1),
}) satisfies z.ZodType<AeadEnvelope>;

export const sealedBoxEnvelopeSchema = z.object({
  v: z.literal(1),
  alg: z.literal("RSA-OAEP-256+AES-256-GCM"),
  wrappedKey: z.string().min(1),
  payload: aeadEnvelopeSchema,
}) satisfies z.ZodType<SealedBoxEnvelope>;

/** Public vault metadata — the ONLY object stored unencrypted in IndexedDB. */
export const vaultMetaSchema = z.object({
  v: z.literal(1),
  vaultId: idSchema,
  /** Base64URL-encoded Argon2id salt. */
  salt: z.string().min(1),
  kdfParams: kdfParamsSchema,
  /** Base64URL-encoded SHA-256 digest of HKDF-derived `authVerifier`. */
  authVerifierHash: z.string().min(1),
  /** Public RSA-OAEP key (SPKI Base64URL) used for offline sealed notes. */
  sealedBoxPublicKey: z.string().min(1),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
});

/** Sensitive vault secrets — always encrypted under `dataKey`. */
export const vaultSecretsSchema = z.object({
  id: z.literal("secrets"),
  /** Private RSA-OAEP JWK serialized as a JSON object. */
  sealedBoxPrivateKey: z.record(z.string(), z.unknown()),
  totpEnabled: z.boolean(),
  totpSecret: z.string().optional(),
  updatedAt: isoTimestampSchema,
});

/** Encrypted record stored in `encrypted_records` (sync-ready metadata). */
export const encryptedRecordSchema = z.object({
  id: idSchema,
  entityType: entityTypeSchema,
  version: z.number().int().positive(),
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable(),
  envelope: aeadEnvelopeSchema,
});

/** Typed payload allowed inside an offline sealed box. */
export const offlineSealedPayloadSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("journal_entry"),
    entry: z.object({
      title: z.string(),
      content: journalContentSchema,
      emotions: z.array(z.string().min(1).max(80)).default([]),
      templateId: idSchema.optional(),
      toReread: z.boolean().default(false),
    }),
  }),
  z.object({
    kind: z.literal("todo_item"),
    todo: z.object({
      text: z.string().min(1).max(280),
      bucket: todoBucketSchema.default("today"),
    }),
  }),
  z.object({
    kind: z.literal("quick_habit_note"),
    note: z.object({
      text: z.string().min(1).max(400),
      date: z.string().optional(),
    }),
  }),
]);

/** Offline sealed note queued while the vault is locked. */
export const offlineSealedRecordSchema = z.object({
  id: idSchema,
  createdAt: isoTimestampSchema,
  sealedBox: sealedBoxEnvelopeSchema,
});

/** Decrypted payload stored inside a `.laifos` backup archive. */
export const vaultBackupPayloadSchema = z.object({
  v: z.literal(1),
  vaultId: idSchema,
  exportedAt: isoTimestampSchema,
  secrets: vaultSecretsSchema,
  collections: z.object({
    journalEntries: z.array(journalEntrySchema),
    journalTemplates: z.array(journalTemplateSchema),
    thoughts: z.array(thoughtSchema).optional(),
    emotions: z.array(emotionCatalogItemSchema),
    habits: z.array(habitSchema),
    habitLogs: z.array(habitLogSchema),
    shopping_list: z.array(shoppingListSchema).optional(),
    shopping_group: z.array(shoppingGroupSchema).optional(),
    price_book: z.array(priceBookSchema).optional(),
    cook_session: z.array(cookSessionSchema).optional(),
    plans: z.array(planSchema),
    todos: z.array(todoItemSchema),
    phrases: z.array(phraseSchema),
    campus: z.array(campusSchema).optional(),
    stages: z.array(stageRecordSchema).optional(),
    boundaries: z.array(boundarySchema),
    settings: userSettingsSchema.nullable(),
    chatThreads: z.array(chatThreadSchema),
    chatMessages: z.array(chatMessageSchema),
    entities: z.array(EntityProfile).default([]),
    blobs: z.array(z.object({ id: z.string(), data: z.string().regex(/^[A-Za-z0-9_-]+$/) })).default([]),
    trainingExercises: z.array(calisthenicsExerciseSchema).optional(),
    trainingTemplates: z.array(workoutTemplateSchema).optional(),
    trainingSessions: z.array(workoutSessionSchema).optional(),
    muscleFeelLogs: z.array(muscleFeelLogSchema).optional(),
    trainingWikiNotes: z.array(trainingWikiNoteSchema).optional(),
    trainingSettings: trainingSettingsSchema.nullable().optional(),
    trainingTimers: z.array(savedWorkoutTimerSchema).optional(),
    albumScenes: z.array(albumSceneSchema).optional(),
    morningStarts: z.array(morningStartDaySchema).optional(),
  }),
});

export type VaultMeta = z.infer<typeof vaultMetaSchema>;
export type VaultSecrets = z.infer<typeof vaultSecretsSchema>;
export type EncryptedRecord = z.infer<typeof encryptedRecordSchema>;
export type OfflineSealedPayload = z.infer<typeof offlineSealedPayloadSchema>;
export type OfflineSealedRecord = z.infer<typeof offlineSealedRecordSchema>;
export type VaultBackupPayload = z.infer<typeof vaultBackupPayloadSchema>;
