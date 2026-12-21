import { describe, expect, it, vi } from "vitest";
import {
  analyzeEmotionPatternsWithAi,
  buildEmotionAnalytics,
  classifyEmotionValence,
  emotionCheckInSchema,
  formatPeriodSummaryForNotes,
  getHelpedByHistory,
  IndexedDbVaultAdapter,
  journalEntrySchema,
  LaifOSActionRegistry,
  VaultManager,
  type AiFallbackEntry,
  type AiProviderConfig,
  type AiProviderId,
  type JournalEntry,
  type LaifosAgentContext,
} from "../src/index.ts";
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

describe("analyzeEmotionPatternsWithAi", () => {
  const report = buildEmotionAnalytics(
    [
      makeEntry({
        id: "e1",
        title: "Día cansado",
        createdAt: "2026-12-19T20:00:00.000Z",
        emotions: ["Cansancio"],
        emotionCheckIns: [
          {
            emotion: "Cansancio",
            signals: ["Pesadez"],
            triggerTags: ["Dormí mal"],
            helpedBy: ["Descansar"],
            confirmedAt: "2026-12-19T20:05:00.000Z",
          },
        ],
      }),
    ],
    "30d",
    { now: NOW },
  );

  const chain: AiFallbackEntry[] = [
    { id: "m1", provider: "openai", model: "gpt-4o-mini", enabled: true },
  ];
  const providers: Partial<Record<AiProviderId, AiProviderConfig>> = {
    openai: { enabled: true, apiKey: "sk-super-secret-999" },
  };

  it("returns up to 3 observations and 1 experiment without leaking API keys", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  observations: [
                    "Dormir mal suele aparecer junto a pesadez física.",
                    "Descansar sin presión te ayudó a bajar el ritmo.",
                  ],
                  experiment: "Probar dejar pantallas 20 minutos antes de dormir.",
                }),
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const result = await analyzeEmotionPatternsWithAi({
      report,
      rangeLabel: "30 días",
      assistantConfig: { name: "LaifOS", tone: "sereno" },
      chain,
      providers,
      fetchFn: mockFetch,
    });

    expect(result.observations).toHaveLength(2);
    expect(result.experiment).toContain("20 minutos");
    const sent = String(mockFetch.mock.calls[0]?.[1]?.body ?? "");
    expect(sent).not.toContain("sk-super-secret-999");
    expect(sent).not.toContain("Texto de prueba");
  });

  it("respects AbortSignal immediately", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      analyzeEmotionPatternsWithAi({
        report,
        rangeLabel: "30 días",
        chain,
        providers,
        abortSignal: controller.signal,
        fetchFn: vi.fn<typeof fetch>(),
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("get_emotion_patterns tool", () => {
  it("excludes private entries and returns summarized patterns", async () => {
    const tool = LaifOSActionRegistry.find((item) => item.name === "get_emotion_patterns");
    expect(tool).toBeDefined();
    if (!tool) return;

    const storage = new IndexedDbVaultAdapter(crypto.randomUUID());
    const manager = new VaultManager(storage, {
      kdfParams: { v: 1, alg: "argon2id", memorySize: 1024, iterations: 1, parallelism: 1 },
    });
    try {
      await manager.createVault(crypto.randomUUID());
      const repo = manager.getRepo();
      const nowIso = new Date().toISOString();
      await repo.put(
        "journal_entry",
        journalEntrySchema,
        makeEntry({
          id: "pub-1",
          title: "Pública",
          createdAt: nowIso,
          emotions: ["Cansancio"],
          emotionCheckIns: [
            {
              emotion: "Cansancio",
              signals: ["Pesadez"],
              triggerTags: ["Dormí mal"],
              confirmedAt: nowIso,
              note: "private signal context",
              helpedNote: "private helper",
              triggerNote: "private trigger",
            },
          ],
        }),
      );
      await repo.put(
        "journal_entry",
        journalEntrySchema,
        makeEntry({
          id: "priv-1",
          title: "Privada",
          createdAt: nowIso,
          content: {
            doc: { html: "<blockquote><p>Párrafo privado: secreto</p></blockquote>" },
            plainText: "Párrafo privado: secreto",
          },
          emotions: ["Enojo"],
          emotionCheckIns: [
            {
              emotion: "Enojo",
              signals: ["Tensión"],
              triggerTags: ["Secreto"],
              confirmedAt: nowIso,
            },
          ],
        }),
      );

      const context: LaifosAgentContext = {
        repo,
        remember: () => {},
        signal: repo.signal,
        media: new Map(),
        changed: async () => {},
        ui: async () => null,
      };

      const res = await tool.execute({ range: "30d" }, context);
      const output = res.data as { totalCheckIns: number; drainingTriggers: { trigger: string }[] };
      expect(JSON.stringify(output)).not.toMatch(/private|pub-1|Pública/);
      expect(output.totalCheckIns).toBe(1);
      const create = LaifOSActionRegistry.find((item) => item.name === "create_journal_entry");
      const update = LaifOSActionRegistry.find((item) => item.name === "update_journal_entry");
      if (!create || !update) throw Error("Missing journal tools");
      const created = await create.execute({
        title: "Test", content: "Body",
        emotionCheckIns: [{ emotion: "Calma", signals: [], confirmedAt: nowIso }],
        aiReflection: { text: "Test reflection", createdAt: nowIso },
      }, context);
      const { id } = created.data as { id: string };
      expect((await repo.get("journal_entry", journalEntrySchema, id))?.emotions).toEqual(["Calma"]);
      await update.execute({ id, emotions: ["Alegría"] }, context);
      const updated = await repo.get("journal_entry", journalEntrySchema, id);
      expect(updated?.emotionCheckIns).toEqual([]);
      expect(updated?.aiReflection?.text).toBe("Test reflection");
      expect(output.drainingTriggers.map((t) => t.trigger)).toEqual(["Dormí mal"]);
    } finally {
      manager.lockVault();
      await storage.clearAll();
      await storage.close();
    }
  });
});
