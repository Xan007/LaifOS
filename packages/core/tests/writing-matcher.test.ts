import { expect, test } from "vitest";
import {
  thoughtSchema,
  inferEmotionsFromText,
  inferRecentEmotionalContext,
  matchWritingsForMoment,
  buildThoughtCandidatesContext,
  formatThoughtCandidatesPreview,
  vaultBackupPayloadSchema,
  type Thought,
} from "../src/index.ts";

const nowIso = "2026-12-22T20:00:00.000Z";

function makeThought(overrides: Partial<Thought> & { id: string }): Thought {
  return {
    title: "Escrito",
    body: "Texto libre",
    topics: [],
    pinned: false,
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    deletedAt: null,
    ...overrides,
  };
}

test("thoughtSchema stays backwards compatible with legacy records", () => {
  const legacy = {
    id: "legacy-1",
    title: "Viejo pensamiento",
    body: "Guardado antes de la evolución",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  const parsed = thoughtSchema.parse(legacy);
  expect(parsed.id).toBe("legacy-1");
  expect(parsed.topics).toEqual([]);
  expect(parsed.pinned).toBe(false);
  expect(parsed.deletedAt).toBeNull();
  expect(parsed.readWhen).toBeUndefined();
  expect(parsed.postscripts).toBeUndefined();
});

test("matchWritingsForMoment strips HTML tags when matching Tiptap bodies", () => {
  const writings: Thought[] = [
    makeThought({
      id: "t-html",
      title: "Nota",
      body: "<p>Cuando siento <strong>bloqueo</strong> respiro hondo.</p>",
    }),
  ];
  const results = matchWritingsForMoment({ queryText: "bloqueo", now: new Date(nowIso) }, writings);
  expect(results[0]?.thought.id).toBe("t-html");
});

test("inferRecentEmotionalContext prioritizes today over recent days and ignores old entries", () => {
  const now = new Date("2026-12-23T12:00:00.000Z");
  const todayCtx = inferRecentEmotionalContext(
    [
      {
        createdAt: "2026-12-23T09:00:00.000Z",
        emotionCheckIns: [{ emotion: "Ansiedad", triggerTags: ["insomnio"] }],
      },
      {
        createdAt: "2026-12-21T09:00:00.000Z",
        emotionCheckIns: [{ emotion: "Cansancio", triggerTags: ["baja energía"] }],
      },
    ],
    now,
  );
  expect(todayCtx.source).toBe("today");
  expect(todayCtx.label).toBe("Por cómo te sentiste hoy");
  expect(todayCtx.emotions[0]).toBe("Ansiedad");

  const recentCtx = inferRecentEmotionalContext(
    [
      {
        createdAt: "2026-12-21T09:00:00.000Z",
        emotionCheckIns: [{ emotion: "Agobio", triggerTags: ["baja energía"] }],
      },
    ],
    now,
  );
  expect(recentCtx.source).toBe("recent_days");
  expect(recentCtx.label).toBe("Por cómo han ido estos últimos días");
  expect(recentCtx.emotions[0]).toBe("Agobio");

  const emptyCtx = inferRecentEmotionalContext(
    [{ createdAt: "2026-12-01T09:00:00.000Z", emotionCheckIns: [{ emotion: "Calma" }] }],
    now,
  );
  expect(emptyCtx.source).toBe("none");
  expect(emptyCtx.emotions).toEqual([]);
});

test("matchWritingsForMoment supports 2D coords proximity and excludeIds rotation", () => {
  const writings: Thought[] = [
    makeThought({
      id: "t-low-unpleasant",
      title: "Energía al mínimo",
      linkedEmotions: ["Cansancio"],
    }),
    makeThought({
      id: "t-calm",
      title: "Paz",
      linkedEmotions: ["Calma"],
    }),
  ];

  const byCoords = matchWritingsForMoment(
    { coords: { valence: -0.7, energy: -0.6 }, now: new Date(nowIso) },
    writings,
  );
  expect(byCoords[0]?.thought.id).toBe("t-low-unpleasant");

  const rotated = matchWritingsForMoment(
    { excludeIds: ["t-low-unpleasant"], now: new Date(nowIso) },
    writings,
  );
  expect(rotated.every((m) => m.thought.id !== "t-low-unpleasant")).toBe(true);
});

test("inferEmotionsFromText detects multiple everyday emotions from short text", () => {
  expect(inferEmotionsFromText("")).toEqual([]);
  const detected = inferEmotionsFromText("Estoy agotado y con la cabeza a mil sin poder dormir");
  const labels = detected.map((item) => item.label);
  expect(labels.length).toBeGreaterThanOrEqual(2);
  expect(labels.some((label) => /cansancio|agotamiento/i.test(label))).toBe(true);
  expect(labels.some((label) => /ansiedad|inquietud/i.test(label))).toBe(true);
});

test("matchWritingsForMoment ranks exact emotions, triggers and lowEnergy", () => {
  const writings: Thought[] = [
    makeThought({
      id: "t-emotion",
      title: "Calma",
      readWhen: "Cuando siento ansiedad",
      linkedEmotions: ["Ansiedad"],
      helpfulCount: 1,
    }),
    makeThought({
      id: "t-energy",
      title: "Batería baja",
      readWhen: "Cuando quiero rendirme por cansancio",
      linkedTriggers: ["baja energía", "bajonazo"],
      helpfulCount: 4,
    }),
    makeThought({
      id: "t-deleted",
      title: "Borrado",
      linkedEmotions: ["Ansiedad"],
      deletedAt: nowIso,
    }),
  ];

  const byEmotion = matchWritingsForMoment({ emotions: ["ansiedad"], now: new Date(nowIso) }, writings);
  expect(byEmotion[0]?.thought.id).toBe("t-emotion");
  expect(byEmotion.every((m) => m.thought.id !== "t-deleted")).toBe(true);

  const byLowEnergy = matchWritingsForMoment({ lowEnergy: true, now: new Date(nowIso) }, writings);
  expect(byLowEnergy[0]?.thought.id).toBe("t-energy");
});

test("matchWritingsForMoment applies cooldown when lastHelpfulAt is recent", () => {
  const recent = "2026-12-22T19:50:00.000Z";
  const writings: Thought[] = [
    makeThought({
      id: "t-recent",
      title: "Reciente",
      linkedEmotions: ["Frustración"],
      lastHelpfulAt: recent,
    }),
    makeThought({
      id: "t-fresh",
      title: "Fresco",
      linkedEmotions: ["Frustración"],
    }),
  ];

  const results = matchWritingsForMoment(
    { emotions: ["Frustración"], now: new Date(nowIso) },
    writings,
  );
  expect(results[0]?.thought.id).toBe("t-fresh");
});

test("buildThoughtCandidatesContext exposes only safe metadata", () => {
  const writings: Thought[] = [
    makeThought({
      id: "t-1",
      title: "Respirar",
      readWhen: "Cuando me comparo",
      body: "DETALLE PRIVADO QUE NO DEBE SALIR",
      linkedEmotions: ["Tristeza"],
    }),
  ];
  const candidates = buildThoughtCandidatesContext(writings, { queryText: "comparo" });
  expect(candidates.length).toBe(1);
  expect("body" in candidates[0]!).toBe(false);
  const preview = formatThoughtCandidatesPreview(candidates);
  expect(preview).toContain("Respirar");
  expect(preview).toContain("Cuando me comparo");
  expect(preview).not.toContain("DETALLE PRIVADO");
});

test("vaultBackupPayloadSchema accepts backups with and without thoughts", () => {
  const basePayload = {
    v: 1 as const,
    vaultId: "vault-1",
    exportedAt: nowIso,
    secrets: {
      id: "secrets" as const,
      sealedBoxPrivateKey: { kty: "RSA" },
      totpEnabled: false,
      updatedAt: nowIso,
    },
    collections: {
      journalEntries: [],
      journalTemplates: [],
      emotions: [],
      habits: [],
      habitLogs: [],
      plans: [],
      todos: [],
      phrases: [],
      boundaries: [],
      settings: null,
      chatThreads: [],
      chatMessages: [],
      entities: [],
      blobs: [],
    },
  };

  expect(() => vaultBackupPayloadSchema.parse(basePayload)).not.toThrow();
  expect(() =>
    vaultBackupPayloadSchema.parse({
      ...basePayload,
      collections: {
        ...basePayload.collections,
        thoughts: [makeThought({ id: "t-backup", readWhen: "Cuando duda", rereadMode: "untilReady" })],
      },
    }),
  ).not.toThrow();
});

test("matchWritingsForMoment matches Spanish inflections and stems naturally", () => {
  const writings: Thought[] = [
    makeThought({
      id: "t-procrastination",
      title: "Primer paso sin perfección",
      readWhen: "Cuando caigo en procrastinación",
      linkedTriggers: ["comparación", "discusión con pareja"],
      topics: ["exámenes"],
    }),
  ];

  expect(
    matchWritingsForMoment({ queryText: "estoy procrastinando demasiado", now: new Date(nowIso) }, writings)[0]?.thought.id,
  ).toBe("t-procrastination");
  expect(
    matchWritingsForMoment({ queryText: "me comparo todo el tiempo", now: new Date(nowIso) }, writings)[0]?.thought.id,
  ).toBe("t-procrastination");
  expect(
    matchWritingsForMoment({ queryText: "discutí fuerte ayer", now: new Date(nowIso) }, writings)[0]?.thought.id,
  ).toBe("t-procrastination");
  expect(
    matchWritingsForMoment({ queryText: "tengo un examen difícil", now: new Date(nowIso) }, writings)[0]?.thought.id,
  ).toBe("t-procrastination");
});

test("matchWritingsForMoment prioritizes concrete situation over generic emotion and excludes manual mode", () => {
  const writings: Thought[] = [
    makeThought({
      id: "t-generic-emotion",
      title: "Respirar",
      linkedEmotions: ["Ansiedad"],
      readWhen: "Cuando sobrepienso de noche",
      linkedTriggers: ["insomnio"],
    }),
    makeThought({
      id: "t-specific-situation",
      title: "Poner límites en el trabajo",
      readWhen: "Cuando mi jefe pide algo fuera de horario",
      linkedTriggers: ["límites en el trabajo"],
      topics: ["trabajo"],
    }),
    makeThought({
      id: "t-manual",
      title: "Solo archivo personal",
      rereadMode: "manual",
      readWhen: "Cuando mi jefe pide algo fuera de horario",
      linkedEmotions: ["Ansiedad"],
    }),
  ];

  const results = matchWritingsForMoment(
    {
      emotions: ["Ansiedad"],
      queryText: "mi jefe volvió a escribir fuera de horario",
      now: new Date(nowIso),
    },
    writings,
  );
  expect(results[0]?.thought.id).toBe("t-specific-situation");
  expect(results.every((item) => item.thought.id !== "t-manual")).toBe(true);
});

test("matchWritingsForMoment finds neighboring emotions and postscript learnings without false positives", () => {
  const writings: Thought[] = [
    makeThought({
      id: "t-anxiety",
      title: "Bajar revoluciones",
      linkedEmotions: ["Ansiedad"],
      postscripts: [
        {
          id: "ps-1",
          text: "Me sirvió muchísimo después de hablar con mi hermano sobre dinero.",
          createdAt: "2026-12-10T10:00:00.000Z",
        },
      ],
    }),
  ];

  const neighbor = matchWritingsForMoment({ emotions: ["Inquietud"], now: new Date(nowIso) }, writings);
  expect(neighbor[0]?.thought.id).toBe("t-anxiety");
  expect(neighbor[0]?.reason.toLowerCase()).toContain("ansiedad");

  const fromPostscript = matchWritingsForMoment({ queryText: "hablé con mi hermano del dinero", now: new Date(nowIso) }, writings);
  expect(fromPostscript[0]?.thought.id).toBe("t-anxiety");

  const unrelated = matchWritingsForMoment({ queryText: "receta de pasta con tomate", now: new Date(nowIso) }, writings);
  expect(unrelated).toEqual([]);
});

test("matchWritingsForMoment softens cooldown without dropping the sole valid match", () => {
  const recent = "2026-12-22T19:55:00.000Z";
  const writings: Thought[] = [
    makeThought({
      id: "t-sole",
      title: "Calma",
      linkedEmotions: ["Ansiedad"],
      lastHelpfulAt: recent,
    }),
  ];
  const results = matchWritingsForMoment({ emotions: ["Inquietud"], now: new Date(nowIso) }, writings);
  expect(results[0]?.thought.id).toBe("t-sole");
});

test("inferRecentEmotionalContext extracts today's text without private blocks and backfills semantic AI candidates", () => {
  const now = new Date("2026-12-23T12:00:00.000Z");
  const ctx = inferRecentEmotionalContext(
    [
      {
        date: "2026-12-23",
        title: "Discusión sobre límites",
        contentHtml: '<p>Me cuesta decir que no.</p><div data-private-block="true">SECRETO PRIVADO</div>',
      },
      {
        date: "2026-12-21",
        emotions: ["Tristeza"],
      },
    ],
    now,
  );
  expect(ctx.source).toBe("today");
  expect(ctx.queryText).toContain("Discusión sobre límites");
  expect(ctx.queryText).not.toContain("SECRETO PRIVADO");

  const library = Array.from({ length: 8 }, (_, idx) =>
    makeThought({
      id: `t-${idx}`,
      title: idx === 7 ? "Síndrome del impostor" : `Nota ${idx}`,
      readWhen: idx === 0 ? "Cuando hace frío" : undefined,
      rereadMode: idx === 6 ? "manual" : idx === 7 ? "untilReady" : "context",
      updatedAt: `2026-12-0${idx + 1}T10:00:00.000Z`,
    }),
  );
  const candidates = buildThoughtCandidatesContext(library, { queryText: "fraude" }, 8, { backfillForSemanticAi: true });
  expect(candidates.some((c) => c.id === "t-7")).toBe(true);
  expect(candidates.every((c) => c.id !== "t-6")).toBe(true);
});

test("uses vault content without falling back to private paragraphs or older moods", () => {
  const now = new Date(2026, 11, 23, 15);
  const ctx = inferRecentEmotionalContext([
    { date: "2026-12-22", emotions: ["Ansiedad"] },
    { date: "2026-12-23", content: {
      doc: { html: "<p>Examen de física</p><blockquote><p>Párrafo privado: secreto</p></blockquote>" },
      plainText: "secreto",
    } },
  ], now);
  expect(ctx.queryText).toBe("Examen de física");
  expect(ctx.emotions).not.toContain("Ansiedad");
  expect(inferRecentEmotionalContext([{ date: "2026-12-23", content: {
    doc: { html: "<blockquote>Párrafo privado: secreto</blockquote>" }, plainText: "secreto",
  } }], now).source).toBe("none");
});

test("does not infer sadness from solo or match short words inside unrelated terms", () => {
  expect(inferEmotionsFromText("Solo quiero ir al cine").map(item => item.label)).not.toContain("Tristeza");
  expect(matchWritingsForMoment({ triggers: ["ex"] }, [
    makeThought({ id: "exam", topics: ["examen"] }),
  ])).toEqual([]);
});

test("specific trigger phrases outrank popular single topics, regardless of tag order", () => {
  const general = makeThought({ id: "general", topics: ["límites"], helpfulCount: 15, pinned: true });
  const specific = makeThought({ id: "specific", topics: ["límites"], linkedTriggers: ["poner límites"] });
  const results = matchWritingsForMoment({ queryText: "me cuesta poner limites" }, [general, specific]);
  expect(results[0]?.thought.id).toBe("specific");
  expect(results[0]?.reason).toContain("poner límites");
});
