import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import {
  CloudFolderSyncEngine,
  IndexedDbVaultAdapter,
  VaultManager,
  journalEntrySchema,
  type CloudFolderAdapter,
} from "../src/index.ts";

class SimulatedDropboxAdapter implements CloudFolderAdapter {
  files = new Map<string, Uint8Array>();
  counts = { listFiles: 0, readFile: 0, writeFile: 0, deleteFile: 0, deleteFiles: 0 };

  resetCounts() {
    this.counts = { listFiles: 0, readFile: 0, writeFile: 0, deleteFile: 0, deleteFiles: 0 };
  }

  async listFiles(prefix = "") {
    this.counts.listFiles++;
    const now = new Date().toISOString();
    return [...this.files]
      .filter(([path]) => path.startsWith(prefix))
      .reverse()
      .map(([path, bytes]) => ({ id: path, path, modifiedAt: now, size: bytes.length }));
  }

  async writeFile(path: string, bytes: Uint8Array) {
    this.counts.writeFile++;
    if (this.files.has(path)) throw new Error("Duplicate");
    this.files.set(path, bytes.slice());
    return { id: path, path, size: bytes.length, modifiedAt: new Date().toISOString() };
  }

  async readFile(path: string) {
    this.counts.readFile++;
    return this.files.get(path)!.slice();
  }

  async deleteFile(path: string) {
    this.counts.deleteFile++;
    this.files.delete(path);
  }

  async deleteFiles(paths: readonly string[]) {
    this.counts.deleteFiles++;
    for (const p of paths) this.files.delete(p);
  }
}

function makeDevice() {
  const storage = new IndexedDbVaultAdapter(crypto.randomUUID());
  const manager = new VaultManager(storage, {
    kdfParams: { v: 1, alg: "argon2id", memorySize: 1024, iterations: 1, parallelism: 1 },
  });
  const engine = new CloudFolderSyncEngine({ storage, manager });
  return { storage, manager, engine };
}

const password = "compaction-test-password";
const mkEntry = (id: string, text: string, updatedAt = new Date().toISOString()) =>
  journalEntrySchema.parse({
    id,
    title: `Entry ${id}`,
    content: { doc: { type: "doc" }, plainText: text },
    emotions: [],
    toReread: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt,
  });

