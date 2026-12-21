import { describe, expect, it } from "vitest";
import {
  EMOTION_GUIDE,
  findClosestEmotionByCoords,
  findEmotionGuide,
  getEmotionMotionProfile,
  getEmotionSignals,
  getEmotionVisualKind,
  getPersonalEmotionHistory,
  isUnsureEmotion,
  journalEntrySchema,
  suggestEmotionsFromSignals,
  UNIVERSAL_EMOTION_SIGNALS,
} from "../src/index.ts";

describe("emotion-guide", () => {
  it("provides short everyday phrases, visual archetypes, and normalized 2D coordinates", () => {
    expect(EMOTION_GUIDE.length).toBeGreaterThanOrEqual(15);
    const validKinds = ["heavy", "tight", "sharp", "distant", "tangled", "open", "steady"];
    for (const entry of EMOTION_GUIDE) {
      const words = entry.description.trim().split(/\s+/).filter(Boolean);
      expect(words.length).toBeGreaterThanOrEqual(3);
      expect(words.length).toBeLessThanOrEqual(7);
      expect(validKinds).toContain(entry.visualKind);
      expect(entry.coords.x).toBeGreaterThanOrEqual(-1);
      expect(entry.coords.x).toBeLessThanOrEqual(1);
      expect(entry.coords.y).toBeGreaterThanOrEqual(-1);
      expect(entry.coords.y).toBeLessThanOrEqual(1);
      expect(entry.bodySignals.length).toBeGreaterThanOrEqual(2);
      expect(entry.bodySignals.length).toBeLessThanOrEqual(4);
      expect(entry.similarTo.emotion.trim().length).toBeGreaterThan(0);
      expect(["slow", "steady", "tight", "open"]).toContain(entry.motionProfile.cadence);
    }
    expect(getEmotionVisualKind("Cansado")).toBe("heavy");
    expect(getEmotionVisualKind("Ansioso")).toBe("tight");
    expect(getEmotionVisualKind("Desconexión")).toBe("distant");
    expect(getEmotionVisualKind("Enojo")).toBe("sharp");
    expect(getEmotionVisualKind("Calma")).toBe("open");
    expect(getEmotionVisualKind("Confusión")).toBe("tangled");
    expect(getEmotionVisualKind("custom")).toBe("steady");
  });

  it("maps 2D sensory field coordinates deterministically to the closest emotion", () => {
    expect(findClosestEmotionByCoords(-0.85, 0.85).id).toBe("enojo");
    expect(findClosestEmotionByCoords(0.85, -0.35).id).toBe("calma");
    expect(findClosestEmotionByCoords(-0.6, -0.85).id).toBe("agotamiento");
    expect(findClosestEmotionByCoords(-0.5, 0.72).id).toBe("ansiedad");
    expect(findClosestEmotionByCoords(9, -9).id).toBe("calma");
  });

  it("matches aliases and accents cleanly", () => {
    expect(findEmotionGuide("Cansado")?.id).toBe("cansancio");
    expect(findEmotionGuide("Tranquilo")?.id).toBe("calma");
    expect(findEmotionGuide("saturación")?.id).toBe("saturacion");
    expect(findEmotionGuide("Saturado")?.id).toBe("saturacion");
    expect(findEmotionGuide("Feliz")?.id).toBe("alegria");
    expect(isUnsureEmotion("unsure")).toBe(true);
    expect(isUnsureEmotion("Aún no lo sé")).toBe(true);
    expect(isUnsureEmotion("Calma")).toBe(false);
  });

  it("falls back to universal signals and steady profile for custom emotions", () => {
    expect(findEmotionGuide("Melancolía de domingo")).toBeUndefined();
    expect(getEmotionSignals("Melancolía de domingo")).toEqual(UNIVERSAL_EMOTION_SIGNALS);
    expect(getEmotionMotionProfile("Melancolía de domingo")).toEqual({
      hue: 255,
      cadence: "steady",
    });
  });

  it("ranks emotions deterministically from selected physical signals", () => {
    const first = suggestEmotionsFromSignals(["Pecho tenso", "Mente rápida"]);
    const second = suggestEmotionsFromSignals(["Pecho tenso", "Mente rápida"]);

    expect(first.map((item) => item.id)).toEqual(second.map((item) => item.id));
    expect(first.length).toBeGreaterThanOrEqual(3);
    expect(first.length).toBeLessThanOrEqual(4);
    expect(first[0]?.id).toBe("ansiedad");

    const calm = suggestEmotionsFromSignals(["Liviano"]);
    expect(calm.map((item) => item.id)).toContain("calma");

    const heavy = suggestEmotionsFromSignals(["Pesadez", "Vacío"]);
    expect(heavy.slice(0, 2).map((item) => item.id)).toContain("agotamiento");
    expect(suggestEmotionsFromSignals([])).toEqual([]);
  });

  it("returns up to 2 unique prior user memories for the same emotion", () => {
    const entries = [
      {
        id: "e1",
        createdAt: "2026-12-10T10:00:00.000Z",
        emotionCheckIns: [
          {
            emotion: "Cansado",
            signals: ["Cuerpo pesado"],
            note: "Me costó levantarme tras dormir poco",
            confirmedAt: "2026-12-10T10:05:00.000Z",
          },
        ],
      },
      {
        id: "e2",
        createdAt: "2026-12-15T10:00:00.000Z",
        emotionCheckIns: [
          {
            emotion: "Cansancio",
            signals: ["Ganas de pausa"],
            note: "me costó levantarme tras dormir poco",
            confirmedAt: "2026-12-15T10:05:00.000Z",
          },
          {
            emotion: "Cansancio",
            signals: ["Bostezos o sueño", "Cuerpo pesado"],
            confirmedAt: "2026-12-15T10:06:00.000Z",
          },
        ],
      },
      {
        id: "e3",
        createdAt: "2026-12-20T10:00:00.000Z",
        emotionCheckIns: [
          {
            emotion: "Cansancio",
            signals: ["Cuerpo pesado"],
            note: "Esta es la entrada actual",
            confirmedAt: "2026-12-20T10:05:00.000Z",
          },
        ],
      },
    ];

    const history = getPersonalEmotionHistory(entries, "cansancio", { excludeEntryId: "e3" });
    expect(history).toHaveLength(2);
    expect(history[0]?.text).toBe("me costó levantarme tras dormir poco");
    expect(history[1]?.text).toBe("Bostezos o sueño, Cuerpo pesado");
  });
});

