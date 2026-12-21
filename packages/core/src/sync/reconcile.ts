import { blobIds, EntityProfile } from "@laifos/entities";
import { utf8Encode } from "@laifos/crypto";
import { journalEntrySchema, type EncryptedRecord } from "../schemas/index.ts";
import type { VaultStorageAdapter } from "../storage/storage-adapter.ts";
import type { VaultManager } from "../vault/vault-session.ts";
import { validateRecord } from "../vault/staging.ts";
import type { SyncClient, PushRecordPayload } from "./sync-client.ts";
import type { ServerSyncRecord, SyncState } from "./types.ts";

function same(a: EncryptedRecord, b: EncryptedRecord) {
  return a.envelope.ct === b.envelope.ct && a.envelope.iv === b.envelope.iv;
}

export async function reconcile(
  storage: VaultStorageAdapter,
  manager: VaultManager,
  client: SyncClient,
  state: SyncState,
  now: () => Date,
  signal: AbortSignal,
) {
  let since = state.lastServerSeq;
  let pulled = 0,
    pushed = 0,
    conflictsResolved = 0,
    sealedImported = 0;
  const key = manager.getDataKey();

  async function merge(remote: ServerSyncRecord) {
    signal.throwIfAborted();
    const { serverSeq, ...record } = remote;
    await validateRecord(key, record);
    const local = await storage.getRecord(record.id);
    const pending = (await storage.listSyncOutbox()).find((item) => item.recordId === record.id);
    signal.throwIfAborted();
    if (local && local.entityType !== record.entityType) throw new Error("Tipo incompatible.");
    if (local && !same(local, record)) {
      if (pending && pending.baseVersion >= record.version) return;
      if (!pending && local.version > record.version) return;
      if (pending) {
        conflictsResolved++;
        if (local.entityType === "journal_entry" && local.deletedAt === null) {
          const entry = journalEntrySchema.parse(await validateRecord(key, local));
          const id = "conflict-" + local.envelope.iv + "-" + serverSeq;
          if (!(await storage.getRecord(id))) {
            const updatedAt = now().toISOString();
            signal.throwIfAborted();
            await manager.getRepo().put(
              "journal_entry",
              journalEntrySchema,
              {
                ...entry,
                id,
                title: (entry.title || "Sin título") + " (copia en conflicto)",
                updatedAt,
              },
              { updatedAt },
            );
          }
        } else if (
          Date.parse(local.updatedAt) > Date.parse(record.updatedAt) ||
          (local.updatedAt === record.updatedAt && local.version > record.version)
        ) {
          await storage.commitRecord({ ...local, version: Math.max(record.version + 1, local.version) }, local, {
            recordId: local.id,
            entityType: local.entityType,
            baseVersion: record.version,
            queuedAt: now().toISOString(),
          });
          return;
        }
      }
    }
    signal.throwIfAborted();
    await storage.commitRecord(record, local, null);
  }

  // Only advance through pages actually observed. A push may interleave with another device.
  for (;;) {
    const page = await client.pull(state.sessionToken, since);
    for (const remote of page.records) {
      await merge(remote);
      pulled++;
    }
    since = page.nextSeq;
    if (!page.hasMore) break;
  }

  const queue = await storage.listSyncOutbox();
  queue.sort((a, b) => Number(b.entityType === "vault_secrets") - Number(a.entityType === "vault_secrets"));
  for (let offset = 0; offset < queue.length; offset += 4) {
    const payload: PushRecordPayload[] = [];
    const snapshot = new Map<string, EncryptedRecord>();
    for (const item of queue.slice(offset, offset + 4)) {
      const record = await storage.getRecord(item.recordId);
      if (!record) throw new Error("Falta un registro pendiente.");
      if (record.entityType === "entity") {
        const profile = EntityProfile.parse(await validateRecord(key, record));
        for (const id of blobIds([profile])) {
          const blob = await storage.getBlob(id);
          if (!blob) throw new Error("Falta un archivo de la entidad.");
          signal.throwIfAborted();
          await client.putBlob(state.sessionToken, id, utf8Encode(JSON.stringify(blob.envelope)));
        }
      }
      snapshot.set(record.id, record);
      payload.push({ ...record, baseVersion: item.baseVersion });
    }
    const result = await client.push(state.sessionToken, payload);
    signal.throwIfAborted();
    const ids = [...result.accepted, ...result.conflicts].map((item) => item.id);
    if (ids.length !== snapshot.size || new Set(ids).size !== ids.length || ids.some((id) => !snapshot.has(id)))
      throw new Error("Confirmación incompleta del servidor.");
    for (const ack of result.accepted) {
      const sent = snapshot.get(ack.id);
      const current = await storage.getRecord(ack.id);
      if (!current || !sent || ack.version < sent.version) throw new Error("Versión inválida.");
      signal.throwIfAborted();
      if (same(current, sent)) {
        await storage.commitRecord({ ...current, version: ack.version }, current, null);
      } else {
        await storage.commitRecord({ ...current, version: Math.max(current.version, ack.version + 1) }, current, {
          recordId: current.id,
          entityType: current.entityType,
          baseVersion: ack.version,
          queuedAt: now().toISOString(),
        });
      }
      pushed++;
    }
    for (const conflict of result.conflicts) {
      if (conflict.id !== conflict.serverRecord.id) throw new Error("Conflicto inválido.");
      await merge(conflict.serverRecord);
    }
  }

  const sealed = await client.listSealed(state.sessionToken);
  for (const item of sealed.items) {
    signal.throwIfAborted();
    if (await manager.openRemoteSealedRecord(item)) {
      await client.deleteSealed(state.sessionToken, item.id);
      sealedImported++;
    }
  }
  const lastSyncedAt = now().toISOString();
  const current = await storage.getSyncState();
  signal.throwIfAborted();
  if (current?.sessionId !== state.sessionId) throw new Error("La sesión cambió.");
  await storage.putSyncState({ ...current, lastServerSeq: since, lastSyncedAt });
  return { pulled, pushed, conflictsResolved, sealedImported, lastServerSeq: since, lastSyncedAt };
}
