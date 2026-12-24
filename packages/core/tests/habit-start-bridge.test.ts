import { describe, expect, test } from "vitest";
import {
  buildHabitStartPayload,
  habitSchema,
  normalizeHabitAnchors,
  nudgeHabitStart,
  vaultBackupPayloadSchema,
} from "../src/index.ts";

describe("habit-start-bridge", () => {
  const baseHabit = {
    id: "hab-1",
    name: "Salir a caminar",
    type: "positive" as const,
    schedule: "free" as const,
    pinnedToToday: true,
    paused: false,
    order: 0,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
  };

  test("habitSchema preserves optional whyWant and whyAvoid and stays backwards compatible", () => {
    const legacy = habitSchema.parse(baseHabit);
    expect(legacy.whyWant).toBeUndefined();
    expect(legacy.whyAvoid).toBeUndefined();

    const withAnchors = habitSchema.parse({
      ...baseHabit,
      whyWant: ["Sentirme con más energía"],
      whyAvoid: ["Quedarme pegado al PC toda la tarde"],
    });
    expect(withAnchors.whyWant).toEqual(["Sentirme con más energía"]);
    expect(withAnchors.whyAvoid).toEqual(["Quedarme pegado al PC toda la tarde"]);

    const backup = vaultBackupPayloadSchema.parse({
      v: 1,
      vaultId: "vault-1",
      exportedAt: "2026-12-01T10:00:00.000Z",
      secrets: {
        id: "secrets",
        sealedBoxPrivateKey: { kty: "RSA" },
        syncSalt: "salt",
        totpEnabled: false,
        updatedAt: "2026-12-01T10:00:00.000Z",
      },
      collections: {
        journalEntries: [],
        journalTemplates: [],
        thoughts: [],
        emotions: [],
        habits: [withAnchors],
        habitLogs: [],
        plans: [],
        todos: [],
        phrases: [],
        boundaries: [],
        settings: null,
        chatThreads: [],
        chatMessages: [],
      },
    });
    expect(backup.collections.habits[0]?.whyWant).toEqual(["Sentirme con más energía"]);
    expect(backup.collections.habits[0]?.whyAvoid).toEqual(["Quedarme pegado al PC toda la tarde"]);
  });

  test("normalizeHabitAnchors trims, deduplicates, drops blanks, and caps at 3", () => {
    expect(normalizeHabitAnchors(["  ", ""])).toBeUndefined();
    expect(normalizeHabitAnchors("  Una razón  ")).toEqual(["Una razón"]);
    expect(
      normalizeHabitAnchors([" Uno ", "uno", "Dos", "Tres", "Cuatro"]),
    ).toEqual(["Uno", "Dos", "Tres"]);
  });

  test("buildHabitStartPayload isolates strictly the target habit", () => {
    const roots = [
      { id: "r1", kind: "experiment" as const, text: "Dejar zapatillas listas", status: "active" as const, createdAt: "2026-12-01T10:00:00.000Z" },
      { id: "r2", kind: "experiment" as const, text: "Salir 5 min al patio", status: "working" as const, createdAt: "2026-12-02T10:00:00.000Z" },
      { id: "r3", kind: "friction" as const, text: "Me distraigo con videos", status: "active" as const, createdAt: "2026-12-03T10:00:00.000Z" },
    ];
    const { payload, previewText } = buildHabitStartPayload({
      habitName: "Salir a caminar",
      fullLeafLabel: "20 minutos",
      minimalLeafLabel: "5 minutos",
      contextNote: "Trabajo en casa",
      whyWant: ["Despejar la mente"],
      whyAvoid: ["Sentirme estancado"],
      roots,
      blockingRightNow: "Me da pereza salir",
    });

    expect(payload.habitName).toBe("Salir a caminar");
    expect(payload.activeExperiments).toEqual(["Dejar zapatillas listas"]);
    expect(payload.workedBefore).toEqual(["Salir 5 min al patio"]);
    expect(payload.whyWant).toEqual(["Despejar la mente"]);
    expect(payload.whyAvoid).toEqual(["Sentirme estancado"]);
    expect(previewText).toContain("Despejar la mente");
    expect(previewText).toContain("Me da pereza salir");
  });

  test("nudgeHabitStart validates action and clarify modes and respects AbortSignal", async () => {
    const { payload } = buildHabitStartPayload({
      habitName: "Salir a caminar",
      blockingRightNow: "Poca energía",
    });

    const action = await nudgeHabitStart({
      payload,
      runChat: async () => ({
        content: JSON.stringify({
          mode: "action",
          microStep: "Ponte los zapatos y da una vuelta a la manzana.",
          durationMinutes: 3,
          anchorLine: "Solo tres minutos para despejar la cabeza.",
        }),
        provider: "openai",
        model: "test",
        attempts: [],
        fallbackUsed: false,
      }),
    });
    expect(action.mode).toBe("action");
    if (action.mode === "action") {
      expect(action.durationMinutes).toBe(3);
    }

    const clarify = await nudgeHabitStart({
      payload,
      runChat: async () => ({
        content: JSON.stringify({
          mode: "clarify",
          question: "¿Estás en tu escritorio o ya listo para salir?",
          quickHints: ["En el escritorio", "En la cama"],
        }),
        provider: "openai",
        model: "test",
        attempts: [],
        fallbackUsed: false,
      }),
    });
    expect(clarify.mode).toBe("clarify");

    await expect(
      nudgeHabitStart({
        payload,
        runChat: async () => ({
          content: "not json",
          provider: "openai",
          model: "test",
          attempts: [],
          fallbackUsed: false,
        }),
      }),
    ).rejects.toThrow();

    const controller = new AbortController();
    controller.abort();
    await expect(
      nudgeHabitStart({
        payload,
        abortSignal: controller.signal,
        runChat: async () => ({
          content: "{}",
          provider: "openai",
          model: "test",
          attempts: [],
          fallbackUsed: false,
        }),
      }),
    ).rejects.toThrow();
  });
});
