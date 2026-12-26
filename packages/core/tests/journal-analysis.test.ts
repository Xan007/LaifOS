import { describe, expect, it, vi } from "vitest";
import { analyzeJournalEntry, buildJournalAssistantSystemPrompt, journalEntrySchema, parseJournalAnalysisResponse, serializeJournalForAi, type AiFallbackEntry, type AiProviderConfig, type AiProviderId } from "../src/index.ts";

describe("analyzeJournalEntry", () => {
  const payload = serializeJournalForAi({
    title: "Pausa",
    emotions: ["Cansado"],
    createdAt: "2026-12-20T20:00:00.000Z",
    content: {
      plainText: "No sé",
      doc: {
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "¿Cómo estás?" }] },
          { type: "paragraph", content: [{ type: "text", text: "No sé." }] },
        ],
      },
    },
  });

  const chain: AiFallbackEntry[] = [
    { id: "m1", provider: "openai", model: "gpt-4o-mini", enabled: true },
  ];
  const providers: Partial<Record<AiProviderId, AiProviderConfig>> = {
    openai: { enabled: true, apiKey: "sk-secret-test-key-12345" },
  };

  it("validates structured JSON output for opinion, organize, and both modes", async () => {
    const mockFetch = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    reflection: "Está bien no tener palabras hoy.",
                    questions: ["¿Prefieres dejarlo en pausa por hoy?"],
                    memorySummary: "Hoy no encontraste palabras para explicar cómo estabas.",
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    titles: ["1. En pausa por hoy", "Sin palabras todavía", "Silencio"],
                    emotions: ["cansado", "Niebla"],
                    memorySummary: "Día sin muchas palabras, con cansancio.",
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    reflection: "Cuando no sale nada, parar un poco también sirve.",
                    questions: [],
                    titles: ["Sin forcing", "Pausa breve"],
                    emotions: ["Cansado", "Calma"],
                    memorySummary: "Preferiste parar sin forzar una respuesta hoy.",
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        ),
      );

    const opinion = await analyzeJournalEntry({
      entryPayload: payload,
      mode: "opinion",
      assistantConfig: { name: "Bria", tone: "sereno" },
      existingEmotions: ["Cansado", "Calma"],
      chain,
      providers,
      fetchFn: mockFetch,
    });
    expect(opinion.reflection).toBe("Está bien no tener palabras hoy.");
    expect(opinion.questions).toEqual(["¿Prefieres dejarlo en pausa por hoy?"]);
    expect(opinion.titles).toEqual([]);
    expect(opinion.emotions).toEqual([]);
    expect(opinion.degraded).toBe(false);

    const organize = await analyzeJournalEntry({
      entryPayload: payload,
      mode: "organize",
      existingEmotions: ["Cansado", "Calma"],
      chain,
      providers,
      fetchFn: mockFetch,
    });
    expect(organize.reflection).toBe("");
    expect(organize.questions).toEqual([]);
    expect(organize.titles).toEqual(["En pausa por hoy", "Sin palabras todavía", "Silencio"]);
    expect(organize.emotions).toEqual(["Cansado", "Niebla"]);

    const both = await analyzeJournalEntry({
      entryPayload: payload,
      mode: "both",
      existingEmotions: ["Cansado", "Calma"],
      chain,
      providers,
      fetchFn: mockFetch,
    });
    expect(both.reflection).toContain("parar un poco");
    expect(both.titles).toEqual(["Sin forcing", "Pausa breve"]);
    expect(both.emotions).toEqual(["Cansado", "Calma"]);

    // Verify API key never leaked into request body or system prompt.
    for (const call of mockFetch.mock.calls) {
      const sentBody = typeof call[1]?.body === "string" ? call[1].body : "";
      expect(sentBody).not.toContain("sk-secret-test-key-12345");
    }
    expect(JSON.stringify(opinion)).not.toContain("sk-secret-test-key-12345");
  });

  it("aborts immediately when AbortSignal is cancelled", async () => {
    const controller = new AbortController();
    const slowFetch = vi.fn<typeof fetch>((_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("The operation was aborted.", "AbortError"));
        });
      });
    });

    const promise = analyzeJournalEntry({
      entryPayload: payload,
      mode: "opinion",
      chain,
      providers,
      fetchFn: slowFetch,
      abortSignal: controller.signal,
    });
    controller.abort();

    await expect(promise).rejects.toMatchObject({ name: "AbortError" });
  });

  it("degrades gracefully when the model responds with natural prose instead of JSON", () => {
    const parsed = parseJournalAnalysisResponse(
      "Hoy suena a uno de esos días en los que no hace falta explicarlo todo.",
      "opinion",
    );
    expect(parsed.degraded).toBe(true);
    expect(parsed.reflection).toBe(
      "Hoy suena a uno de esos días en los que no hace falta explicarlo todo.",
    );
    expect(parsed.questions).toEqual([]);
  });

  it("recovers partial fields from malformed JSON without leaking syntax", () => {
    const broken = `<think>pensando</think>\n{"reflection": "Hay cansancio acumulado.", "questions": ["¿Qué pide el cuerpo hoy?"], "titles": ["Cansancio"]`;
    const parsed = parseJournalAnalysisResponse(broken, "both");
    expect(parsed.degraded).toBe(true);
    expect(parsed.reflection).toBe("Hay cansancio acumulado.");
    expect(parsed.questions).toEqual(["¿Qué pide el cuerpo hoy?"]);
    expect(parsed.titles).toEqual(["Cansancio"]);
  });

  it("never leaks raw broken JSON when prose recovery fails", () => {
    const parsed = parseJournalAnalysisResponse("{broken json without known fields", "opinion");
    expect(parsed.degraded).toBe(true);
    expect(parsed.reflection).toBe("");
  });

  it("supports structured emotion hypotheses with clue and checkQuestion and degrades for flat strings", () => {
    const structuredRaw = JSON.stringify({
      reflection: "Parece que hoy el cuerpo pidió un respiro.",
      titles: ["Sin prisa hoy"],
      emotions: [
        {
          label: "cansancio",
          clue: "Escribiste que no te quedan palabras ni fuerzas.",
          checkQuestion: "¿Sientes que necesitas descansar o que hoy nada te llama la atención?",
        },
        "Calma",
      ],
      memorySummary: "Hoy notaste falta de energía y preferiste parar.",
    });

    const parsed = parseJournalAnalysisResponse(structuredRaw, "both", ["Cansancio", "Calma"]);
    expect(parsed.degraded).toBe(false);
    expect(parsed.emotions).toEqual(["Cansancio", "Calma"]);
    expect(parsed.emotionSuggestions).toEqual([
      {
        label: "Cansancio",
        clue: "Escribiste que no te quedan palabras ni fuerzas.",
        checkQuestion: "¿Sientes que necesitas descansar o que hoy nada te llama la atención?",
      },
      {
        label: "Calma",
      },
    ]);
  });

  it("calibrates prompt for assistant name, tone, existing emotions, and brief entries", () => {
    const prompt = buildJournalAssistantSystemPrompt({
      mode: "both",
      assistantConfig: { name: "Nora", tone: "cercano y pausado" },
      existingEmotions: ["Cansado", "Alivio"],
      isBrief: true,
    });
    expect(prompt).toContain("Nora");
    expect(prompt).toContain("cercano y pausado");
    expect(prompt).toContain("Cansado, Alivio");
    expect(prompt).toContain("1 a 2 frases muy breves");
    expect(prompt).toContain("tercera persona");
  });
});

