import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { journalEntrySchema, needsCloudFolderCompaction } from "../src/index.ts";
import { SimulatedDropboxAdapter, makeDevice, password, mkEntry } from "./mocks/cloud-folder.ts";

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

  it("recovers a stale phone across multiple compaction generations and pushes its local changes", async () => {
    const pc = makeDevice();
    const phone = makeDevice();
    const folder = new SimulatedDropboxAdapter();

    await pc.manager.createVault(password);
    await pc.manager.getRepo().put("journal_entry", journalEntrySchema, mkEntry("seed", "initial"));
    await pc.engine.registerCloudFolderVault(folder, "dropbox");
    await phone.engine.connectCloudFolderVault(folder, password, "dropbox");

    // Phone goes offline and creates a local edit that must later reach PC via Dropbox.
    await phone.manager.getRepo().put(
      "journal_entry",
      journalEntrySchema,
      mkEntry("from-phone", "written offline on phone", "2026-06-10T10:00:00.000Z"),
    );

    // PC runs 3 separate compaction generations so snapshot #1 (which listed phone's original
    // processedFileIds) is itself purged, leaving only snapshots #2 and #3 in Dropbox.
    for (let gen = 1; gen <= 3; gen++) {
      for (let i = 0; i < 3; i++) {
        await pc.manager.getRepo().put(
          "journal_entry",
          journalEntrySchema,
          mkEntry(`pc-gen-${gen}-${i}`, `pc text ${gen}-${i}`, `2026-06-0${gen}T0${i}:00:00.000Z`),
        );
        await pc.engine.syncNow(folder);
      }
      const res = await pc.engine.compactCloudFolder(folder, { minDeltas: 2, minBytes: 0 });
      expect(res.compacted).toBe(true);
    }

    // Confirm only the latest 2 snapshots remain and none of phone's initial delta IDs exist.
    const remainingSnapshots = await folder.listFiles("snapshots/");
    expect(remainingSnapshots.length).toBe(2);
    expect((await folder.listFiles("devices/")).length).toBe(0);

    // Phone wakes up and syncs: must NOT throw "Faltan cambios en la nube. Revisa tu carpeta."
    await phone.engine.syncNow(folder);
    expect(await phone.storage.countSyncOutbox()).toBe(0);

    // Phone received PC's latest entries AND pushed its own entry to Dropbox.
    const phoneEntries = await phone.manager.getRepo().list("journal_entry", journalEntrySchema);
    expect(phoneEntries.map((e) => e.id)).toContain("pc-gen-3-2");
    expect(phoneEntries.map((e) => e.id)).toContain("from-phone");

    // PC syncs and receives phone's entry.
    await pc.engine.syncNow(folder);
    const pcFromPhone = await pc.manager.getRepo().get("journal_entry", journalEntrySchema, "from-phone");
    expect(pcFromPhone?.content.plainText).toBe("written offline on phone");
  });

  it("recovers when an already-processed snapshot's compacted deltas finish deleting asynchronously", async () => {
    const pc = makeDevice();
    const phone = makeDevice();
    const folder = new SimulatedDropboxAdapter();

    await pc.manager.createVault(password);
    await pc.engine.registerCloudFolderVault(folder, "dropbox");
    await phone.engine.connectCloudFolderVault(folder, password, "dropbox");

    for (let i = 0; i < 3; i++) {
      await pc.manager.getRepo().put("journal_entry", journalEntrySchema, mkEntry(`race-${i}`, `v${i}`));
      await pc.engine.syncNow(folder);
    }
    await phone.engine.syncNow(folder);

    // Simulate delete_batch delaying deletion until after phone syncs the new snapshot.
    const deferredDeletes: string[] = [];
    const origDeleteFiles = folder.deleteFiles.bind(folder);
    folder.deleteFiles = async (paths) => {
      deferredDeletes.push(...paths);
    };

    const compactRes = await pc.engine.compactCloudFolder(folder, { minDeltas: 2, minBytes: 0 });
    expect(compactRes.compacted).toBe(true);
    expect(deferredDeletes.length).toBeGreaterThanOrEqual(3);
    folder.deleteFiles = origDeleteFiles;

    // Phone syncs while the old deltas are still lingering alongside the new snapshot.
    await phone.engine.syncNow(folder);

    // Now the async delete_batch finishes deleting those old deltas.
    await folder.deleteFiles(deferredDeletes);
    expect((await folder.listFiles("devices/")).length).toBe(0);

    // Phone makes a new edit and syncs again (snapshot is already in phone's processedFileIds).
    await phone.manager.getRepo().put("journal_entry", journalEntrySchema, mkEntry("after-purge", "synced ok"));
    await phone.engine.syncNow(folder);
    expect(await phone.storage.countSyncOutbox()).toBe(0);

    await pc.engine.syncNow(folder);
    const synced = await pc.manager.getRepo().get("journal_entry", journalEntrySchema, "after-purge");
    expect(synced?.content.plainText).toBe("synced ok");
  });

  it("still throws when genuinely uncompacted deltas go missing from the cloud folder", async () => {
    const pc = makeDevice();
    const phone = makeDevice();
    const folder = new SimulatedDropboxAdapter();

    await pc.manager.createVault(password);
    await pc.manager.getRepo().put("journal_entry", journalEntrySchema, mkEntry("d1", "one"));
    await pc.engine.registerCloudFolderVault(folder, "dropbox");
    await phone.engine.connectCloudFolderVault(folder, password, "dropbox");

    // Case 1: no snapshots at all, delta manually deleted.
    const initialDeltas = await folder.listFiles("devices/");
    expect(initialDeltas.length).toBe(1);
    await folder.deleteFile(initialDeltas[0]!.id);
    await expect(phone.engine.syncNow(folder)).rejects.toThrow("Faltan cambios en la nube. Revisa tu carpeta.");

    // Case 2: snapshot exists and was processed, then a newer post-snapshot delta is deleted without compaction.
    const pc2 = makeDevice();
    const phone2 = makeDevice();
    const folder2 = new SimulatedDropboxAdapter();
    await pc2.manager.createVault(password);
    await pc2.engine.registerCloudFolderVault(folder2, "dropbox");
    await phone2.engine.connectCloudFolderVault(folder2, password, "dropbox");
    for (let i = 0; i < 2; i++) {
      await pc2.manager.getRepo().put("journal_entry", journalEntrySchema, mkEntry(`pre-${i}`, `p${i}`));
      await pc2.engine.syncNow(folder2);
    }
    await pc2.engine.compactCloudFolder(folder2, { minDeltas: 2, minBytes: 0 });
    await pc2.manager.getRepo().put("journal_entry", journalEntrySchema, mkEntry("post-snap", "after"));
    await pc2.engine.syncNow(folder2);
    await phone2.engine.syncNow(folder2);

    const postDeltas = await folder2.listFiles("devices/");
    expect(postDeltas.length).toBe(1);
    await folder2.deleteFile(postDeltas[0]!.id);
    await expect(phone2.engine.syncNow(folder2)).rejects.toThrow("Faltan cambios en la nube. Revisa tu carpeta.");
  });

  it("short-circuits no-op syncs without touching IDB or cache, and still pulls concurrent multi-device edits", async () => {
    const pc = makeDevice();
    const phone = makeDevice();
    const folder = new SimulatedDropboxAdapter();

    await pc.manager.createVault(password);
    await pc.manager.getRepo().put("journal_entry", journalEntrySchema, mkEntry("shared", "v1"));
    await pc.engine.registerCloudFolderVault(folder, "dropbox");
    await phone.engine.connectCloudFolderVault(folder, password, "dropbox");

    // Warm decrypted cache on PC
    const pcRepo = pc.manager.getRepo();
    await pcRepo.list("journal_entry", journalEntrySchema);
    expect(pcRepo.cache.hasCollection("journal_entry")).toBe(true);

    const stateBefore = await pc.storage.folder.load();
    folder.resetCounts();

    // No-op sync: 0 remote changes, 0 local changes
    const noopResult = await pc.engine.syncNowWithResult(folder);
    expect(noopResult.pulled).toBe(0);
    expect(noopResult.pushed).toBe(0);
    expect(folder.counts.listFiles).toBe(1);
    expect(folder.counts.readFile).toBe(1);
    expect(folder.counts.writeFile).toBe(0);
    expect(needsCloudFolderCompaction(noopResult.inventory)).toBe(false);
    // FolderState revision & lastSyncedAt unchanged (no IDB write) and cache stays warm
    const stateAfter = await pc.storage.folder.load();
    expect(stateAfter?.revision).toBe(stateBefore?.revision);
    expect(stateAfter?.lastSyncedAt).toBe(stateBefore?.lastSyncedAt);
    expect(pcRepo.cache.hasCollection("journal_entry")).toBe(true);

    // Local-only push on PC keeps decrypted cache warm
    await pcRepo.put("journal_entry", journalEntrySchema, mkEntry("pc-only", "from pc"));
    const pushResult = await pc.engine.syncNowWithResult(folder);
    expect(pushResult.pulled).toBe(0);
    expect(pushResult.pushed).toBe(1);
    expect(pcRepo.cache.hasCollection("journal_entry")).toBe(true);

    // Concurrent edit from phone is pulled and invalidates PC's cache so PC sees it immediately
    await phone.manager.getRepo().put("journal_entry", journalEntrySchema, mkEntry("from-phone", "hello from phone"));
    await phone.engine.syncNow(folder);
    const pullResult = await pc.engine.syncNowWithResult(folder);
    expect(pullResult.pulled).toBeGreaterThan(0);
    expect(pcRepo.cache.hasCollection("journal_entry")).toBe(false);
    const fetched = await pcRepo.get("journal_entry", journalEntrySchema, "from-phone");
    expect(fetched?.content.plainText).toBe("hello from phone");
  });
});
