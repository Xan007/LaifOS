import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";
import {
  IndexedDbVaultAdapter,
  VaultManager,
  SyncClient,
  SyncEngine,
  SyncConnectedError,
  expiredMessage,
  journalEntrySchema,
  sessionFetch,
  type SyncState,
} from "../src/index.ts";

const serverUrl = "https://sync.test";
const now = new Date().toISOString();
const entry = {
  id: "entry",
  title: "first",
  content: { doc: { type: "doc" }, plainText: "content" },
  emotions: [],
  toReread: false,
  createdAt: now,
  updatedAt: now,
};
async function fixture() {
  const name = crypto.randomUUID();
  const storage = new IndexedDbVaultAdapter(name);
  const manager = new VaultManager(storage, {
    kdfParams: { v: 1, alg: "argon2id", memorySize: 1024, iterations: 1, parallelism: 1 },
  });
  const { meta } = await manager.createVault("local-password");
  const repo = manager.getRepo();
  const state: SyncState = {
    serverUrl,
    accountKey: "test",
    sessionId: crypto.randomUUID(),
    deviceId: "device",
    deviceLabel: "PC",
    sessionToken: "X".repeat(43),
    sealedUploadToken: "Y".repeat(43),
    lastServerSeq: 0,
    lastSyncedAt: null,
    totpEnabled: false,
  };
  await storage.putSyncState(state);
  await repo.put("journal_entry", journalEntrySchema, entry);
  return { manager, repo, storage, state, meta, name };
}

describe("vault session and sync durability", () => {
  it("encrypts the full token, aborts requests and invalidates retained repos on lock", async () => {
    const { storage, manager, repo, state, name } = await fixture();
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(name);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const raw = await new Promise<unknown>((resolve, reject) => {
      const req = db.transaction("sync_state").objectStore("sync_state").get("primary");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    expect(JSON.stringify(raw)).not.toContain(state.sessionToken);
    const pending = sessionFetch(
      manager,
      storage,
      (_, init) =>
        new Promise((_, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
        }),
    )(serverUrl);
    manager.lockVault();
    await expect(pending).rejects.toThrow("aborted");
    expect((await storage.getSyncState())?.sessionToken).toBe("");
    expect((await storage.getSyncState())?.sealedUploadToken).toBe(state.sealedUploadToken);
    await manager.unlockVault("local-password");
    await expect(repo.get("journal_entry", journalEntrySchema, entry.id)).rejects.toThrow();
    expect((await storage.getSyncState())?.sessionToken).toBe(state.sessionToken);
    await storage.close();
  });

  it("drops only session credentials on a revoked session", async () => {
    const { storage, manager, repo } = await fixture();
    const engine = new SyncEngine({
      storage,
      manager,
      fetchFn: async () => Response.json({ error: "UNAUTHORIZED" }, { status: 401 }),
    });
    const before = await storage.listSyncOutbox();
    await expect(engine.syncNow()).rejects.toThrow(expiredMessage);
    expect(await storage.getSyncState()).toBeNull();
    expect(await storage.listSyncOutbox()).toEqual(before);
    expect(await repo.get("journal_entry", journalEntrySchema, entry.id)).toEqual(entry);
    await storage.close();
  });

  it("rejects partial rekey and corrupt cloud restore before replacing local records", async () => {
    const { storage, manager, meta } = await fixture();
    const records = await storage.listRecords();
    await expect(manager.changePassword("local-password", "other-password")).rejects.toBeInstanceOf(
      SyncConnectedError,
    );
    await expect(manager.restoreFromCloudSync(meta, "local-password", [])).rejects.toThrow();
    expect(await storage.getMeta()).toEqual(meta);
    expect(await storage.listRecords()).toEqual(records);
    await storage.close();
  });

  it("preserves an edit during push, coalesces calls and never skips an unseen sequence", async () => {
    const { storage, manager, repo } = await fixture();
    const fetchFn = vi.fn<typeof fetch>(async (input) => {
      if (String(input).includes("/pull")) return Response.json({ records: [], nextSeq: 0, hasMore: false });
      if (String(input).endsWith("/push")) {
        await repo.put("journal_entry", journalEntrySchema, { ...entry, title: "second" });
        return Response.json({
          accepted: [{ id: entry.id, version: 1, serverSeq: 3 }],
          conflicts: [],
          serverSeq: 3,
        });
      }
      return Response.json({ items: [] });
    });
    const engine = new SyncEngine({ storage, manager, fetchFn });
    const pending = engine.syncNow();
    expect(engine.syncNow()).toBe(pending);
    expect((await pending)?.lastServerSeq).toBe(0);
    expect((await storage.listSyncOutbox())[0]?.baseVersion).toBe(1);
    expect((await repo.get("journal_entry", journalEntrySchema, entry.id))?.title).toBe("second");
    await storage.close();
  });

  it("retains the outbox after network loss and rejects invalid pull cursors", async () => {
    const { storage, manager } = await fixture();
    const before = await storage.listSyncOutbox();
    const engine = new SyncEngine({
      storage,
      manager,
      fetchFn: async (input) => {
        if (String(input).endsWith("/push")) throw new Error("offline");
        return Response.json({ records: [], nextSeq: 0, hasMore: false });
      },
    });
    await expect(engine.syncNow()).rejects.toThrow("offline");
    expect(await storage.listSyncOutbox()).toEqual(before);
    const client = new SyncClient({
      serverUrl,
      fetchFn: async () => Response.json({ records: [], nextSeq: 0, hasMore: true }),
    });
    await expect(client.pull("test", 0)).rejects.toThrow();
    expect(() => new SyncClient({ serverUrl: "http://sync.test" })).toThrow();
    await storage.close();
  });
});

it("rejects a stale queue acknowledgement without losing the newer record", async () => {
  const { storage, repo } = await fixture();
  const original = await storage.getRecord(entry.id);
  if (!original) throw new Error("Missing fixture");
  await repo.put("journal_entry", journalEntrySchema, { ...entry, title: "later" });
  await expect(storage.commitRecord(original, original, null)).rejects.toThrow();
  expect((await repo.get("journal_entry", journalEntrySchema, entry.id))?.title).toBe("later");
  expect(await storage.listSyncOutbox()).toHaveLength(1);
  await storage.close();
});

it("seeds local records once at registration and tracks disconnected edits", async () => {
  const { storage, repo, state, manager } = await fixture();
  await storage.clearSyncState();
  await storage.replaceVault((await manager.getMeta())!, await storage.listRecords());
  await repo.put("journal_entry", journalEntrySchema, { ...entry, id: "local" });
  expect(await storage.listSyncOutbox()).toEqual([]);
  await storage.putSyncState(state, now);
  const records = await storage.listRecords();
  expect(await storage.listSyncOutbox()).toHaveLength(records.length);
  expect((await storage.listSyncOutbox()).every(item => item.baseVersion === 0)).toBe(true);
  await storage.clearSyncOutbox();
  await storage.clearSyncState();
  await repo.put("journal_entry", journalEntrySchema, { ...entry, title: "edited while disconnected" });
  expect(await storage.listSyncOutbox()).toEqual([]);
  await storage.putSyncState(state);
  expect(await storage.listSyncOutbox()).toMatchObject([{ recordId: entry.id, baseVersion: 1 }]);
  await storage.close();
});
