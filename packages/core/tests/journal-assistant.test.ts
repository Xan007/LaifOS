import { describe, expect, it } from "vitest";
import { serializeJournalForAi } from "../src/index.ts";

describe("serializeJournalForAi", () => {
  it("preserves paragraph breaks, headings, lists, task lists, blockquotes, and empty blocks from Tiptap JSON", () => {
    const entry = {
      title: "Cierre de semana",
      emotions: ["Cansado", "Calma"],
      createdAt: "2026-12-20T18:30:00.000Z",
      content: {
        plainText: "flattened fallback",
        doc: {
          type: "doc",
          content: [
            {
              type: "heading",
              attrs: { level: 2 },
              content: [{ type: "text", text: "¿Qué diría hoy?" }],
            },
            {
              type: "paragraph",
              content: [{ type: "text", text: "No sé." }],
            },
            { type: "paragraph" },
            {
              type: "heading",
              attrs: { level: 2 },
              content: [{ type: "text", text: "¿Qué necesito?" }],
            },
            {
              type: "paragraph",
              content: [{ type: "text", text: "Tampoco lo sé." }],
            },
            {
              type: "bulletList",
              content: [
                {
                  type: "listItem",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Dormir temprano" }] }],
                },
                {
                  type: "listItem",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Dejar el móvil fuera" }] }],
                },
              ],
            },
            {
              type: "taskList",
              content: [
                {
                  type: "taskItem",
                  attrs: { checked: true },
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Tomar agua" }] }],
                },
                {
                  type: "taskItem",
                  attrs: { checked: false },
                  content: [{ type: "paragraph", content: [{ type: "text", text: "Salir un rato" }] }],
                },
              ],
            },
            {
              type: "blockquote",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "Ir despacio también cuenta." }] },
              ],
            },
            {
              type: "blockquote",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "Párrafo privado: esto no sale." }] },
              ],
            },
          ],
        },
      },
    };

    const result = serializeJournalForAi(entry);

    expect(result.title).toBe("Cierre de semana");
    expect(result.date).toBe("2026-12-20");
    expect(result.emotions).toEqual(["Cansado", "Calma"]);
    expect(result.body).toBe(
      [
        "## ¿Qué diría hoy?",
        "",
        "No sé.",
        "",
        "## ¿Qué necesito?",
        "",
        "Tampoco lo sé.",
        "",
        "- Dormir temprano",
        "- Dejar el móvil fuera",
        "",
        "- [x] Tomar agua",
        "- [ ] Salir un rato",
        "",
        "> Ir despacio también cuenta.",
      ].join("\n"),
    );
    expect(result.body).not.toContain("Párrafo privado");
    expect(result.body).not.toContain("No sé ¿Qué necesito");
    expect(result.formattedText).toContain("Título: Cierre de semana");
    expect(result.formattedText).toContain("Fecha: 2026-12-20");
    expect(result.formattedText).toContain("Emociones: Cansado, Calma");
    expect(result.formattedText).toContain("## ¿Qué diría hoy?\n\nNo sé.");
  });

  it("falls back cleanly to doc.html preserving block boundaries when Tiptap JSON nodes are missing", () => {
    const entry = {
      title: "",
      emotions: [],
      createdAt: "2026-12-20T09:00:00.000Z",
      content: {
        plainText: "¿Qué diría? No sé ¿Qué necesito? Tampoco lo sé",
        doc: {
          html: "<h2>¿Qué diría?</h2><p>No sé</p><h2>¿Qué necesito?</h2><p>Tampoco lo sé</p><ul><li>Descansar</li><li>Silencio</li></ul><blockquote><p><strong>Párrafo privado:</strong> secreto</p></blockquote>",
        },
      },
    };

    const result = serializeJournalForAi(entry);
    expect(result.body).toBe(
      "## ¿Qué diría?\n\nNo sé\n\n## ¿Qué necesito?\n\nTampoco lo sé\n\n- Descansar\n- Silencio",
    );
    expect(result.formattedText).toContain("Título: Sin título");
  });
});
