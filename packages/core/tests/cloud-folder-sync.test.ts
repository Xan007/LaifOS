import { EntityProfile } from "@laifos/entities";
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import {
  CloudFolderSyncEngine, CloudRateLimitError, IndexedDbVaultAdapter, VaultManager, journalEntrySchema,
  habitLogSchema, setRootStatus, type HabitRoot, habitSchema, planSchema, userSettingsSchema, DEFAULT_USER_SETTINGS, type CloudFolderAdapter,
} from "../src/index.ts";

const now = new Date().toISOString();
class InMemoryCloudFolderAdapter implements CloudFolderAdapter {
  files = new Map<string, Uint8Array>();
  async listFiles(prefix = "") {
    return [...this.files].filter(([path]) => path.startsWith(prefix)).reverse()
      .map(([path, bytes]) => ({ id: path, path, modifiedAt: now, size: bytes.length }));
  }
  async writeFile(path: string, bytes: Uint8Array) {
    if (this.files.has(path)) throw new Error("Duplicate");
    this.files.set(path, bytes.slice());
    return { id: path, path, size: bytes.length, modifiedAt: now };
  }
  async readFile(path: string) { return this.files.get(path)!.slice(); }
  async deleteFile(path: string) { this.files.delete(path); }
}
function device() {
  const storage = new IndexedDbVaultAdapter(crypto.randomUUID());
  const manager = new VaultManager(storage, {
    kdfParams: { v: 1, alg: "argon2id", memorySize: 1024, iterations: 1, parallelism: 1 },
  });
  const engine = new CloudFolderSyncEngine({ storage, manager });
  return { storage, manager, engine };
}
const password = "private-test-password";
const dates = { createdAt: now, updatedAt: now };
const entry = (plainText: string) => journalEntrySchema.parse({
  ...dates, id: "entry", title: "private-title", content: { doc: { type: "doc" }, plainText },
  emotions: [], toReread: false,
});
async function setup() {
  const a = device(), b = device(), folder = new InMemoryCloudFolderAdapter();
  await a.manager.createVault(password);
  await a.manager.getRepo().put("journal_entry", journalEntrySchema, entry("private-text"));
  return { a, b, folder };
}

it("stays local, seeds encrypted collections and restores only after password verification", async () => {
  const { a, b, folder } = await setup();
  const repo = a.manager.getRepo();
  const habit = habitSchema.parse({ ...dates, id: "h", name: "private-habit", type: "positive",
    schedule: "free", pinnedToToday: false, paused: false, order: 0 });
  const plan = planSchema.parse({ ...dates, id: "p", title: "private-plan", cadence: "once",
    colorHue: 42, tapBehavior: "open-canvas", stages: [] });
  const settings = userSettingsSchema.parse({ ...DEFAULT_USER_SETTINGS, updatedAt: now,
    aiProviders: { anthropic: { enabled: true, apiKey: "private-ai-key" } },
    aiFallbackChain: [{ id: "first", provider: "anthropic", model: "private-model", enabled: true }],
    apiKeys: { klipy: "private-media", claude: "private-model" },
    palette: { ...DEFAULT_USER_SETTINGS.palette, preset: "private-palette" } });
  await repo.put("habit", habitSchema, habit);
  await repo.put("plan", planSchema, plan);
  await repo.put("user_settings", userSettingsSchema, settings);
  expect(await a.storage.listSyncOutbox()).toEqual([]);
  await a.engine.registerCloudFolderVault(folder, "dropbox", {
    accessToken: "private-access", refreshToken: "private-refresh", expiresAt: 1,
  });
  for (const bytes of folder.files.values()) expect(new TextDecoder().decode(bytes)).not.toContain("private-");
  expect(Object.keys(JSON.parse(new TextDecoder().decode(await folder.readFile("vault-meta.json")))).sort())
    .toEqual(["authVerifierHash","kdfParams","salt","sealedBoxPublicKey","updatedAt","v","vaultId"]);
  await expect(b.engine.connectCloudFolderVault(folder, "wrong")).rejects.toThrow();
  expect(await b.manager.hasVault()).toBe(false);
  await b.engine.connectCloudFolderVault(folder, password);
  const restored = b.manager.getRepo();
  expect(await restored.get("journal_entry", journalEntrySchema, "entry")).toEqual(entry("private-text"));
  expect(await restored.get("habit", habitSchema, "h")).toEqual(habit);
  expect(await restored.get("plan", planSchema, "p")).toEqual(plan);
  expect(await restored.get("user_settings", userSettingsSchema, "settings")).toEqual(settings);
  await a.storage.folder.disconnect();
  await repo.put("habit", habitSchema, habit);
  expect(await a.storage.listSyncOutbox()).toEqual([]);
  expect(await a.storage.folder.load()).toBeNull();
});

