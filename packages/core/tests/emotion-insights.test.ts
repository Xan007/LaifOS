import { describe, expect, it, vi } from "vitest";
import { analyzeEmotionPatternsWithAi, buildEmotionAnalytics, IndexedDbVaultAdapter, journalEntrySchema, LaifOSActionRegistry, VaultManager, type AiFallbackEntry, type AiProviderConfig, type AiProviderId, type LaifosAgentContext } from "../src/index.ts";
import "fake-indexeddb/auto";

import { NOW, makeEntry } from "./emotion-insightsFixtures.ts";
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
