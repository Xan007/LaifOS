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
        thoughts: [makeThought({ id: "t-backup", readWhen: "Cuando duda" })],
      },
    }),
  ).not.toThrow();
});
