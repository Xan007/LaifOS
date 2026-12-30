import { Hono } from "hono";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.ts";
import type { AppVariables, Env, SealedQueueRow, SyncRecordRow } from "../types.ts";

const MAX_PULL_LIMIT = 8;
const MAX_PUSH_BATCH = 8;
const MAX_SEALED_BOX_BYTES = 256 * 1024; // 256 KiB

const aeadEnvelopeSchema = z.object({
  v: z.literal(1),
  alg: z.literal("AES-256-GCM"),
  iv: z.string().regex(/^[A-Za-z0-9_-]{16}$/),
  ct: z
    .string()
    .min(22)
    .max(900000)
    .regex(/^[A-Za-z0-9_-]+$/),
});

const pushItemSchema = z.object({
  id: z.string().min(1).max(128),
  entityType: z.enum([
    "vault_secrets",
    "entity",
    "journal_entry",
    "journal_template",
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
    "training_exercise",
    "training_template",
    "training_session",
    "muscle_feel_log",
    "training_wiki",
    "training_settings",
    "training_timer",
    "morning_start",
    "album_scene",
  ]),
  baseVersion: z.number().int().safe().min(0),
  version: z.number().int().safe().min(1),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
  envelope: aeadEnvelopeSchema,
});

const pushSchema = z.object({
  records: z
    .array(pushItemSchema)
    .min(1)
    .max(MAX_PUSH_BATCH)
    .refine((items) => new Set(items.map((i) => i.id)).size === items.length),
});

const sealedUploadSchema = z.object({
  id: z.string().uuid(),
  createdAt: z.string().datetime(),
  sealedBox: z.object({
    v: z.literal(1),
    alg: z.literal("RSA-OAEP-256+AES-256-GCM"),
    wrappedKey: z.string().min(32).max(2048),
    payload: aeadEnvelopeSchema,
  }),
});

function formatRecord(row: SyncRecordRow) {
  return {
    id: row.record_id,
    entityType: row.entity_type,
    version: row.version,
    serverSeq: row.server_seq,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    envelope: aeadEnvelopeSchema.parse(JSON.parse(row.envelope_json)),
  };
}

export const syncRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

syncRoutes.get("/sync/pull", requireAuth(["full"]), async (c) => {
  const session = c.get("session");
  const since = Number(c.req.query("since") ?? "0");
  const requested = Number(c.req.query("limit") ?? MAX_PULL_LIMIT);
  if (
    !Number.isSafeInteger(since) ||
    since < 0 ||
    !Number.isSafeInteger(requested) ||
    requested < 1 ||
    requested > 500
  )
    return c.json({ error: "INVALID_INPUT" }, 400);
  const limit = Math.min(MAX_PULL_LIMIT, requested);

  const result = await c.env.DB.prepare(
    "SELECT vault_id, record_id, entity_type, version, server_seq, updated_at, deleted_at, envelope_json FROM sync_records WHERE vault_id = ? AND server_seq > ? ORDER BY server_seq ASC LIMIT ?",
  )
    .bind(session.vaultId, since, limit + 1)
    .all<SyncRecordRow>();

  const hasMore = result.results.length > limit;
  const slice = hasMore ? result.results.slice(0, limit) : result.results;
  const last = slice[slice.length - 1];
  const nextSeq = last ? last.server_seq : since;

  return c.json({
    records: slice.map(formatRecord),
    nextSeq,
    hasMore,
  });
});

