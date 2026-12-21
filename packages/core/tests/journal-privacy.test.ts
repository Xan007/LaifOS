import { describe, expect, it } from "vitest";
import {
  analyzeJournalEntry, analyzeEmotionPatternsWithAi, buildEmotionAnalytics,
  serializeEmotionReportForAi, serializeJournalForAi, type AiChatRequest,
} from "../src/index.ts";

const entry = { title: "Prueba", emotions: ["Calma"], createdAt: new Date().toISOString() };
const paragraph = { type: "paragraph", content: [{ type: "text", text: "Párrafo privado: oculto" }] };
const payload = serializeJournalForAi({ ...entry, content: { doc: {}, plainText: "Hola" } });

describe("journal disclosure", () => {
  it("keeps an entirely private document out of the fallback", () => {
    for (const doc of [
      { content: [{ type: "blockquote", content: [paragraph] }] },
      { html: "<blockquote><p>Párrafo privado: oculto</p></blockquote>" },
    ]) {
      expect(serializeJournalForAi({ ...entry, content: { doc, plainText: "oculto" } }).body).toBe("");
    }
  });

  it("keeps consecutive hard breaks", () => {
    const br = { type: "hardBreak" };
    const content = [{ type: "text", text: "a" }, br, br, br, { type: "text", text: "b" }];
    const doc = { content: [{ type: "paragraph", content }] };
    expect(serializeJournalForAi({ ...entry, content: { doc, plainText: "" } }).body).toBe("a\n\n\nb");
  });

  it.each(["14d", "30d", "90d"] as const)("includes the first local day of %s", (range) => {
    const now = new Date(2026, 6, 15, 12);
    const start = new Date(2026, 6, 16 - parseInt(range));
    const records = [0, -1].map((delta) => ({
      ...entry, id: String(delta), createdAt: new Date(start.getTime() + delta).toISOString(),
    }));
    const report = buildEmotionAnalytics(records, range, { now });
    expect(report.totalCheckIns).toBe(1);
    expect(report.dayTapestry[0].date).toBe(start.toLocaleDateString("sv-SE"));
  });

  it.each(["entry", "map"])("ignores late %s responses and sends exactly the preview", async (mode) => {
    const controller = new AbortController();
    const report = buildEmotionAnalytics([{ ...entry, id: "test" }]);
    const expected = mode === "map" ? serializeEmotionReportForAi(report, "Mes") : payload.formattedText;
    const runChat = async (request: AiChatRequest) => {
      expect(request.messages).toEqual([{ role: "user", content: expected }]);
      expect(request.systemPrompt).not.toContain("Unrelated");
      controller.abort();
      return { content: "Late", model: "demo", provider: "openai" as const, attempts: [], fallbackUsed: false };
    };
    const options = { runChat, abortSignal: controller.signal };
    await expect(mode === "map"
      ? analyzeEmotionPatternsWithAi({ ...options, report, rangeLabel: "Mes" })
      : analyzeJournalEntry({ ...options, mode: "both", entryPayload: payload, existingEmotions: ["Unrelated"] })
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});

it("keeps note-only triggers and unsure entries on the same day without sharing private notes", () => {
  const report = buildEmotionAnalytics([
    { ...entry, id: "a", emotions: ["Aún no lo sé"] },
    { ...entry, id: "b", emotionCheckIns: [{
      emotion: "Calma", signals: [], confirmedAt: entry.createdAt, triggerNote: "Local only",
    }] },
  ]);
  expect(report.unsureCount).toBe(1);
  expect(report.dayTapestry).toHaveLength(1);
  expect(report.dayTapestry[0].emotions.map((item) => item.entryId)).toEqual(["a", "b"]);
  expect(report.groundingTriggers[0].trigger).toBe("Otros");
  expect(serializeEmotionReportForAi(report, "Mes")).not.toContain("Local only");
});
