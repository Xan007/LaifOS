import { Hono } from "hono";
import { requireAuth } from "../middleware/auth.ts";
import type { AppVariables, Env } from "../types.ts";

const MAX_BLOB_BYTES = 5 * 1024 * 1024; // 5 MiB
const BLOB_ID_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

export const blobRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

blobRoutes.use("*", requireAuth(["full"]));

blobRoutes.put("/:blobId", async (c) => {
  const blobId = c.req.param("blobId");
  if (!BLOB_ID_PATTERN.test(blobId)) {
    return c.json({ error: "INVALID_INPUT", message: "Invalid blobId format." }, 400);
  }

  const contentLength = Number(c.req.header("content-length") ?? "0");
  if (contentLength > MAX_BLOB_BYTES) {
    return c.json({ error: "PAYLOAD_TOO_LARGE", message: "Blob exceeds 5 MiB limit." }, 413);
  }

  const body = await c.req.arrayBuffer();
  if (!body.byteLength) return c.json({error:"INVALID_INPUT"},400);
  if (body.byteLength > MAX_BLOB_BYTES) {
    return c.json({ error: "PAYLOAD_TOO_LARGE", message: "Blob exceeds 5 MiB limit." }, 413);
  }

  const session = c.get("session");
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
