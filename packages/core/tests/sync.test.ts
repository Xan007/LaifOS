/// <reference types="@cloudflare/workers-types" />
import { EntityProfile } from "@laifos/entities";
import "fake-indexeddb/auto";
import { vi, afterEach, describe, expect, it } from "vitest";
import type { Argon2idParams } from "@laifos/crypto";
import {
  DEFAULT_USER_SETTINGS,
  habitSchema, chatThreadSchema, chatMessageSchema,
  IndexedDbVaultAdapter,
  journalEntrySchema,
  SyncEngine,
  userSettingsSchema,
  VaultManager,
  type JournalEntry,
} from "../src/index.ts";
import { createApp } from "../../../workers/api/src/app.ts";
import { createTestEnv } from "../../../workers/api/tests/mock-env.ts";

vi.setConfig({testTimeout:30000});
const FAST_KDF: Argon2idParams = {
  v: 1,
  alg: "argon2id",
  memorySize: 1024,
  iterations: 1,
  parallelism: 1,
};

const NOW = "2026-12-20T06:00:00.000Z";
const adapters: IndexedDbVaultAdapter[] = [];

function createAdapter(label: string): IndexedDbVaultAdapter {
  const adapter = new IndexedDbVaultAdapter(`laifos-sync-${label}-${crypto.randomUUID()}`);
  adapters.push(adapter);
  return adapter;
}

async function createWorkerFetch() {
  const app = createApp();
  const { env } = await createTestEnv();
  const fetchFn: typeof fetch = async (input, init) => {
    const req = input instanceof Request ? input : new Request(input, init);
    return app.fetch(req, env);
  };
  return { fetchFn };
}

afterEach(async () => {
  for (const adapter of adapters.splice(0)) {
    await adapter.clearAll();
    await adapter.close();
  }
});