describe("journalEntrySchema emotionCheckIns compatibility", () => {
  const base = {
    id: "entry-check-1",
    title: "Tarde lenta",
    content: { doc: { type: "doc", content: [] }, plainText: "Todo tranquilo." },
    emotions: ["Calma"],
    toReread: false,
    createdAt: "2026-12-20T12:00:00.000Z",
    updatedAt: "2026-12-20T12:00:00.000Z",
  };

  it("keeps entries without emotionCheckIns valid", () => {
    const parsed = journalEntrySchema.parse(base);
    expect(parsed.emotionCheckIns).toBeUndefined();
  });

  it("persists emotionCheckIns with signals, optional note, and timestamp", () => {
    const parsed = journalEntrySchema.parse({
      ...base,
      emotionCheckIns: [
        {
          emotion: "Calma",
          signals: ["Hombros sueltos"],
          note: "Después de caminar un rato sin prisa",
          confirmedAt: "2026-12-20T12:02:00.000Z",
        },
      ],
    });
    expect(parsed.emotionCheckIns?.[0]?.emotion).toBe("Calma");
    expect(parsed.emotionCheckIns?.[0]?.signals).toEqual(["Hombros sueltos"]);
    expect(parsed.emotionCheckIns?.[0]?.note).toBe("Después de caminar un rato sin prisa");
  });
});