describe("Dropbox anti-explosion, no-op write guard, and safe compaction", () => {
  it("prevents no-op writes from changing IV or enqueuing outbox", async () => {
    const a = makeDevice();
    const folder = new SimulatedDropboxAdapter();
    await a.manager.createVault(password);
    await a.engine.registerCloudFolderVault(folder, "dropbox");

    const repo = a.manager.getRepo();
    const first = await repo.put("journal_entry", journalEntrySchema, mkEntry("e1", "hello", "2026-01-01T00:00:00.000Z"));
    await a.engine.syncNow(folder);
    expect(await a.storage.countSyncOutbox()).toBe(0);

    folder.resetCounts();
    const second = await repo.put("journal_entry", journalEntrySchema, mkEntry("e1", "hello", "2026-06-01T12:00:00.000Z"));
    expect(second.envelope.iv).toBe(first.envelope.iv);
    expect(await a.storage.countSyncOutbox()).toBe(0);

    await a.engine.syncNow(folder);
    expect(folder.counts.writeFile).toBe(0);
    // Single listFiles per sync (was 2 before optimization)
    expect(folder.counts.listFiles).toBe(1);
    // Warm pull does 0 readFile for already-processed deltas (only reads vault-meta.json)
    expect(folder.counts.readFile).toBe(1);
  });

  it("keeps remote folder <= 3 files across 30 edits + no-op writes + 15 sync cycles with 100% restore integrity", async () => {
    const a = makeDevice();
    const folder = new SimulatedDropboxAdapter();
    await a.manager.createVault(password);
    await a.engine.registerCloudFolderVault(folder, "dropbox");
    const repo = a.manager.getRepo();

    for (let cycle = 0; cycle < 15; cycle++) {
      await repo.put("journal_entry", journalEntrySchema, mkEntry(`e-${cycle % 6}`, `v${cycle}-a`));
      await repo.put("journal_entry", journalEntrySchema, mkEntry(`e-${(cycle + 1) % 6}`, `v${cycle}-b`));
      // No-op writes simulating tab switches or focus/blur without real changes
      await repo.put("journal_entry", journalEntrySchema, mkEntry(`e-${cycle % 6}`, `v${cycle}-a`, new Date(Date.now() + 5000).toISOString()));
      await a.engine.syncNow(folder);
      await a.engine.compactCloudFolder(folder, { minDeltas: 12, minBytes: 256 * 1024 });
    }

    // Final manual compaction
    await a.engine.compactCloudFolder(folder, { minDeltas: 1, minBytes: 0 });

    const stats = await a.engine.countRemoteFiles(folder);
    expect(stats.deltas).toBe(0);
    expect(stats.syncFiles).toBeLessThanOrEqual(2);
    expect(folder.files.size).toBeLessThanOrEqual(3); // vault-meta.json + <=2 snapshots

    // Restore on a brand new device from scratch
    const b = makeDevice();
    await b.engine.connectCloudFolderVault(folder, password, "dropbox");
    const restored = await b.manager.getRepo().list("journal_entry", journalEntrySchema);
    const original = await repo.list("journal_entry", journalEntrySchema);
    expect(restored.map((e) => [e.id, e.content.plainText]).sort()).toEqual(
      original.map((e) => [e.id, e.content.plainText]).sort(),
    );
  });

  it("never deletes any previous delta if snapshot upload, verification, or local save fails", async () => {
    const a = makeDevice();
    const folder = new SimulatedDropboxAdapter();
    await a.manager.createVault(password);
    await a.engine.registerCloudFolderVault(folder, "dropbox");
    const repo = a.manager.getRepo();

    for (let i = 0; i < 4; i++) {
      await repo.put("journal_entry", journalEntrySchema, mkEntry(`r-${i}`, `body-${i}`));
      await a.engine.syncNow(folder);
    }
    const deltasBefore = (await folder.listFiles("devices/")).map((f) => f.id);
    expect(deltasBefore.length).toBeGreaterThanOrEqual(4);

    // 1. Snapshot upload failure
    const origWrite = folder.writeFile.bind(folder);
    folder.writeFile = async (path, bytes) => {
      if (path.startsWith("snapshots/")) throw new Error("upload failed");
      return origWrite(path, bytes);
    };
    folder.resetCounts();
    await expect(a.engine.compactCloudFolder(folder, { minDeltas: 2 })).rejects.toThrow("upload failed");
    expect(folder.counts.deleteFile).toBe(0);
    expect(folder.counts.deleteFiles).toBe(0);
    expect((await folder.listFiles("devices/")).map((f) => f.id)).toEqual(deltasBefore);
    folder.writeFile = origWrite;

    // 2. Verification read failure
    const origRead = folder.readFile.bind(folder);
    folder.readFile = async (path) => {
      if (path.startsWith("snapshots/")) throw new Error("verify read failed");
      return origRead(path);
    };
    await expect(a.engine.compactCloudFolder(folder, { minDeltas: 2 })).rejects.toThrow("verify read failed");
    expect((await folder.listFiles("devices/")).map((f) => f.id)).toEqual(deltasBefore);
    folder.readFile = origRead;

    // 3. Local folder.save failure
    const origSave = a.storage.folder.save.bind(a.storage.folder);
    a.storage.folder.save = async () => {
      throw new Error("idb save failed");
    };
    folder.resetCounts();
    await expect(a.engine.compactCloudFolder(folder, { minDeltas: 2 })).rejects.toThrow("idb save failed");
    expect(folder.counts.deleteFile).toBe(0);
    expect(folder.counts.deleteFiles).toBe(0);
    expect((await folder.listFiles("devices/")).map((f) => f.id)).toEqual(deltasBefore);
    a.storage.folder.save = origSave;
  });
});
