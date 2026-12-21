import { describe, expect, it } from "vitest";
import { searchJournalEntries, type JournalEntry } from "../src/index.ts";

const BASE_TIME = "2026-12-20T06:00:00.000Z";

const entries: JournalEntry[] = [
  {
    id: "1",
    title: "Respiración y café",
    content: { doc: {}, plainText: "Me sentí con menos presión en el pecho." },
    emotions: ["Alivio", "Calma"],
    templateId: "tpl-free",
    toReread: true,
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
  },
  {
    id: "2",
    title: "Noche de ansiedad",
    content: { doc: {}, plainText: "La cabeza no paraba de dar vueltas." },
    emotions: ["Ansiedad"],
    templateId: "tpl-anxiety",
    toReread: false,
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
  },
  {
    id: "3",
    title: "Caminata larga",
    content: { doc: {}, plainText: "Caminar sin teléfono ayudó bastante." },
    emotions: ["Calma"],
    templateId: "tpl-daily",
    toReread: true,
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
  },
];

describe("searchJournalEntries", () => {
  it("matches case- and accent-insensitively across title, plainText, and emotions", () => {
    expect(searchJournalEntries(entries, "respiracion cafe").map((e) => e.id)).toEqual(["1"]);
    expect(searchJournalEntries(entries, "TELEFONO").map((e) => e.id)).toEqual(["3"]);
    expect(searchJournalEntries(entries, "alivio").map((e) => e.id)).toEqual(["1"]);
  });

  it("filters by emotion, templateId, toReread, and supports deterministic random pick", () => {
    expect(searchJournalEntries(entries, "", { emotion: "calma" }).map((e) => e.id)).toEqual([
      "1",
      "3",
    ]);
    expect(
      searchJournalEntries(entries, "", { templateId: "tpl-anxiety" }).map((e) => e.id),
    ).toEqual(["2"]);
    expect(searchJournalEntries(entries, "", { toReread: true }).map((e) => e.id)).toEqual([
      "1",
      "3",
    ]);
    expect(
      searchJournalEntries(entries, "", { toReread: true, random: true, rng: () => 0.9 }).map(
        (e) => e.id,
      ),
    ).toEqual(["3"]);
  });
});
