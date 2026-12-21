import { importPrivateKeyJwk, openSealedNote } from "@laifos/crypto";
import {
  journalEntrySchema,
  offlineSealedPayloadSchema,
  todoItemSchema,
  type VaultSecrets,
  type OfflineSealedRecord,
} from "../schemas/index.ts";
import type { VaultStorageAdapter } from "../storage/storage-adapter.ts";
import type { EncryptedRepo } from "../storage/encrypted-repo.ts";
import type { UnlockedOfflineNote } from "./session-types.ts";

export async function importSealed(
  storage: VaultStorageAdapter,
  secrets: VaultSecrets,
  repo: EncryptedRepo,
  item: OfflineSealedRecord,
  remote: boolean,
) {
  const key = await importPrivateKeyJwk(secrets.sealedBoxPrivateKey);
  const raw = await openSealedNote(key, item.sealedBox);
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    input = raw;
  }
  const parsed = offlineSealedPayloadSchema.safeParse(input);
  const data = parsed.success ? parsed.data : null;
  const id = "sealed-" + item.id;
  const common = { id, createdAt: item.createdAt, updatedAt: item.createdAt };
  const text = data?.kind === "quick_habit_note" ? data.note.text : raw;
  if (!(await storage.getRecord(id))) {
    if (data?.kind === "todo_item") {
      await repo.put(
        "todo_item",
        todoItemSchema,
        { ...common, ...data.todo, done: false, completedAt: null },
        common,
      );
    } else {
      const entry =
        data?.kind === "journal_entry"
          ? data.entry
          : {
              title: "Nota sellada",
              emotions: [],
              toReread: false,
              content: {
                doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
                plainText: text,
              },
            };
      await repo.put("journal_entry", journalEntrySchema, { ...common, ...entry }, common);
    }
  }
  if (!remote && (!data || data.kind === "quick_habit_note")) return { kind: "note", text } as const;
  return { kind: data?.kind === "todo_item" ? "todo" : "journal" } as const;
}

export async function drainOfflineQueue(storage: VaultStorageAdapter, secrets: VaultSecrets, repo: EncryptedRepo) {
  const offlineNotes: UnlockedOfflineNote[] = [];
  const sealedSummary = { journalEntries: 0, todos: 0, habitNotes: 0 };
  for (const item of await storage.listOfflineQueue()) {
    const result = await importSealed(storage, secrets, repo, item, false);
    if (result.kind === "note") {
      offlineNotes.push({ id: item.id, createdAt: item.createdAt, text: result.text });
      sealedSummary.habitNotes++;
    } else if (result.kind === "todo") sealedSummary.todos++;
    else sealedSummary.journalEntries++;
    await storage.removeOfflineRecord(item.id);
  }
  return { offlineNotes, sealedSummary };
}
