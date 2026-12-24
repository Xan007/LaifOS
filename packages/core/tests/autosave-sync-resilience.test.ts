import assert from "node:assert/strict";
import { test } from "vitest";
import "fake-indexeddb/auto";
import {
  CloudRateLimitError,
  computeRateLimitBackoffMs,
  detectDuplicateJournalGroups,
  EncryptedRepo,
  IndexedDbVaultAdapter,
  journalEntrySchema,
  request,
  type JournalEntry,
} from "../src/index.ts";
import { mergeChanges } from "../src/sync/folder-merge.ts";

async function makeKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
}

function makeEntry(overrides: Partial<JournalEntry> & { id: string }): JournalEntry {
  const now = overrides.createdAt ?? "2026-12-23T10:00:00.000Z";
  return {
    title: "",
    content: { doc: { type: "doc", html: "" }, plainText: "" },
    emotions: [],
    toReread: false,
    createdAt: now,
    updatedAt: overrides.updatedAt ?? now,
    deletedAt: null,
    ...overrides,
  };
}

test("sync_outbox coalesces 15 sequential updates into 1 pending record preserving baseVersion", async () => {
  const storage = new IndexedDbVaultAdapter(`laifos-outbox-test-${crypto.randomUUID()}`);
  try {
    const key = await makeKey();
    storage.bindSessionKey(() => key);
    const repo = new EncryptedRepo(storage, () => key);
    await storage.putSyncState({
      serverUrl: "https://example.test",
      accountKey: "acc",
      deviceId: crypto.randomUUID(),
      deviceLabel: "test-device",
      sessionToken: "a".repeat(43),
      sessionId: crypto.randomUUID(),
      lastServerSeq: 0,
      lastSyncedAt: null,
      totpEnabled: false,
    });

    const id = crypto.randomUUID();
    for (let i = 1; i <= 15; i++) {
      await repo.put(
        "journal_entry",
        journalEntrySchema,
        makeEntry({
          id,
          title: "Diario",
          content: { doc: { type: "doc", html: `<p>Texto ${i}</p>` }, plainText: `Texto ${i}` },
          updatedAt: new Date(Date.parse("2026-12-23T10:00:00.000Z") + i * 1000).toISOString(),
        }),
      );
    }

    const outbox = await storage.listSyncOutbox();
    assert.equal(outbox.length, 1);
    assert.equal(outbox[0]?.recordId, id);
    assert.equal(outbox[0]?.baseVersion, 0);
  } finally {
    await storage.clearAll();
    await storage.close();
  }
});

test("mergeChanges never creates conflict copies for same deviceId or identical content", async () => {
  const key = await makeKey();
  const storage = new IndexedDbVaultAdapter(`laifos-merge-test-${crypto.randomUUID()}`);
  try {
    const repo = new EncryptedRepo(storage, () => key);
    const id = crypto.randomUUID();

    const r1 = await repo.put(
      "journal_entry",
      journalEntrySchema,
      makeEntry({
        id,
        title: "Mi día",
        content: { doc: { type: "doc", html: "<p>Hola</p>" }, plainText: "Hola" },
        updatedAt: "2026-12-23T10:00:00.000Z",
      }),
      { skipOutbox: true },
    );
    const r2 = await repo.put(
      "journal_entry",
      journalEntrySchema,
      makeEntry({
        id,
        title: "Mi día",
        content: { doc: { type: "doc", html: "<p>Hola mundo</p>" }, plainText: "Hola mundo" },
        updatedAt: "2026-12-23T10:00:05.000Z",
      }),
      { skipOutbox: true },
    );

    // Same deviceId -> zero conflict copies.
    const sameDevice = await mergeChanges(key, [
      { record: r1, ancestors: ["root"], deviceId: "device-a" },
      { record: r2, ancestors: ["root"], deviceId: "device-a" },
    ]);
    assert.equal(sameDevice.length, 1);
    assert.equal(sameDevice[0]?.record.envelope.iv, r2.envelope.iv);

    // Different devices with identical normalized content -> zero conflict copies.
    const rSame = await repo.put(
      "journal_entry",
      journalEntrySchema,
      makeEntry({
        id,
        title: "Mi día",
        content: { doc: { type: "doc", html: "<p>Hola   mundo</p>" }, plainText: "Hola   mundo" },
        updatedAt: "2026-12-23T10:00:06.000Z",
      }),
      { skipOutbox: true },
    );
    const identical = await mergeChanges(key, [
      { record: r2, ancestors: ["root"], deviceId: "device-a" },
      { record: rSame, ancestors: ["root"], deviceId: "device-b" },
    ]);
    assert.equal(identical.length, 1);

    // Different devices with divergent content -> creates exactly 1 conflict copy.
    const divergent = await mergeChanges(key, [
      { record: r1, ancestors: ["root"], deviceId: "device-a" },
      { record: r2, ancestors: ["root"], deviceId: "device-b" },
    ]);
    assert.equal(divergent.length, 2);
    assert.ok(divergent.some((c) => c.record.id.startsWith("conflict-")));
  } finally {
    await storage.clearAll();
    await storage.close();
  }
});

test("request detects Dropbox 429 Retry-After and too_many_write_operations", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        error_summary: "too_many_write_operations/...",
        error: { reason: { ".tag": "too_many_write_operations" } },
      }),
      {
        status: 429,
        headers: { "Content-Type": "application/json", "Retry-After": "12" },
      },
    );
  try {
    await assert.rejects(
      () => request("https://content.dropboxapi.com/2/files/upload", "token"),
      (err: unknown) => {
        assert.ok(err instanceof CloudRateLimitError);
        assert.equal(err.status, 429);
        assert.equal(err.retryAfterSeconds, 12);
        assert.equal(err.tag, "too_many_write_operations");
        assert.equal(computeRateLimitBackoffMs(0, err.retryAfterSeconds), 12_000);
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("detectDuplicateJournalGroups flags prefix fragments and ignores distinct entries", () => {
  const groups = detectDuplicateJournalGroups([
    makeEntry({
      id: "e1",
      title: "Hoy",
      createdAt: "2026-12-23T10:00:00.000Z",
      content: { doc: {}, plainText: "Hoy me sentí" },
    }),
    makeEntry({
      id: "e2",
      title: "Hoy",
      createdAt: "2026-12-23T10:00:10.000Z",
      content: { doc: {}, plainText: "Hoy me sentí mucho más tranquilo después de caminar" },
    }),
    makeEntry({
      id: "e3",
      title: "Tarde",
      createdAt: "2026-12-23T10:01:00.000Z",
      content: { doc: {}, plainText: "Cené sopa con pan caliente y escuché música" },
    }),
  ]);

  assert.equal(groups.length, 1);
  assert.equal(groups[0]?.keeper.id, "e2");
  assert.deepEqual(
    groups[0]?.duplicates.map((d) => d.id),
    ["e1"],
  );
  assert.equal(groups[0]?.reason, "prefix");
});
