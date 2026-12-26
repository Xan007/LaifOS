import { type JournalEntry } from "../src/index.ts";
import "fake-indexeddb/auto";

const NOW = new Date("2026-12-20T22:00:00.000Z");

function makeEntry(overrides: Partial<JournalEntry> & Pick<JournalEntry, "id" | "createdAt">): JournalEntry {
  return {
    title: "Entrada",
    content: { doc: { type: "doc", content: [] }, plainText: "Texto de prueba" },
    emotions: [],
    toReread: false,
    updatedAt: overrides.createdAt,
    ...overrides,
  };
}


export { NOW, makeEntry };
