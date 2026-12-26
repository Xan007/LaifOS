import { describe, expect, it } from "vitest";
import { buildEmotionAnalytics, classifyEmotionValence, emotionCheckInSchema, formatPeriodSummaryForNotes, getHelpedByHistory, type JournalEntry } from "../src/index.ts";
import "fake-indexeddb/auto";

import { NOW, makeEntry } from "./emotion-insightsFixtures.ts";
describe("emotionCheckInSchema backward compatibility", () => {
  it("accepts legacy check-ins without triggers or helpedBy fields", () => {
    const parsed = emotionCheckInSchema.parse({
      emotion: "Cansancio",
      signals: ["Pesadez"],
      note: "Día largo",
      confirmedAt: "2026-12-18T10:00:00.000Z",
    });
    expect(parsed.triggerTags).toBeUndefined();
    expect(parsed.helpedBy).toBeUndefined();
  });

  it("accepts extended check-ins with triggerTags, triggerNote, helpedBy, and helpedNote", () => {
    const parsed = emotionCheckInSchema.parse({
      emotion: "Ansiedad",
      signals: ["Pecho tenso", "Mente rápida"],
      triggerTags: ["Dormí mal", "Redes / cel"],
      triggerNote: "Scrolleando hasta las 2 AM",
      helpedBy: ["Descansar", "Caminar"],
      helpedNote: "Dejar el móvil fuera del cuarto",
      confirmedAt: "2026-12-19T08:00:00.000Z",
    });
    expect(parsed.triggerTags).toEqual(["Dormí mal", "Redes / cel"]);
    expect(parsed.helpedBy).toEqual(["Descansar", "Caminar"]);
  });
});

describe("buildEmotionAnalytics", () => {
  const entries: JournalEntry[] = [
    makeEntry({
      id: "e1",
      title: "Noche pesada",
      createdAt: "2026-12-18T21:00:00.000Z",
      emotions: ["Cansancio", "Ansiedad"],
      emotionCheckIns: [
        {
          emotion: "Cansancio",
          signals: ["Pesadez"],
          triggerTags: ["Dormí mal"],
          helpedBy: ["Descansar"],
          helpedNote: "Siesta corta sin alarmas",
          confirmedAt: "2026-12-18T21:05:00.000Z",
        },
        {
          emotion: "Ansiedad",
          signals: ["Pecho tenso", "Mente rápida"],
          triggerTags: ["Dormí mal", "Exigirme de más"],
          helpedBy: ["Caminar"],
          confirmedAt: "2026-12-18T21:06:00.000Z",
        },
      ],
    }),
    makeEntry({
      id: "e2",
      title: "Mañana tranquila",
      createdAt: "2026-12-15T09:00:00.000Z",
      emotions: ["Calma"],
      emotionCheckIns: [
        {
          emotion: "Calma",
          signals: ["Hombros sueltos"],
          triggerTags: ["Sin ruido"],
          helpedBy: ["Música"],
          confirmedAt: "2026-12-15T09:10:00.000Z",
        },
      ],
    }),
    makeEntry({
      id: "e3",
      title: "Día hace un mes",
      createdAt: "2026-11-25T15:00:00.000Z",
      emotions: ["Tristeza"],
      emotionCheckIns: [
        {
          emotion: "Tristeza",
          signals: ["Pesadez"],
          triggerTags: ["Vínculos"],
          triggerNote: "Conversación pendiente",
          confirmedAt: "2026-11-25T15:05:00.000Z",
        },
      ],
    }),
    makeEntry({
      id: "e4",
      title: "Entrada vieja",
      createdAt: "2026-08-01T12:00:00.000Z",
      emotions: ["Enojo"],
    }),
  ];

  it("classifies valence gently without clinical labels", () => {
    expect(classifyEmotionValence("Calma")).toBe("grounding");
    expect(classifyEmotionValence("Alivio")).toBe("grounding");
    expect(classifyEmotionValence("Neutral")).toBe("neutral");
    expect(classifyEmotionValence("Aún no lo sé")).toBe("neutral");
    expect(classifyEmotionValence("Cansancio")).toBe("draining");
    expect(classifyEmotionValence("Ansiedad")).toBe("draining");
  });

  it("handles empty and single-entry lists cleanly", () => {
    const empty = buildEmotionAnalytics([], "30d", { now: NOW });
    expect(empty.totalCheckIns).toBe(0);
    expect(empty.daysWithCheckIns).toBe(0);
    expect(empty.dayTapestry).toEqual([]);

    const single = buildEmotionAnalytics([entries[1]], "14d", { now: NOW });
    expect(single.totalCheckIns).toBe(1);
    expect(single.groundingTriggers[0]?.trigger).toBe("Sin ruido");
  });

  it("filters accurately by 14d, 30d, 90d, and all", () => {
    expect(buildEmotionAnalytics(entries, "14d", { now: NOW }).daysWithCheckIns).toBe(2);
    expect(buildEmotionAnalytics(entries, "30d", { now: NOW }).daysWithCheckIns).toBe(3);
    expect(buildEmotionAnalytics(entries, "90d", { now: NOW }).daysWithCheckIns).toBe(3);
    expect(buildEmotionAnalytics(entries, "all", { now: NOW }).daysWithCheckIns).toBe(4);
  });

  it("groups draining vs grounding triggers, signals, and helpedBy cleanly", () => {
    const report = buildEmotionAnalytics(entries, "30d", { now: NOW });
    expect(report.drainingTriggers[0]?.trigger).toBe("Dormí mal");
    expect(report.drainingTriggers[0]?.count).toBe(2);
    expect(report.drainingTriggers[0]?.helpedBy.map((h) => h.label)).toEqual([
      "Caminar",
      "Descansar",
    ]);
    expect(report.groundingTriggers[0]?.trigger).toBe("Sin ruido");
    expect(report.frequentSignals[0]?.signal).toBe("Pesadez");
    expect(report.emotionProfiles.find((e) => e.id === "ansiedad")?.topTriggers[0]?.label).toBe(
      "Dormí mal",
    );
  });

  it("extracts prior helpedBy items for the same emotion", () => {
    const helped = getHelpedByHistory(entries, "Cansado", { excludeEntryId: "e2" });
    expect(helped).toEqual(["Descansar", "Siesta corta sin alarmas"]);
  });

  it("formats a sober plain-text summary without percentages", () => {
    const report = buildEmotionAnalytics(entries, "30d", { now: NOW });
    const summary = formatPeriodSummaryForNotes(report, "30 días");
    expect(summary).toContain("Resumen emocional (30 días)");
    expect(summary).toContain("Dormí mal");
    expect(summary).not.toContain("%");
  });
});
