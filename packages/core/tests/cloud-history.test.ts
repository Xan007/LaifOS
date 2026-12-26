import { EntityProfile } from "@laifos/entities";
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { CloudRateLimitError, journalEntrySchema, habitLogSchema, setRootStatus, type HabitRoot, habitSchema } from "../src/index.ts";

import { now, InMemoryCloudFolderAdapter, device, password, dates, entry, setup } from "./cloud-historyFixtures.ts";
it("syncs encrypted friction, crossed history, working experiments and leaf notes", async () => {
  const { a, b, folder } = await setup();
  const repo = a.manager.getRepo();
  const habit = habitSchema.parse({ ...dates, id: "tree", name: "private-tree", type: "dual",
    schedule: "free", pinnedToToday: true, paused: false, order: 0, fullLeafHue: 148,
    minimalLeafHue: 86, successDefinition: "private-full", minimalDefinition: "private-minimal" });
  const friction: HabitRoot = { id: "f", kind: "friction", text: "private-friction",
    status: "active", createdAt: now };
  const child: HabitRoot = { id: "e", kind: "experiment", text: "private-experiment",
    parentId: friction.id, status: "active", createdAt: now };
  let roots = [friction];
  await repo.put("habit", habitSchema, { ...habit, roots });
  roots = setRootStatus(roots, "f", "crossed");
  await repo.put("habit", habitSchema, { ...habit, roots });
  roots = [...roots, child];
  await repo.put("habit", habitSchema, { ...habit, roots });
  roots = setRootStatus(roots, "e", "working");
  await repo.put("habit", habitSchema, { ...habit, roots });
  const log = habitLogSchema.parse({ id: "day", habitId: habit.id, date: "2026-01-01",
    positiveCount: 1, negativeCount: 0, leafType: "minimal", frictionNote: friction.text, updatedAt: now });
  await repo.put("habit_log", habitLogSchema, log);
  await a.engine.registerCloudFolderVault(folder, "gdrive");
  for (const bytes of folder.files.values()) expect(new TextDecoder().decode(bytes)).not.toContain("private-");
  await b.engine.connectCloudFolderVault(folder, password, "gdrive");
  const restored = b.manager.getRepo();
  expect(await restored.get("habit", habitSchema, habit.id)).toEqual({ ...habit, roots: [
    { ...friction, status: "crossed" }, { ...child, status: "working" },
  ] });
  expect(await restored.get("habit_log", habitLogSchema, log.id)).toEqual(log);
});

it("compacts verified snapshots, preserves journal conflicts and active blobs, and recovers disconnected devices", async () => {
  const { a, b, folder } = await setup();
  await a.engine.registerCloudFolderVault(folder, "dropbox");
  await b.engine.connectCloudFolderVault(folder, password, "dropbox");

  // Create an entity with an encrypted blob that must survive compaction untouched.
  const blobBytes = new TextEncoder().encode("entity-sprite-bytes");
  await a.manager.getRepo().putBlob("sprite-keep", blobBytes);
  await a.manager.getRepo().put("entity", EntityProfile, {
    id: "trazos-keep",
    name: "Trazos",
    active: true,
    movementMode: "wander",
    scale: "md",
    autonomyLevel: "balanced",
    respectDespejar: true,
    clips: {
      idle: {
        state: "idle",
        frameCount: 1,
        frameWidth: 256,
        frameHeight: 256,
        fps: 6,
        loop: true,
        spriteBlobId: "sprite-keep",
      },
    },
    dialogues: [],
    createdAt: now,
    updatedAt: now,
  });

  // Create concurrent journal edits so a conflict copy exists.
  await a.manager.getRepo().put("journal_entry", journalEntrySchema, entry("pc-tip"));
  await b.manager.getRepo().put("journal_entry", journalEntrySchema, entry("phone-tip"));
  await Promise.all([a.engine.syncNow(folder), b.engine.syncNow(folder)]);
  await a.engine.syncNow(folder);
  const deltasBefore = await folder.listFiles("devices/");
  expect(deltasBefore.length).toBeGreaterThanOrEqual(3);

  // If snapshot verification fails on read-back, old deltas must remain completely intact.
  const origRead = folder.readFile.bind(folder);
  folder.readFile = async (path) => {
    const bytes = await origRead(path);
    if (path.startsWith("snapshots/")) {
      const corrupted = bytes.slice();
      corrupted[corrupted.length - 4] = corrupted[corrupted.length - 4]! ^ 1;
      return corrupted;
    }
    return bytes;
  };
  await expect(a.engine.compactCloudFolder(folder, { minDeltas: 2 })).rejects.toThrow();
  folder.readFile = origRead;
  expect((await folder.listFiles("devices/")).length).toBe(deltasBefore.length);

  // Normal compaction succeeds, writes verified snapshot, deletes old deltas, keeps blobs.
  const result = await a.engine.compactCloudFolder(folder, { minDeltas: 2 });
  expect(result.compacted).toBe(true);
  expect(result.removedFiles).toBeGreaterThanOrEqual(deltasBefore.length);
  expect((await folder.listFiles("devices/")).length).toBe(0);
  expect((await folder.listFiles("snapshots/")).length).toBe(1);
  expect((await folder.listFiles("blobs/")).map((f) => f.path)).toContain("blobs/sprite-keep.enc");

  // Disconnected device B (which still has old delta IDs in processedFileIds) recovers seamlessly.
  await b.engine.syncNow(folder);
  const bEntries = await b.manager.getRepo().list("journal_entry", journalEntrySchema);
  expect(bEntries.map((e) => e.content.plainText).sort()).toEqual(["pc-tip", "phone-tip"]);
  expect(await b.manager.getRepo().getBlob("sprite-keep")).toEqual(blobBytes);

  // A brand-new device C restores everything directly from the single snapshot.
  const c = device();
  await c.engine.connectCloudFolderVault(folder, password, "dropbox");
  const cEntries = await c.manager.getRepo().list("journal_entry", journalEntrySchema);
  expect(cEntries.map((e) => e.content.plainText).sort()).toEqual(["pc-tip", "phone-tip"]);
  expect(await c.manager.getRepo().getBlob("sprite-keep")).toEqual(blobBytes);
});

