import {
  boundarySchema,
  emotionCatalogItemSchema,
  journalTemplateSchema,
  phraseSchema,
  userSettingsSchema,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";

const baseUpsertArgs = z.object({
  kind: z.enum(["phrase", "boundary", "emotion"]),
  id: z.string().min(1).max(128).optional(),
  text: z.string().trim().min(1).max(320).optional(),
  category: z.enum(["self", "others"]).optional(),
  active: z.boolean().optional(),
  delete: z.boolean().optional(),
});

export const BASE_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_base_get",
    description:
      "Obtiene 'Mi base' completa: tus frases, tus límites, catálogo de emociones, plantillas del diario y preferencias de tono (sin API keys).",
    action: "read",
    entityType: "my_base",
    inputSchema: { type: "object", properties: {} },
    execute: async (repo) => {
      const [phrases, boundaries, emotions, templates, settings] = await Promise.all([
        repo.list("phrase", phraseSchema),
        repo.list("boundary", boundarySchema),
        repo.list("emotion_item", emotionCatalogItemSchema),
        repo.list("journal_template", journalTemplateSchema),
        repo.get("user_settings", userSettingsSchema, "settings"),
      ]);

      const safeSettings = settings
        ? {
            theme: settings.data.theme,
            assistantName: settings.data.assistantName,
            assistantTone: settings.data.assistantTone,
            companionName: settings.data.companion.name,
            customTriggerTags: settings.data.customTriggerTags ?? [],
          }
        : null;

      return {
        phrases: phrases.map((p) => p.data),
        boundaries: boundaries.map((b) => b.data).sort((a, b) => a.order - b.order),
        emotions: emotions.map((e) => e.data),
        journalTemplates: templates.map((t) => t.data),
        preferences: safeSettings,
      };
    },
  },
  {
    name: "laifos_base_upsert",
    description: "Crea, edita, activa/desactiva o borra una frase, un límite personal o una emoción del catálogo.",
    action: "write",
    entityType: "my_base",
    inputSchema: {
      type: "object",
      required: ["kind"],
      properties: {
        kind: { type: "string", enum: ["phrase", "boundary", "emotion"] },
        id: { type: "string" },
        text: { type: "string" },
        category: { type: "string", enum: ["self", "others"], description: "Solo para kind='boundary'." },
        active: { type: "boolean" },
        delete: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = baseUpsertArgs.parse(rawArgs);
      const now = new Date().toISOString();

      if (args.kind === "phrase") {
        if (args.id) {
          const existing = await repo.get("phrase", phraseSchema, args.id);
          if (!existing) throw new Error("PHRASE_NOT_FOUND");
          const deletedAt = args.delete ? now : null;
          const updated = {
            ...existing.data,
            text: args.text ?? existing.data.text,
            active: args.active ?? existing.data.active,
            updatedAt: now,
            deletedAt,
          };
          await repo.put("phrase", phraseSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
          return { updated };
        }
        if (!args.text) throw new Error("TEXT_REQUIRED");
        const created = {
          id: crypto.randomUUID(),
          text: args.text,
          active: args.active ?? true,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
        await repo.put("phrase", phraseSchema, created, { baseVersion: 0, updatedAt: now });
        return { created };
      }

      if (args.kind === "boundary") {
        if (args.id) {
          const existing = await repo.get("boundary", boundarySchema, args.id);
          if (!existing) throw new Error("BOUNDARY_NOT_FOUND");
          const deletedAt = args.delete ? now : null;
          const updated = {
            ...existing.data,
            category: args.category ?? existing.data.category,
            text: args.text ?? existing.data.text,
            active: args.active ?? existing.data.active,
            updatedAt: now,
            deletedAt,
          };
          await repo.put("boundary", boundarySchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
          return { updated };
        }
        if (!args.text) throw new Error("TEXT_REQUIRED");
        const all = await repo.list("boundary", boundarySchema);
        const created = {
          id: crypto.randomUUID(),
          category: args.category ?? "self",
          text: args.text,
          active: args.active ?? true,
          order: all.length,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
        await repo.put("boundary", boundarySchema, created, { baseVersion: 0, updatedAt: now });
        return { created };
      }

      if (args.id) {
        const existing = await repo.get("emotion_item", emotionCatalogItemSchema, args.id);
        if (!existing) throw new Error("EMOTION_NOT_FOUND");
        if (args.delete) {
          const updated = { ...existing.data, deletedAt: now };
          await repo.put("emotion_item", emotionCatalogItemSchema, updated, {
            baseVersion: existing.version,
            updatedAt: now,
            deletedAt: now,
          });
          return { deleted: args.id };
        }
        if (!args.text) throw new Error("TEXT_REQUIRED");
        const updated = { ...existing.data, label: args.text.slice(0, 60), deletedAt: null };
        await repo.put("emotion_item", emotionCatalogItemSchema, updated, {
          baseVersion: existing.version,
          updatedAt: now,
        });
        return { updated };
      }
      if (!args.text) throw new Error("TEXT_REQUIRED");
      const created = {
        id: crypto.randomUUID(),
        label: args.text.slice(0, 60),
        createdAt: now,
        deletedAt: null,
      };
      await repo.put("emotion_item", emotionCatalogItemSchema, created, { baseVersion: 0, updatedAt: now });
      return { created };
    },
  },
];