it("preserves both concurrent journal tips even on unordered fresh replay", async () => {
  const { a, b, folder } = await setup();
  await a.engine.registerCloudFolderVault(folder, "gdrive");
  await b.engine.connectCloudFolderVault(folder, password, "gdrive");
  await a.manager.getRepo().put("journal_entry", journalEntrySchema, entry("pc"));
  await b.manager.getRepo().put("journal_entry", journalEntrySchema, entry("phone"));
  await Promise.all([a.engine.syncNow(folder), b.engine.syncNow(folder)]);
  await a.engine.syncNow(folder);
  await b.engine.syncNow(folder);
  const c = device();
  await c.engine.connectCloudFolderVault(folder, password, "gdrive");
  for (const peer of [a,b,c]) {
    const records = await peer.manager.getRepo().list("journal_entry", journalEntrySchema);
    expect(records.map(r => r.content.plainText).sort()).toEqual(["pc", "phone"]);
    expect(records.some(r => r.title.includes("conflicto"))).toBe(true);
    expect(await peer.storage.listSyncOutbox()).toEqual([]);
  }
  const paths = await folder.listFiles("devices/");
  expect(paths).toHaveLength(3);
  expect(new Set(paths.map(p => p.path.split("/")[1])).size).toBe(2);
});

it("binds blobs and deltas to their paths and rejects corruption", async () => {
  const { a, b, folder } = await setup();
  await a.engine.registerCloudFolderVault(folder, "dropbox");
  await b.engine.connectCloudFolderVault(folder, password);
  const data = new TextEncoder().encode("private-binary");
  await a.engine.uploadEncryptedBlob(folder, data, "original");
  expect(await b.engine.downloadEncryptedBlob(folder, "original")).toEqual(data);
  const bytes = await folder.readFile("blobs/original.enc");
  expect(new TextDecoder().decode(bytes)).not.toContain("private-binary");
  await folder.writeFile("blobs/other.enc", bytes);
  await expect(b.engine.downloadEncryptedBlob(folder, "other")).rejects.toThrow();
  bytes[bytes.length - 4] = bytes[bytes.length - 4]! ^ 1;
  folder.files.set("blobs/original.enc", bytes);
  await expect(b.engine.downloadEncryptedBlob(folder, "original")).rejects.toThrow();
  const file = (await folder.listFiles("devices/"))[0]!;
  await folder.writeFile(file.path.replace("delta-", "delta-123-"), await folder.readFile(file.id));
  await expect(b.engine.syncNow(folder)).rejects.toThrow();
});

it("keeps an edit made during upload pending and recovers after a failed request", async () => {
  const { a, folder } = await setup();
  await a.engine.registerCloudFolderVault(folder, "dropbox");
  const save = (text: string) => a.manager.getRepo().put("journal_entry", journalEntrySchema, entry(text));
  await save("sent");
  const write = folder.writeFile.bind(folder);
  folder.writeFile = async (path, bytes) => {
    await save("newer");
    return write(path, bytes);
  };
  await expect(a.engine.syncNow(folder)).rejects.toThrow();
  expect(await a.storage.countSyncOutbox()).toBe(1);
  folder.writeFile = async () => { throw new Error("offline"); };
  await expect(a.engine.syncNow(folder)).rejects.toThrow("offline");
  expect(await a.storage.countSyncOutbox()).toBe(1);
  folder.writeFile = write;
  await a.engine.syncNow(folder);
  expect(await a.storage.countSyncOutbox()).toBe(0);
  const restored = device();
  await restored.engine.connectCloudFolderVault(folder, password);
  const entries = await restored.manager.getRepo().list("journal_entry", journalEntrySchema);
  expect(entries.map(e => e.content.plainText)).toContain("newer");
});

