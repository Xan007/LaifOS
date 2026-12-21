import { z } from "zod";
import {
  encryptedRecordSchema,
  entityTypeSchema,
  kdfParamsSchema,
  offlineSealedRecordSchema,
} from "../schemas/vault.ts";

const text = z.string().min(1);
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const seq = z.number().int().safe().nonnegative();
const date = z.string().datetime();
const device = { deviceId: text, deviceLabel: text, sessionId: z.string().uuid() };
export const serverUrl = z
  .string()
  .url()
  .refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return (
      url.origin === value.replace(/\/+$/, "") &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
    );
  }, "Usa HTTPS para conectar tu servidor.");
export const stateSchema = z.object({
  ...device,
  serverUrl,
  accountKey: text,
  sessionToken: token,
  sealedUploadToken: token.optional(),
  lastServerSeq: seq,
  lastSyncedAt: date.nullable(),
  totpEnabled: z.boolean(),
});
export const outboxSchema = z.object({
  recordId: text,
  entityType: entityTypeSchema,
  baseVersion: seq,
  queuedAt: date,
});
const params = z.object({ salt: text, kdfParams: kdfParamsSchema });
const record = encryptedRecordSchema.extend({ serverSeq: seq });
export const protocol = {
  params,
  auth: z.object({
    token,
    sessionId: z.string().uuid(),
    expiresAt: date,
    sealedUploadToken: token.optional(),
    vaultMeta: params.extend({
      vaultId: z.string().uuid(),
      accountKey: text,
      sealedBoxPublicKey: text,
      totpEnabled: z.boolean(),
    }),
  }),
  ok: z.object({ ok: z.literal(true) }),
  sessions: z.object({
    sessions: z.array(
      z.object({ ...device, lastSeenAt: date, createdAt: date, expiresAt: date, isCurrent: z.boolean() }),
    ),
  }),
  setup: z.object({ secret: z.string().regex(/^[A-Z2-7]{32}$/), otpauthUri: text.startsWith("otpauth://totp/") }),
  verify: z.object({ enabled: z.literal(true), recoveryCodes: z.array(text).length(8) }),
  disable: z.object({ enabled: z.literal(false) }),
  pull: z.object({ records: z.array(record).max(500), nextSeq: seq, hasMore: z.boolean() }),
  push: z.object({
    accepted: z.array(z.object({ id: text, version: seq.positive(), serverSeq: seq })),
    conflicts: z.array(z.object({ id: text, serverRecord: record })),
    serverSeq: seq,
  }),
  sealed: z.object({ ok: z.literal(true), id: text }),
  items: z.object({ items: z.array(offlineSealedRecordSchema) }),
  blob: z.object({ ok: z.literal(true), blobId: text, sizeBytes: seq }),
  error: z.object({ error: z.string().regex(/^[A-Z_]+$/) }),
};
