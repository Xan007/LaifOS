import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import type { Argon2idParams } from "@laifos/crypto";
import {
  IndexedDbVaultAdapter,
  journalEntrySchema,
  todoItemSchema,
  VaultManager,
} from "../src/index.ts";

const FAST_KDF: Argon2idParams = {
  v: 1,
  alg: "argon2id",
  memorySize: 1024,
  iterations: 1,
  parallelism: 1,
};

const adapters: IndexedDbVaultAdapter[] = [];

function createAdapter(suffix: string): IndexedDbVaultAdapter {
  const adapter = new IndexedDbVaultAdapter(`laifos-sealed-${suffix}-${crypto.randomUUID()}`);
  adapters.push(adapter);
  return adapter;
}

afterEach(async () => {
  for (const adapter of adapters.splice(0)) {
    await adapter.clearAll();
    await adapter.close();
  }
});

describe("sealed mode offline queue", () => {
  it("seals full journal entry and todo without plaintext and merges on unlock", async () => {
    const storage = createAdapter("merge");
    const manager = new VaultManager(storage, { kdfParams: FAST_KDF });
    await manager.createVault("sealed-mode-pw");
    manager.lockVault();

    await manager.sealOfflineItem({
      kind: "journal_entry",
      entry: {
        title: "Entrada sellada Tiptap",
        content: {
          doc: {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "SECRETO_TIPTAP_123" }],
              },
            ],
          },
          plainText: "SECRETO_TIPTAP_123",
        },
        emotions: ["Tranquilo"],
        templateId: "tpl-daily",
        toReread: false,
      },
    });

    await manager.sealOfflineItem({
      kind: "todo_item",
      todo: {
        text: "COMPRAR_TE_SELLADO",
        bucket: "today",
      },
    });

    const rawQueue = JSON.stringify(await storage.listOfflineQueue());
    expect(rawQueue).not.toContain("Entrada sellada Tiptap");
    expect(rawQueue).not.toContain("SECRETO_TIPTAP_123");
    expect(rawQueue).not.toContain("COMPRAR_TE_SELLADO");

    const unlocked = await manager.unlockVault("sealed-mode-pw");
    expect(unlocked.sealedSummary).toEqual({
      journalEntries: 1,
      todos: 1,
      habitNotes: 0,
    });
    expect(await storage.listOfflineQueue()).toHaveLength(0);

    const repo = manager.getRepo();
    const entries = await repo.list("journal_entry", journalEntrySchema);
    const todos = await repo.list("todo_item", todoItemSchema);

    expect(entries).toHaveLength(1);
    expect(entries[0]?.title).toBe("Entrada sellada Tiptap");
    expect(entries[0]?.content.plainText).toBe("SECRETO_TIPTAP_123");
    expect(entries[0]?.emotions).toEqual(["Tranquilo"]);

    expect(todos).toHaveLength(1);
    expect(todos[0]?.text).toBe("COMPRAR_TE_SELLADO");
    expect(todos[0]?.bucket).toBe("today");
    expect(todos[0]?.note).toBeUndefined();

    const updated = { ...todos[0]!, note: "DETALLE_PRIVADO_123" };
    await repo.put("todo_item", todoItemSchema, updated);
    expect(JSON.stringify(await repo.listRaw("todo_item"))).not.toContain(updated.note);
    const pending = await storage.listSyncOutbox();
    expect(pending).toHaveLength(0);
    expect(JSON.stringify(pending)).not.toContain(updated.note);
    expect(await repo.get("todo_item", todoItemSchema, updated.id)).toMatchObject(updated);
  });
});