describe("E2EE SyncEngine multi-device", () => {
  it("syncs journal, habits, and API keys from PC to a fresh Android device", async () => {
    const { fetchFn } = await createWorkerFetch();

    // Device A (PC)
    const storageA = createAdapter("pc");
    const managerA = new VaultManager(storageA, { kdfParams: FAST_KDF });
    await managerA.createVault("super-secret-pass");
    const repoA = managerA.getRepo();
    await repoA.put("chat_thread", chatThreadSchema, {
      id: "thread-sync", title: "Private thread", mapContext: {label:"Mapa", trigger:"Private trigger"},
      createdAt: NOW, updatedAt: NOW,
    });
    await repoA.put("chat_message", chatMessageSchema, {
      id: "message-sync", threadId:"thread-sync", role:"user", content:"Private message", createdAt:NOW,
    });
    for (const id of ["thread-sync","message-sync"]) {
      const stored = await storageA.getRecord(id);
      expect(stored?.envelope.iv).toBeTruthy();
      expect(JSON.stringify(stored)).not.toContain("Private");
    }
    const spriteBlobId = crypto.randomUUID();
    const projectBlobId = crypto.randomUUID();
    await repoA.putBlob(spriteBlobId, new Uint8Array([42]));
    await repoA.putBlob(projectBlobId, new Uint8Array([17]));
    await repoA.put("entity", EntityProfile, {
      id: "pet", name: "Test", active: true, scale: "md", movementMode: "wander",
      autonomyLevel: "quiet", respectDespejar: true, dialogues: [], createdAt: NOW, updatedAt: NOW,
      clips: { idle: { state: "idle", spriteBlobId, projectBlobId, frameCount: 1,
        frameWidth: 256, frameHeight: 256, loop: true, fps: 5 } },
    });

    await repoA.put("journal_entry", journalEntrySchema, {
      id: "j-sync-1",
      title: "Nota desde PC",
      content: { doc: { type: "doc" }, plainText: "Todo sincronizado con E2EE." },
      emotions: ["calma"],
      toReread: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    await repoA.put("habit", habitSchema, {
      id: "h-sync-1",
      name: "Leer 15 min",
      type: "positive",
      schedule: "weekly",
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      pinnedToToday: true,
      paused: false,
      order: 0,
      createdAt: NOW,
      updatedAt: NOW,
    });
    await repoA.put("user_settings", userSettingsSchema, {
      ...DEFAULT_USER_SETTINGS,
      id: "settings",
      apiKeys: {
        ...DEFAULT_USER_SETTINGS.apiKeys,
        klipy: "klipy-secret-test-key",
      },
      aiProviders: {
        groq: { enabled: true, apiKey: "gsk_test_123" },
      },
      updatedAt: NOW,
    });

    const syncA = new SyncEngine({ storage: storageA, manager: managerA, fetchFn });
    await syncA.registerCloudVault({
      serverUrl: "https://sync.test",
      accountKey: "yo@laifos.local",
      deviceLabel: "PC",
    });

    // Device B (Android) connects from scratch
    const storageB = createAdapter("android");
    const managerB = new VaultManager(storageB, { kdfParams: FAST_KDF });
    const syncB = new SyncEngine({ storage: storageB, manager: managerB, fetchFn });

    await syncB.connectExistingCloudVault({
      serverUrl: "https://sync.test",
      accountKey: "yo@laifos.local",
      password: "super-secret-pass",
      deviceLabel: "Android",
    });

    const repoB = managerB.getRepo();
    expect((await repoB.get("chat_thread",chatThreadSchema,"thread-sync"))?.mapContext?.trigger).toBe("Private trigger");
    expect((await repoB.get("chat_message",chatMessageSchema,"message-sync"))?.content).toBe("Private message");
    expect(await repoB.getBlob(spriteBlobId)).toEqual(new Uint8Array([42]));
    expect(await repoB.getBlob(projectBlobId)).toEqual(new Uint8Array([17]));
    const entryB = await repoB.get("journal_entry", journalEntrySchema, "j-sync-1");
    const habitB = await repoB.get("habit", habitSchema, "h-sync-1");
    const settingsB = await repoB.get("user_settings", userSettingsSchema, "settings");

    expect(entryB?.title).toBe("Nota desde PC");
    expect(habitB?.name).toBe("Leer 15 min");
    expect(settingsB?.apiKeys.klipy).toBe("klipy-secret-test-key");
    expect(settingsB?.aiProviders?.groq?.apiKey).toBe("gsk_test_123");
  });

  it("preserves both texts as a conflict copy on simultaneous offline journal edits", async () => {
    const { fetchFn } = await createWorkerFetch();

    const storageA = createAdapter("pc-conflict");
    const managerA = new VaultManager(storageA, { kdfParams: FAST_KDF });
    await managerA.createVault("conflict-pass");

    const baseEntry: JournalEntry = {
      id: "j-shared",
      title: "Entrada compartida",
      content: { doc: { type: "doc" }, plainText: "Texto inicial" },
      emotions: [],
      toReread: false,
      createdAt: NOW,
      updatedAt: NOW,
    };
    await managerA.getRepo().put("journal_entry", journalEntrySchema, baseEntry);

    const syncA = new SyncEngine({ storage: storageA, manager: managerA, fetchFn });
    await syncA.registerCloudVault({ serverUrl: "https://sync.test", accountKey: "conflict@local" });

    const storageB = createAdapter("android-conflict");
    const managerB = new VaultManager(storageB, { kdfParams: FAST_KDF });
    const syncB = new SyncEngine({ storage: storageB, manager: managerB, fetchFn });
    await syncB.connectExistingCloudVault({
      serverUrl: "https://sync.test",
      accountKey: "conflict@local",
      password: "conflict-pass",
    });

    // Both edit the same entry offline.
    await managerA.getRepo().put("journal_entry", journalEntrySchema, {
      ...baseEntry,
      title: "Editado en PC",
      content: { doc: { type: "doc" }, plainText: "Versión de PC" },
      updatedAt: "2026-12-20T06:10:00.000Z",
    });
    await syncA.syncNow();

    await managerB.getRepo().put("journal_entry", journalEntrySchema, {
      ...baseEntry,
      title: "Editado en Android",
      content: { doc: { type: "doc" }, plainText: "Versión de Android" },
      updatedAt: "2026-12-20T06:11:00.000Z",
    });

    const summary = await syncB.syncNow();
    expect(summary?.conflictsResolved).toBe(1);

    const allEntries = await managerB.getRepo().list("journal_entry", journalEntrySchema);
    expect(allEntries).toHaveLength(2);
    expect(allEntries.some((e) => e.title === "Editado en PC")).toBe(true);
    expect(allEntries.some((e) => e.title === "Editado en Android (copia en conflicto)")).toBe(true);
  });

  it("uploads RSA-OAEP sealed note while locked and opens it on the other device", async () => {
    const { fetchFn } = await createWorkerFetch();

    const storageA = createAdapter("pc-sealed");
    const managerA = new VaultManager(storageA, { kdfParams: FAST_KDF });
    await managerA.createVault("sealed-pass");
    const syncA = new SyncEngine({ storage: storageA, manager: managerA, fetchFn });
    await syncA.registerCloudVault({ serverUrl: "https://sync.test", accountKey: "sealed@local" });

    const storageB = createAdapter("android-sealed");
    const managerB = new VaultManager(storageB, { kdfParams: FAST_KDF });
    const syncB = new SyncEngine({ storage: storageB, manager: managerB, fetchFn });
    await syncB.connectExistingCloudVault({
      serverUrl: "https://sync.test",
      accountKey: "sealed@local",
      password: "sealed-pass",
    });

    // Device B locks and captures a sealed journal entry.
    managerB.lockVault();
    await managerB.sealOfflineItem({
      kind: "journal_entry",
      entry: {
        title: "Nota sellada remota",
        content: { doc: { type: "doc" }, plainText: "Escrita sin desbloquear." },
        emotions: ["alivio"],
        toReread: false,
      },
    });
    const uploaded = await syncB.uploadLocalSealedQueue();
    expect(uploaded).toBe(1);

    // Device A syncs and imports the sealed entry.
    const summaryA = await syncA.syncNow();
    expect(summaryA?.sealedImported).toBe(1);

    const entriesA = await managerA.getRepo().list("journal_entry", journalEntrySchema);
    expect(entriesA.some((e) => e.title === "Nota sellada remota")).toBe(true);
  });
});
