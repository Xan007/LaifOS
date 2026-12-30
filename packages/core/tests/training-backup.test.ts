import { describe, expect, it } from "vitest";
import {
  calisthenicsExerciseSchema,
  createOptionalStarterLibrary,
  createStarterWikiNotes,
  vaultBackupPayloadSchema,
} from "../src/index.ts";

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

  it("round-trips custom motionSpec with tether, attached shapes, facing, and footMode in .laifos backups", () => {
    const customExercise = calisthenicsExerciseSchema.parse({
      id: "ex-suitcase-curl",
      name: "Curl de bíceps con palo y maleta",
      pattern: "pull_h",
      mode: "reps",
      equipment: "other",
      primaryMuscles: ["biceps"],
      secondaryMuscles: ["forearm"],
      mediaLinks: [],
      createdAt: NOW,
      updatedAt: NOW,
      deletedAt: null,
      motionSpec: {
        view: "side",
        tempo: "rep",
        cycleMs: 2400,
        phaseLabel: "Sube controlado",
        facing: -1,
        footMode: "floor",
        props: [
          { kind: "floor", y: 136 },
          { kind: "tether", from: "handN", to: "handF", tone: "inkSoft", layer: "front" },
          {
            kind: "custom",
            layer: "front",
            attachTo: "handN",
            shapes: [
              { type: "rect", x: -7, y: 2, w: 14, h: 12, rx: 2, fill: "surface", stroke: "accent" },
              { type: "path", d: "M -3 2 Q 0 -3 3 2", stroke: "inkSoft" },
              { type: "circle", cx: 0, cy: 8, r: 1.5, fill: "accent" },
              { type: "label", x: 0, y: 22, text: "5 kg", tone: "inkSoft" },
            ],
          },
        ],
        start: { hip: [130, 92], shoulder: [130, 62], handN: [128, 94], footN: [130, 134] },
        peak: { hip: [130, 92], shoulder: [130, 62], handN: [112, 74], footN: [130, 134] },
      },
    });

    const parsed = vaultBackupPayloadSchema.parse({
      ...basePayload(),
      collections: {
        ...basePayload().collections,
        trainingExercises: [customExercise],
      },
    });
    expect(parsed.collections.trainingExercises?.[0]?.motionSpec?.facing).toBe(-1);
    expect(parsed.collections.trainingExercises?.[0]?.motionSpec?.footMode).toBe("floor");
    expect(parsed.collections.trainingExercises?.[0]?.motionSpec?.props).toHaveLength(3);
  });

  it("rejects unsafe SVG path commands and out-of-bounds coordinates in motionSpec", () => {
    const base = {
      id: "ex-bad",
      name: "Malo",
      pattern: "other" as const,
      mode: "reps" as const,
      equipment: "none" as const,
      primaryMuscles: [],
      secondaryMuscles: [],
      mediaLinks: [],
      createdAt: NOW,
      updatedAt: NOW,
      deletedAt: null,
    };

    expect(() =>
      calisthenicsExerciseSchema.parse({
        ...base,
        motionSpec: {
          view: "side",
          tempo: "rep",
          phaseLabel: "Prueba",
          props: [
            {
              kind: "custom",
              shapes: [{ type: "path", d: "M 0 0 <script>alert(1)</script>" }],
            },
          ],
          start: { hip: [130, 92], shoulder: [130, 62], handN: [130, 94], footN: [130, 134] },
          peak: { hip: [130, 92], shoulder: [130, 62], handN: [130, 74], footN: [130, 134] },
        },
      }),
    ).toThrow();

    expect(() =>
      calisthenicsExerciseSchema.parse({
        ...base,
        motionSpec: {
          view: "side",
          tempo: "rep",
          phaseLabel: "Prueba",
          props: [{ kind: "floor", y: 136 }],
          start: { hip: [999, 92], shoulder: [130, 62], handN: [130, 94], footN: [130, 134] },
          peak: { hip: [130, 92], shoulder: [130, 62], handN: [130, 74], footN: [130, 134] },
        },
      }),
    ).toThrow();
  });
});
