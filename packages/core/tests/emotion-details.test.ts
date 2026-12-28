import { describe, expect, it, vi } from "vitest";
import {
  buildEmotionAnalytics, emotionCoincidences, emotionContext, serializeEmotionReportForAi,
  suggestEmotionDetails, type AiChatRequest, type AiChatResponse,
} from "../src/index.ts";

function response(content: string): AiChatResponse {
  return { provider: "openai", model: "demo", content, attempts: [], fallbackUsed: false };
}

const doc = {
  html: "<p>Dormí mal. Me ayudó caminar.</p><blockquote><p>Párrafo privado: Pesadez</p></blockquote>",
};
const context = emotionContext("Cansancio", doc);

describe("check-in suggestions", () => {
  it("sends exactly the preview and rejects invented quotes and unknown tags", async () => {
    const result = await suggestEmotionDetails(context, async (request: AiChatRequest) => {
      expect(request.messages).toEqual([{ role: "user", content: context.preview }]);
      expect(context.preview).toBe("Emoción: Cansancio\n\nDormí mal. Me ayudó caminar.");
      return response(JSON.stringify({
        signals: { label: "Pesadez", quote: "Pesadez" },
        triggerTags: { label: "Unrelated", quote: "Dormí mal" },
        helpedBy: { label: "caminar", quote: "Me ayudó caminar" },
      }));
    }, new AbortController().signal);
    expect(result).toEqual({ helpedBy: { label: "Caminar", quote: "Me ayudó caminar" } });
  });

  it("does not send an all-private entry", async () => {
    const privateDoc = { html: "<blockquote>Párrafo privado: oculto</blockquote>" };
    const chat = vi.fn();
    expect(await suggestEmotionDetails(emotionContext("Calma", privateDoc), chat, new AbortController().signal)).toEqual({});
    expect(chat).not.toHaveBeenCalled();
  });

  it("ignores prose and late responses", async () => {
    const controller = new AbortController();
    expect(await suggestEmotionDetails(context, async () => response("No sé"), controller.signal)).toEqual({});
    await expect(suggestEmotionDetails(context, async () => {
      controller.abort();
      return response("{}");
    }, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  });
});

function entry(day: number, id: string, emotion: string, trigger: string, help?: string) {
  const createdAt = new Date(2026, 1, day, 12).toISOString();
  return {
    id, createdAt, title: "Local title", emotions: [emotion],
    emotionCheckIns: [{
      confirmedAt: createdAt, emotion, signals: ["Pesadez"], triggerTags: [trigger],
      helpedBy: help ? [help] : [], helpedNote: "Local note",
    }],
  };
}

describe("recorded coincidences", () => {
  it("compares distinct days and associates help with the exact check-in", () => {
    const a = entry(1, "first", "Cansado", "Dormí mal", "Caminar");
    const b = entry(1, "second", "Cansancio", "Dormí mal", "Caminar");
    const c = entry(2, "third", "Cansancio", "Dormí mal");
    const other = entry(2, "other", "Ansiedad", "Dormí mal", "Caminar");
    c.emotionCheckIns.push(...other.emotionCheckIns);
    const d = entry(3, "fourth", "Cansancio", "Vínculos");
    const report = buildEmotionAnalytics([a, b, c, d], "all");
    expect(report.triggerImpact[0].dayCount).toBe(2);
    const pairs = emotionCoincidences(report.dayTapestry);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({
      emotion: "Agotamiento", trigger: "Dormí mal", days: 2, observedDays: 3,
      signal: { label: "Pesadez", days: 2 }, help: undefined,
    });
    expect(pairs[0].sources).toHaveLength(3);
    const preview = serializeEmotionReportForAi(report, "Todo");
    expect(preview).toContain("coincidieron en 2 días");
    expect(preview).not.toMatch(/Local title|Local note|first|third/);
  });

  it("does not treat missing information or a single day as a pattern", () => {
    const entries = [1, 2].flatMap((day) => [
      entry(day, "u" + day, "Aún no lo sé", "Dormí mal"),
      entry(day, "n" + day, "Tristeza", "Sin motivo claro"),
      entry(day, "o" + day, "Tristeza", "Otros"),
      entry(1, "t" + day, "Tristeza", "Trabajo"),
    ]);
    expect(emotionCoincidences(buildEmotionAnalytics(entries, "all").dayTapestry)).toEqual([]);
  });
});
