import { decryptPayload, encryptPayload, utf8Decode, utf8Encode, wipeBytes } from "@laifos/crypto";
import { aeadEnvelopeSchema, changeSchema, type Change } from "@laifos/core";
import { z } from "zod";
import { PUBLIC_META_SCHEMA, type DropboxVaultMeta } from "./dropbox-client.ts";

export const checkpointSchema = z.object({
  v: z.literal(1),
  meta: PUBLIC_META_SCHEMA,
  processedFileIds: z.array(z.string()),
  changes: changeSchema.array(),
  dropboxCursor: z.string().optional(),
  checkedAtMs: z.number().optional(),
});

export type R2Checkpoint = z.infer<typeof checkpointSchema>;

export function r2CheckpointKey(vaultId: string): string {
  return `mcp-cache/${vaultId}/checkpoint.enc`;
}

export async function loadR2Checkpoint(
  blobs: R2Bucket | undefined,
  vaultId: string | undefined,
  dataKey: CryptoKey,
): Promise<R2Checkpoint | null> {
  if (!blobs || !vaultId) return null;
  try {
    const obj = await blobs.get(r2CheckpointKey(vaultId));
    if (!obj) return null;
    const env = aeadEnvelopeSchema.parse(JSON.parse(await obj.text()));
    const plain = await decryptPayload(dataKey, env, `laifos-mcp-v1|r2-cache|${vaultId}`);
    try {
      return checkpointSchema.parse(JSON.parse(utf8Decode(plain)));
    } finally {
      wipeBytes(plain);
    }
  } catch {
    return null;
  }
}

export async function saveR2Checkpoint(
  blobs: R2Bucket | undefined,
  vaultId: string | undefined,
  dataKey: CryptoKey,
  meta: DropboxVaultMeta,
  processedIds: Set<string>,
  merged: Map<string, Change>,
  dropboxCursor?: string,
): Promise<void> {
  if (!blobs || !vaultId) return;
  try {
    const payload = utf8Encode(
      JSON.stringify({
        v: 1,
        meta,
        processedFileIds: [...processedIds],
        changes: [...merged.values()],
        ...(dropboxCursor ? { dropboxCursor } : {}),
        checkedAtMs: Date.now(),
      }),
    );
    const env = await encryptPayload(dataKey, payload, `laifos-mcp-v1|r2-cache|${vaultId}`);
    await blobs.put(r2CheckpointKey(vaultId), JSON.stringify(env));
  } catch {
    // Cache persistence is best-effort; never fail a tool call on cache write.
  }
}
