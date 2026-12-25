import { describe, expect, it } from "vitest";
import { createOptionalStarterLibrary, createStarterWikiNotes, vaultBackupPayloadSchema } from "../src/index.ts";

const NOW = "2026-12-24T20:00:00.000Z";

function basePayload() {
  return {
    v: 1 as const,
    vaultId: "vault-test",
    exportedAt: NOW,
    secrets: {
      id: "secrets" as const,
      sealedBoxPrivateKey: { kty: "RSA" },
      totpEnabled: false,
      updatedAt: NOW,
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
}

describe("training backup schema compatibility", () => {
  it("accepts legacy .laifos backups without training collections", () => {
    const parsed = vaultBackupPayloadSchema.parse(basePayload());
    expect(parsed.collections.trainingExercises).toBeUndefined();
    expect(parsed.collections.trainingTemplates).toBeUndefined();
  });

  it("round-trips training collections in backup payload", () => {
    const { exercises, templates } = createOptionalStarterLibrary(NOW);
    const wikiNotes = createStarterWikiNotes(NOW);
    const parsed = vaultBackupPayloadSchema.parse({
      ...basePayload(),
      collections: {
        ...basePayload().collections,
        trainingExercises: exercises,
        trainingTemplates: templates,
        trainingSessions: [],
        muscleFeelLogs: [],
        trainingWikiNotes: wikiNotes,
        trainingSettings: {
          id: "training-settings",
          equipment: ["none", "pullup_bar"],
          schedulingMode: "rotation",
          bodyModel: "male",
          updatedAt: NOW,
        },
      },
    });
    expect(parsed.collections.trainingExercises).toHaveLength(exercises.length);
    expect(parsed.collections.trainingTemplates).toHaveLength(templates.length);
    expect(parsed.collections.trainingWikiNotes).toHaveLength(wikiNotes.length);
  });

  it("round-trips superset groupId and dailyWellbeing in .laifos backups", () => {
    const { templates } = createOptionalStarterLibrary(NOW);
    const tpl = {
      ...templates[0]!,
      exercises: templates[0]!.exercises.map((item, i) => (i < 2 ? { ...item, groupId: "grp-pair" } : item)),
    };
    const parsed = vaultBackupPayloadSchema.parse({
      ...basePayload(),
      collections: {
        ...basePayload().collections,
        trainingTemplates: [tpl],
        trainingSettings: {
          id: "training-settings",
          equipment: ["none"],
          schedulingMode: "rotation",
          bodyModel: "male",
          dailyWellbeing: { date: "2026-12-25", status: "light" },
          updatedAt: NOW,
        },
      },
    });
    expect(parsed.collections.trainingTemplates?.[0]?.exercises[0]?.groupId).toBe("grp-pair");
    expect(parsed.collections.trainingSettings?.dailyWellbeing).toEqual({
      date: "2026-12-25",
      status: "light",
    });
  });
});