it.each([1, 2])("upgrades v%i without replacing encrypted records and protects local folder tokens", async version => {
  const { a, folder } = await setup();
  const name = crypto.randomUUID();
  const meta = await a.manager.getMeta();
  const existing = await a.storage.listRecords();
  const open = (version: number) => new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, version);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("vault_meta").put(meta, "primary");
      const records = db.createObjectStore("encrypted_records", { keyPath: "id" });
      if (version >= 2) records.createIndex("entityType", "entityType");
      for (const record of existing) records.put(record);
      if (version >= 2) db.createObjectStore("sync_state");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  (await open(version)).close();
  const storage = new IndexedDbVaultAdapter(name);
  const manager = new VaultManager(storage);
  await manager.unlockVault(password);
  expect(await storage.listRecords()).toEqual(existing);
  const engine = new CloudFolderSyncEngine({storage, manager});
  await engine.registerCloudFolderVault(folder, "gdrive", {
    accessToken: "private-access", refreshToken: "private-refresh", expiresAt: 100,
  });
  const db = await open(4);
  expect(Array.from(db.objectStoreNames)).toEqual(expect.arrayContaining([
    "encrypted_records", "encrypted_blobs", "vault_meta", "sync_state", "sync_outbox", "offline_queue",
  ]));
  const store = db.transaction("encrypted_records").objectStore("encrypted_records");
  expect(Array.from(store.indexNames)).toEqual(expect.arrayContaining(["entityType", "updatedAt"]));
  const raw = await new Promise<unknown>(resolve => {
    const req = db.transaction("sync_state").objectStore("sync_state").get("folder");
    req.onsuccess = () => resolve(req.result);
  });
  expect(JSON.stringify(raw)).not.toContain("private-");
  manager.lockVault();
  expect(await storage.folder.load()).toBeNull();
  await manager.unlockVault(password);
  expect((await storage.folder.load())?.credentials?.refreshToken).toBe("private-refresh");
  db.close();
  await storage.close();
});

it.each(["dropbox", "gdrive"] as const)("syncs encrypted entity assets via %s", async provider => {
  const a = device(), b = device(), folder = new InMemoryCloudFolderAdapter();
  await a.manager.createVault(password);
  const repo = a.manager.getRepo();
  const bytes = new TextEncoder().encode("private pixels");
  await repo.putBlob("sheet-id", bytes);
  await repo.putBlob("project-id", bytes);
  await repo.put('entity', EntityProfile, {
    id: 'test',
    name: 'secret name',
    active: true,
    movementMode: 'wander',
    scale: 'md',
    autonomyLevel: 'balanced',
    respectDespejar: true,
    clips: {
      idle: {
        state: 'idle',
        frameCount: 1,
        frameWidth: 256,
        frameHeight: 256,
        fps: 6,
        loop: true,
        spriteBlobId: 'sheet-id',
        projectBlobId: 'project-id',
      },
    },
    dialogues: [],
    createdAt: now,
    updatedAt: now,
  });
  await a.engine.registerCloudFolderVault(folder, provider);
  expect(new TextDecoder().decode(await folder.readFile("blobs/sheet-id.enc"))).not.toContain("private pixels");
  await b.engine.connectCloudFolderVault(folder, password, provider);
  expect(await b.manager.getRepo().get("entity", EntityProfile, "test")).toMatchObject({name:"secret name"});
  expect(await b.manager.getRepo().getBlob("project-id")).toEqual(bytes);
  expect(await b.manager.getRepo().getBlob("sheet-id")).toEqual(bytes);
  const profile = (await repo.get("entity", EntityProfile, "test"))!;
  await repo.putBlob("next-sheet", bytes);
  await repo.put("entity", EntityProfile, { ...profile, updatedAt: new Date().toISOString(),
    clips: { idle: { ...profile.clips.idle!, spriteBlobId: "next-sheet" } } });
  await a.engine.syncNow(folder);
  const path = "blobs/next-sheet.enc";
  const original = await folder.readFile(path);
  folder.files.set(path, await folder.readFile("blobs/project-id.enc"));
  await expect(b.engine.syncNow(folder)).rejects.toThrow();
  expect(await b.storage.getBlob("next-sheet")).toBeUndefined();
  folder.files.set(path, original);
  await b.engine.syncNow(folder);
  expect(await b.manager.getRepo().getBlob("next-sheet")).toEqual(bytes);
});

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