describe("journalEntrySchema backward compatibility", () => {
  const baseEntry = {
    id: "entry-1",
    title: "Día tranquilo",
    content: { doc: { type: "doc", content: [] }, plainText: "Todo bien." },
    emotions: ["Calma"],
    toReread: false,
    createdAt: "2026-12-20T10:00:00.000Z",
    updatedAt: "2026-12-20T10:00:00.000Z",
  };

  it("accepts entries without aiSummary or aiReflection", () => {
    const parsed = journalEntrySchema.parse(baseEntry);
    expect(parsed.aiSummary).toBeUndefined();
    expect(parsed.aiReflection).toBeUndefined();
  });

  it("accepts entries with aiSummary and aiReflection", () => {
    const parsed = journalEntrySchema.parse({
      ...baseEntry,
      aiSummary: "Hoy cerraste el día con calma y poco ruido.",
      aiReflection: {
        text: "Suena a un día sereno.",
        questions: ["¿Qué te ayudó a mantener ese ritmo?"],
        createdAt: "2026-12-20T11:00:00.000Z",
      },
    });
    expect(parsed.aiSummary).toBe("Hoy cerraste el día con calma y poco ruido.");
    expect(parsed.aiReflection?.text).toBe("Suena a un día sereno.");
    expect(parsed.aiReflection?.questions).toEqual(["¿Qué te ayudó a mantener ese ritmo?"]);
  });

  it("still accepts legacy entries with daySummary and aiOpinion", () => {
    const parsed = journalEntrySchema.parse({
      ...baseEntry,
      daySummary: "Resumen previo.",
      aiOpinion: {
        summary: "Lectura anterior.",
        questions: ["¿Algo más?"],
        includedLimits: false,
        generatedAt: "2026-12-20T10:30:00.000Z",
      },
    });
    expect(parsed.daySummary).toBe("Resumen previo.");
    expect(parsed.aiOpinion?.summary).toBe("Lectura anterior.");
  });
});