syncRoutes.post("/sync/push", requireAuth(["full"]), async (c) => {
  const parsed = pushSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "INVALID_INPUT", message: "Invalid sync push payload." }, 400);
  }

  const session = c.get("session");
  // No hard deletes. The indexed maximum and write share one SQLite statement.
  const { records } = parsed.data;
  const writes = records.map((item) =>
    c.env.DB.prepare(
      `
    INSERT INTO sync_records (vault_id,record_id,entity_type,version,server_seq,updated_at,deleted_at,envelope_json)
    SELECT ?1,?2,?3,?4,(SELECT COALESCE(MAX(server_seq),0)+1 FROM sync_records WHERE vault_id=?1),?5,?6,?7
    WHERE ?8=0 OR EXISTS(SELECT 1 FROM sync_records WHERE vault_id=?1 AND record_id=?2)
    ON CONFLICT(vault_id,record_id) DO UPDATE SET
      version=MAX(sync_records.version+1,excluded.version), server_seq=excluded.server_seq,
      updated_at=excluded.updated_at, deleted_at=excluded.deleted_at, envelope_json=excluded.envelope_json
    WHERE sync_records.version=?8 AND sync_records.entity_type=excluded.entity_type
  `,
    ).bind(
      session.vaultId,
      item.id,
      item.entityType,
      item.version,
      item.updatedAt,
      item.deletedAt,
      JSON.stringify(item.envelope),
      item.baseVersion,
    ),
  );
  const placeholders = records.map(() => "?").join(",");
  const read = c.env.DB.prepare(
    `SELECT * FROM sync_records WHERE vault_id=? AND record_id IN (${placeholders})`,
  ).bind(session.vaultId, ...records.map((item) => item.id));
  const results = await c.env.DB.batch<SyncRecordRow>([...writes, read]);
  const rows = new Map(results.at(-1)?.results.map((row) => [row.record_id, row]));
  const accepted = [];
  const conflicts = [];
  let nextSeq = 0;
  for (const [index, item] of records.entries()) {
    const row = rows.get(item.id);
    if (!row || row.entity_type !== item.entityType) return c.json({ error: "RECORD_MISMATCH" }, 409);
    nextSeq = Math.max(nextSeq, row.server_seq);
    if (results[index]?.meta.changes === 1 || row.envelope_json === JSON.stringify(item.envelope)) {
      accepted.push({ id: item.id, version: row.version, serverSeq: row.server_seq });
    } else {
      conflicts.push({ id: item.id, serverRecord: formatRecord(row) });
    }
  }
  return c.json({ accepted, conflicts, serverSeq: nextSeq });
});

syncRoutes.post("/sealed", requireAuth(["full", "sealed_only"]), async (c) => {
  const rawBody = await c.req.text();
  if (rawBody.length > MAX_SEALED_BOX_BYTES) {
    return c.json({ error: "PAYLOAD_TOO_LARGE", message: "Sealed note exceeds 256 KiB limit." }, 413);
  }

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return c.json({ error: "INVALID_INPUT", message: "Malformed JSON body." }, 400);
  }

  const parsed = sealedUploadSchema.safeParse(json);
  if (!parsed.success) {
    return c.json({ error: "INVALID_INPUT", message: "Invalid sealed note payload." }, 400);
  }

  const session = c.get("session");
  const body = JSON.stringify(parsed.data.sealedBox);
  const stored = await c.env.DB.prepare(
    `INSERT OR IGNORE INTO sealed_queue (id,vault_id,created_at,sealed_box_json)
    SELECT ?1,?2,?3,?4 WHERE (SELECT COUNT(*) FROM sealed_queue WHERE vault_id=?2) < 64`,
  )
    .bind(parsed.data.id, session.vaultId, parsed.data.createdAt, body)
    .run();
  if (!stored.meta.changes) {
    const same = await c.env.DB.prepare(
      "SELECT 1 FROM sealed_queue WHERE vault_id=? AND id=? AND sealed_box_json=?",
    )
      .bind(session.vaultId, parsed.data.id, body)
      .first();
    if (!same) return c.json({ error: "QUEUE_FULL_OR_DUPLICATE" }, 409);
  }
  return c.json({ ok: true, id: parsed.data.id }, 201);
});

syncRoutes.get("/sealed", requireAuth(["full"]), async (c) => {
  const session = c.get("session");
  const result = await c.env.DB.prepare(
    "SELECT id, vault_id, created_at, sealed_box_json FROM sealed_queue WHERE vault_id = ? ORDER BY created_at ASC, id ASC LIMIT 16",
  )
    .bind(session.vaultId)
    .all<SealedQueueRow>();

  return c.json({
    items: result.results.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      sealedBox: sealedUploadSchema.shape.sealedBox.parse(JSON.parse(row.sealed_box_json)),
    })),
  });
});

syncRoutes.delete("/sealed/:id", requireAuth(["full"]), async (c) => {
  const session = c.get("session");
  const id = c.req.param("id");
  await c.env.DB.prepare("DELETE FROM sealed_queue WHERE id = ? AND vault_id = ?")
    .bind(id, session.vaultId)
    .run();
  return c.json({ ok: true });
});
