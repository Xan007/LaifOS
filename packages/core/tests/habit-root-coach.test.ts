import { describe, expect, test } from "vitest";
import {
  askHabitFrictionQuestion,
  buildHabitRootContextPayload,
  habitSchema,
  proposeHabitRootIdeas,
} from "../src/index.ts";

describe("habit-root-coach", () => {
  test("habitSchema accepts optional contextNote and stays backwards compatible", () => {
    const base = {
      id: "hab-1",
      name: "Leer",
      type: "positive" as const,
      schedule: "free" as const,
      pinnedToToday: true,
      paused: false,
      order: 0,
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z",
    };
    expect(habitSchema.parse(base).contextNote).toBeUndefined();
    expect(habitSchema.parse({ ...base, contextNote: "Vivo con roomies" }).contextNote).toBe("Vivo con roomies");
  });

  test("buildHabitRootContextPayload includes only the target habit and last 5 previous roots", () => {
    const roots = Array.from({ length: 7 }, (_, i) => ({
      id: `r-${i}`,
      kind: i % 2 === 0 ? ("friction" as const) : ("experiment" as const),
      text: `Raíz ${i}`,
      status: i === 1 ? ("working" as const) : ("active" as const),
      createdAt: `2026-12-0${i + 1}T10:00:00.000Z`,
    }));

    const { payload, previewText } = buildHabitRootContextPayload({
      habitName: "Hacer ejercicio",
      contextNote: "Poco espacio en mi cuarto",
      currentFriction: "Me da pereza empezar",
      currentRootId: "r-6",
      previousRoots: roots,
    });

    expect(payload.habitName).toBe("Hacer ejercicio");
    expect(payload.previousRoots).toHaveLength(5);
    expect(payload.previousRoots.some((r) => r.text === "Raíz 6")).toBe(false);
    expect(previewText).toContain("Poco espacio en mi cuarto");
    expect(previewText).toContain("Me da pereza empezar");
  });

  test("askHabitFrictionQuestion validates JSON with Zod and rejects malformed output", async () => {
    const { payload } = buildHabitRootContextPayload({
      habitName: "Leer",
      currentFriction: "Me duermo a los 5 minutos",
    });

    const ok = await askHabitFrictionQuestion({
      payload,
      runChat: async () => ({
        content: JSON.stringify({
          question: "¿En qué momento del día y dónde sueles leer?",
          focusAngle: "time",
          quickHints: ["En la cama", "De noche"],
        }),
        provider: "openai",
        model: "test",
        attempts: [],
        fallbackUsed: false,
      }),
    });
    expect(ok.question).toBe("¿En qué momento del día y dónde sueles leer?");
    expect(ok.focusAngle).toBe("time");

    await expect(
      askHabitFrictionQuestion({
        payload,
        runChat: async () => ({
          content: "No es JSON válido",
          provider: "openai",
          model: "test",
          attempts: [],
          fallbackUsed: false,
        }),
      }),
    ).rejects.toThrow();
  });

  test("proposeHabitRootIdeas sends question + answer and validates exactly 2 ideas", async () => {
    const { payload } = buildHabitRootContextPayload({
      habitName: "Leer",
      currentFriction: "Me duermo",
    });
    let capturedPrompt = "";

    const result = await proposeHabitRootIdeas({
      payload,
      questionAsked: "¿Dónde sueles leer?",
      userAnswer: "En la cama después de las 11pm",
      runChat: async (request) => {
        capturedPrompt = request.messages[0]?.role === "user" ? request.messages[0].content : "";
        return {
          content: JSON.stringify({
            ideas: [
              {
                title: "Cambiar de asiento",
                experimentText: "Leer 5 minutos en una silla antes de acostarme.",
                whyFitsContext: "Separa el hábito de la cama que te da sueño.",
              },
              {
                title: "Un párrafo temprano",
                experimentText: "Abrir el libro justo después de cenar.",
                whyFitsContext: "Evita llegar al cansancio de las 11pm.",
              },
            ],
            suggestedContextNote: "Suelo leer de noche y en la cama.",
          }),
          provider: "openai",
          model: "test",
          attempts: [],
          fallbackUsed: false,
        };
      },
    });

    expect(capturedPrompt).toContain("¿Dónde sueles leer?");
    expect(capturedPrompt).toContain("En la cama después de las 11pm");
    expect(result.ideas).toHaveLength(2);
    expect(result.suggestedContextNote).toBe("Suelo leer de noche y en la cama.");
  });

  test("proposeHabitRootIdeas forwards avoidIdeas to request fresh options", async () => {
    const { payload } = buildHabitRootContextPayload({
      habitName: "Leer",
      currentFriction: "Me duermo",
    });
    let capturedPrompt = "";

    await proposeHabitRootIdeas({
      payload,
      questionAsked: "¿Dónde sueles leer?",
      userAnswer: "En la cama después de las 11pm",
      avoidIdeas: ["Leer 5 minutos en una silla antes de acostarme."],
      runChat: async (request) => {
        capturedPrompt = request.messages[0]?.role === "user" ? request.messages[0].content : "";
        return {
          content: JSON.stringify({
            ideas: [
              {
                title: "Audio breve",
                experimentText: "Escuchar 10 minutos de audiolibro al lavarme los dientes.",
                whyFitsContext: "No requiere mantener los ojos abiertos en la cama.",
              },
              {
                title: "Lectura al despertar",
                experimentText: "Leer una página mientras se calienta el café.",
                whyFitsContext: "Pasa el hábito a una hora con energía.",
              },
            ],
          }),
          provider: "openai",
          model: "test",
          attempts: [],
          fallbackUsed: false,
        };
      },
    });

    expect(capturedPrompt).toContain("Leer 5 minutos en una silla antes de acostarme.");
    expect(capturedPrompt).toContain("claramente distintas");
  });
});