it("restores a long history with one listing and bounded parallel reads", async () => {
  const { a, b, folder } = await setup();
  await a.engine.registerCloudFolderVault(folder, "dropbox");
  for (let i = 1; i <= 12; i++) {
    await a.manager.getRepo().put("journal_entry", journalEntrySchema, entry("update-" + i));
    await a.engine.syncNow(folder);
  }
  let active = 0, peak = 0, listings = 0;
  const list = folder.listFiles.bind(folder), read = folder.readFile.bind(folder);
  folder.listFiles = async prefix => { listings++; return list(prefix); };
  folder.readFile = async path => {
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setTimeout(resolve, 20));
    active--;
    return read(path);
  };
  const counts: number[] = [];
  await b.engine.connectCloudFolderVault(folder, password, "dropbox", undefined, {
    onProgress: event => { if (event.stage === "changes") counts.push(event.done); },
  });
  expect(listings).toBe(1);
  expect(peak).toBe(4);
  expect(counts).toEqual(Array.from({ length: 14 }, (_, i) => i));
  const last = await b.manager.getRepo().get("journal_entry", journalEntrySchema, "entry");
  expect(last?.content.plainText).toBe("update-12");
});

it("cancels before committing a restore and allows retry on the same device", async () => {
  const { a, b, folder } = await setup();
  await a.engine.registerCloudFolderVault(folder, "dropbox");
  const controller = new AbortController();
  await expect(b.engine.connectCloudFolderVault(folder, password, "dropbox", undefined, {
    signal: controller.signal,
    onProgress: event => { if (event.stage === "checking") controller.abort(); },
  })).rejects.toMatchObject({ name: "AbortError" });
  expect(await b.manager.hasVault()).toBe(false);
  expect(b.manager.isUnlocked()).toBe(false);
  await b.engine.connectCloudFolderVault(folder, password);
  expect(b.manager.isUnlocked()).toBe(true);
});

it("retries transient 429 and network errors during multi-file restore without aborting", async () => {
  const { a, b, folder } = await setup();
  await a.engine.registerCloudFolderVault(folder, "dropbox");
  for (let i = 1; i <= 6; i++) {
    await a.manager.getRepo().put("journal_entry", journalEntrySchema, entry("retry-update-" + i));
    await a.engine.syncNow(folder);
  }
  const origRead = folder.readFile.bind(folder);
  const failedOnce = new Set<string>();
  let retriesTriggered = 0;
  folder.readFile = async (path) => {
    if (path.startsWith("devices/") && !failedOnce.has(path)) {
      failedOnce.add(path);
      retriesTriggered++;
      if (retriesTriggered === 1) {
        throw new CloudRateLimitError("rate limited", { status: 429, retryAfterSeconds: 0.01 });
      }
      if (retriesTriggered === 2) {
        throw new TypeError("network reset");
      }
    }
    return origRead(path);
  };
  await b.engine.connectCloudFolderVault(folder, password, "dropbox", undefined, {});
  expect(retriesTriggered).toBeGreaterThanOrEqual(2);
  const last = await b.manager.getRepo().get("journal_entry", journalEntrySchema, "entry");
  expect(last?.content.plainText).toBe("retry-update-6");
});

it("throws a clear Spanish error when connecting to an empty cloud folder", async () => {
  const b = device();
  const emptyFolder = new InMemoryCloudFolderAdapter();
  await expect(b.engine.connectCloudFolderVault(emptyFolder, password, "dropbox")).rejects.toThrow(
    "No encontramos una bóveda en esta cuenta.",
  );
  expect(await b.manager.hasVault()).toBe(false);
});
