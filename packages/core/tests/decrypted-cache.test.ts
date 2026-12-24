import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";
import {
  IndexedDbVaultAdapter,
  VaultManager,
  journalEntrySchema,
  planSchema,
} from "../src/index.ts";

describe("In-memory decrypted vault cache", () => {
  it("serves repeated list() and get() calls with 0 extra IndexedDB reads and clears completely on lockVault()", async () => {
    const storage = new IndexedDbVaultAdapter(crypto.randomUUID());
    const manager = new VaultManager(storage, {
      kdfParams: { v: 1, alg: "argon2id", memorySize: 1024, iterations: 1, parallelism: 1 },
    });
    await manager.createVault("cache-test-password");
    const repo = manager.getRepo();
    const now = new Date().toISOString();

    for (let i = 0; i < 12; i++) {
      await repo.put(
        "journal_entry",
        journalEntrySchema,
        journalEntrySchema.parse({
          id: `j-${i}`,
          title: `Entry ${i}`,
          content: { doc: { type: "doc" }, plainText: `Text ${i}` },
          emotions: [],
          toReread: false,
          createdAt: now,
          updatedAt: now,
        }),
      );
    }
    await repo.put(
      "plan",
      planSchema,
      planSchema.parse({
        id: "p-1",
        title: "Plan 1",
        cadence: "once",
        colorHue: 140,
        tapBehavior: "quick-fill",
        stages: [],
        createdAt: now,
        updatedAt: now,
      }),
    );

    // Warm up collections via list()
    const listSpy = vi.spyOn(storage, "listRecords");
    const getSpy = vi.spyOn(storage, "getRecord");

    const firstEntries = await repo.list("journal_entry", journalEntrySchema);
    expect(firstEntries).toHaveLength(12);
    expect(listSpy).toHaveBeenCalledTimes(1);

    // Subsequent tab switches calling list() and get() hit 0 IndexedDB reads / 0 decryptions
    listSpy.mockClear();
    getSpy.mockClear();
    for (let i = 0; i < 5; i++) {
      const again = await repo.list("journal_entry", journalEntrySchema);
      expect(again).toHaveLength(12);
      const single = await repo.get("journal_entry", journalEntrySchema, "j-3");
      expect(single?.title).toBe("Entry 3");
      const missing = await repo.get("journal_entry", journalEntrySchema, "does-not-exist");
      expect(missing).toBeNull();
    }
    expect(listSpy).toHaveBeenCalledTimes(0);
    expect(getSpy).toHaveBeenCalledTimes(0);
    expect(repo.cache.size).toBeGreaterThanOrEqual(13);

    // Locking the vault wipes all decrypted data from memory immediately
    manager.lockVault();
    expect(repo.cache.size).toBe(0);
    await expect(repo.list("journal_entry", journalEntrySchema)).rejects.toThrow("Vault locked");
  });

  it("reflects direct storage writes after invalidateCache()", async () => {
    const storage = new IndexedDbVaultAdapter(crypto.randomUUID());
    const manager = new VaultManager(storage, {
      kdfParams: { v: 1, alg: "argon2id", memorySize: 1024, iterations: 1, parallelism: 1 },
    });
    await manager.createVault("cache-invalidate-password");
    const repo = manager.getRepo();
    const now = new Date().toISOString();

    await repo.put(
      "journal_entry",
      journalEntrySchema,
      journalEntrySchema.parse({
        id: "j-1",
        title: "Initial",
        content: { doc: { type: "doc" }, plainText: "v1" },
        emotions: [],
        toReread: false,
        createdAt: now,
        updatedAt: now,
      }),
    );
    expect((await repo.list("journal_entry", journalEntrySchema))[0]?.title).toBe("Initial");

    // Simulate a remote sync pull writing directly to IndexedDB bypassing EncryptedRepo.put
    const raw = await storage.getRecord("j-1");
    expect(raw).not.toBeNull();
    const { encryptPayload, utf8Encode } = await import("@laifos/crypto");
    const updated = journalEntrySchema.parse({
      id: "j-1",
      title: "From Remote Sync",
      content: { doc: { type: "doc" }, plainText: "v2" },
      emotions: [],
      toReread: false,
      createdAt: now,
      updatedAt: now,
    });
    const envelope = await encryptPayload(
      manager.getDataKey(),
      utf8Encode(JSON.stringify(updated)),
      "laifos-v1|record|journal_entry|j-1",
    );
    await storage.putRecord({ ...raw!, version: raw!.version + 1, envelope });

    repo.invalidateCache("journal_entry");
    const reloaded = await repo.list("journal_entry", journalEntrySchema);
    expect(reloaded[0]?.title).toBe("From Remote Sync");
  });
});
