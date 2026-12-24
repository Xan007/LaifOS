import { Hono } from "hono";
import { requireAuth } from "../middleware/auth.ts";
import type { AppVariables, Env } from "../types.ts";

const MAX_BLOB_BYTES = 5 * 1024 * 1024; // 5 MiB per file
const MAX_TOTAL_BLOBS_BYTES = 2 * 1024 * 1024 * 1024; // 2 GiB hard safety cap (20% of R2 free tier)
const BLOB_ID_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  let diff = ab.length ^ bb.length;
  const max = Math.max(ab.length, bb.length);
  for (let i = 0; i < max; i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

export const blobRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

blobRoutes.use("*", requireAuth(["full"]));

blobRoutes.put("/:blobId", async (c) => {
  const adminKey = c.env.ADMIN_ACCESS_KEY;
  if (adminKey) {
    const provided = c.req.header("X-LaifOS-Admin-Key") ?? "";
    if (!provided || !constantTimeEqual(provided, adminKey)) {
      return c.json({ error: "R2_ADMIN_ONLY", message: "R2 uploads are restricted to the admin." }, 403);
    }
  }

  const blobId = c.req.param("blobId");
  if (!BLOB_ID_PATTERN.test(blobId)) {
    return c.json({ error: "INVALID_INPUT", message: "Invalid blobId format." }, 400);
  }

  const contentLength = Number(c.req.header("content-length") ?? "0");
  if (contentLength > MAX_BLOB_BYTES) {
    return c.json({ error: "PAYLOAD_TOO_LARGE", message: "Blob exceeds 5 MiB limit." }, 413);
  }

  const body = await c.req.arrayBuffer();
  if (!body.byteLength) return c.json({ error: "INVALID_INPUT" }, 400);
  if (body.byteLength > MAX_BLOB_BYTES) {
    return c.json({ error: "PAYLOAD_TOO_LARGE", message: "Blob exceeds 5 MiB limit." }, 413);
  }

  const session = c.get("session");
  const usageRow = await c.env.DB.prepare(
    "SELECT COALESCE(SUM(size_bytes), 0) AS total FROM blobs_meta WHERE vault_id = ? AND blob_id != ?",
  )
    .bind(session.vaultId, blobId)
    .first<{ total: number }>();
  if ((usageRow?.total ?? 0) + body.byteLength > MAX_TOTAL_BLOBS_BYTES) {
    return c.json({ error: "QUOTA_EXCEEDED", message: "R2 free-tier safety limit (2 GiB) reached." }, 413);
  }

  const r2Key = `${session.vaultId}/${blobId}`;
  await c.env.BLOBS.put(r2Key, body, {
    httpMetadata: { contentType: "application/octet-stream" },
  });

  await c.env.DB.prepare(
    "INSERT OR REPLACE INTO blobs_meta (blob_id, vault_id, size_bytes, created_at) VALUES (?, ?, ?, ?)",
  )
    .bind(blobId, session.vaultId, body.byteLength, new Date().toISOString())
    .run();

  return c.json({ ok: true, blobId, sizeBytes: body.byteLength }, 201);
});

blobRoutes.get("/:blobId", async (c) => {
  const blobId = c.req.param("blobId");
  if (!BLOB_ID_PATTERN.test(blobId)) {
    return c.json({ error: "INVALID_INPUT", message: "Invalid blobId format." }, 400);
  }

  const session = c.get("session");
  const r2Key = `${session.vaultId}/${blobId}`;
  const object = await c.env.BLOBS.get(r2Key);
  if (!object) {
    return c.json({ error: "NOT_FOUND", message: "Blob not found." }, 404);
  }

  return new Response(object.body, {
    status: 200,
    headers: {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

blobRoutes.delete("/:blobId", async (c) => {
  const blobId = c.req.param("blobId");
  if (!BLOB_ID_PATTERN.test(blobId)) {
    return c.json({ error: "INVALID_INPUT", message: "Invalid blobId format." }, 400);
  }

  const session = c.get("session");
  const r2Key = `${session.vaultId}/${blobId}`;
  await c.env.BLOBS.delete(r2Key);
  await c.env.DB.prepare("DELETE FROM blobs_meta WHERE blob_id = ? AND vault_id = ?")
    .bind(blobId, session.vaultId)
    .run();

  return c.json({ ok: true });
});
