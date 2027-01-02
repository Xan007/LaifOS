import {
  activeId,
  aisles,
  calculateGroupTotalCop,
  computeRecipeCostSummary,
  cookHeatSchema,
  cookSceneSchema,
  cookTrackColorSchema,
  createGroupFromItems,
  estimateRecipeNutritionPerServing,
  filterShoppingGroups,
  inferShoppingAisle,
  ingredientSubstitutionSchema,
  mergeGroupsIntoShoppingList,
  priceBookSchema,
  recipeEffortSchema,
  recipeMealTypeSchema,
  recipeNutritionSummarySchema,
  recipeUnits,
  shoppingGroupSchema,
  shoppingListSchema,
  stepIngredientRefSchema,
  stepTroubleshootingSchema,
  stores,
  units,
  upsertPriceBookFromItem,
  type ShoppingGroup,
  type ShoppingListState,
} from "@laifos/core";
import { sceneInput } from "./cook-scene.ts";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";
import { copInt, eanCode, persistBookChanges, pluCode } from "./tools-shopping-helpers.ts";

const groupItemInput = z.object({
  id: z.string().trim().min(1).max(128).optional(),
  name: z.string().trim().min(1).max(160),
  quantity: z.number().positive().max(100000).default(1),
  unit: units.default("und"),
  recipeQuantity: z.number().positive().max(100000).optional(),
  recipeUnit: recipeUnits.optional(),
  pantryStaple: z.boolean().optional(),
  substitutions: z.array(ingredientSubstitutionSchema).max(6).optional(),
  aisle: aisles.default("otros"),
  store: stores.optional(),
  plu: pluCode,
  ean: eanCode,
  brand: z.string().trim().min(1).max(160).optional(),
  packageSize: z.number().finite().positive().optional(),
  imageUrl: z.string().url().optional(),
  imageThumbUrl: z.string().url().refine((u) => u.startsWith("https://"), "HTTPS required").optional(),
  estimatedPriceCop: copInt.optional(),
  listPriceCop: copInt.optional(),
  note: z.string().trim().min(1).max(160).optional(),
  lowSodiumSwap: z.string().trim().min(1).max(160).optional(),
});

const stepReminderInput = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    atSeconds: z.number().int().min(1).max(86400).optional(),
    beforeEndSeconds: z.number().int().min(1).max(86400).optional(),
    message: z.string().trim().min(1).max(200),
    speak: z.boolean().optional(),
  })
  .refine((r) => r.atSeconds != null || r.beforeEndSeconds != null, {
    message: "Reminder requires atSeconds or beforeEndSeconds",
  });

const cookTrackInput = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(60),
  color: cookTrackColorSchema.optional(),
});

const recipeStepInput = z.object({
  id: z.string().min(1).max(128).optional(),
  title: z.string().trim().min(1).max(120).optional(),
  text: z.string().trim().min(1).max(600),
  ingredients: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
  ingredientRefs: z.array(stepIngredientRefSchema).max(20).optional(),
  troubleshooting: z.array(stepTroubleshootingSchema).max(5).optional(),
  scene: cookSceneSchema.optional(),
  visualCue: z.string().trim().min(1).max(300).optional(),
  tip: z.string().trim().min(1).max(240).optional(),
  durationMinutes: z.number().int().min(1).max(1440).optional(),
  durationSeconds: z.number().int().min(5).max(86400).optional(),
  track: z.string().trim().min(1).max(60).optional(),
  kind: z.enum(["active", "passive", "checkpoint"]).optional(),
  parallelWith: z.array(z.string().trim().min(1).max(128)).max(12).optional(),
  dependsOn: z.array(z.string().trim().min(1).max(128)).max(12).optional(),
  timerLabel: z.string().trim().min(1).max(80).optional(),
  autoStartTimer: z.boolean().optional(),
  heat: cookHeatSchema.optional(),
  temperatureC: z.number().int().min(-30).max(400).optional(),
  rounds: z.number().int().min(2).max(12).optional(),
  roundLabel: z.string().trim().min(1).max(32).optional(),
  smartExtendSeconds: z.number().int().min(10).max(3600).optional(),
  reminders: z.array(stepReminderInput).max(8).optional(),
});

const shoppingGroupsArgs = z.object({
  action: z.enum(["list", "upsert", "apply_to_list", "save_from_current_list", "delete", "set_scene", "clear_scene"]).default("list"),
  stepId: z.string().min(1).optional(),
  allSteps: z.boolean().optional(),
  scene: cookSceneSchema.optional(),
  groupId: z.string().min(1).max(128).optional(),
  id: z.string().min(1).max(128).optional(),
  name: z.string().trim().min(1).max(160).optional(),
  kind: z.enum(["group", "recipe"]).optional(),
  servings: z.number().positive().max(100).optional(),
  prepMinutes: z.number().int().min(1).max(1440).optional(),
  activeMinutes: z.number().int().min(1).max(1440).optional(),
  cookMinutes: z.number().int().min(1).max(1440).optional(),
  restMinutes: z.number().int().min(1).max(4320).optional(),
  effort: recipeEffortSchema.optional(),
  mealType: recipeMealTypeSchema.optional(),
  onePan: z.boolean().optional(),
  equipment: z.array(z.string().trim().min(1).max(80)).max(16).optional(),
  nutritionPerServing: recipeNutritionSummarySchema.optional(),
  notes: z.string().trim().min(1).max(2000).optional(),
  store: stores.optional(),
  tracks: z.array(cookTrackInput).max(12).optional(),
  items: z.array(groupItemInput).max(80).optional(),
  steps: z.array(recipeStepInput).max(40).optional(),
  excludeNames: z.array(z.string().trim().min(1).max(160)).max(50).optional(),
  includePantryStaples: z.boolean().optional(),
  query: z.string().trim().min(1).max(120).optional(),
  maxMinutes: z.number().int().min(1).max(1440).optional(),
  scale: z.number().positive().max(20).optional(),
  itemIds: z.array(z.string().min(1).max(128)).max(80).optional(),
  itemNames: z.array(z.string().trim().min(1).max(160)).max(80).optional(),
});

export const SHOPPING_GROUPS_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_shopping_groups",
    title: "Recetas y grupos de compras",
    description:
      "Gestiona recetas permanentes y combos guardados (list, upsert, apply_to_list, save_from_current_list, delete, set_scene, clear_scene). Consulta laifos_cook_animation para ejemplos y validación. Para recetas crea steps[].scene con acciones, then y layers animadas por fotogramas. Para controlar temporizadores, pasos o avisos mientras cocinas usa laifos_cook_live.",
    action: "write",
    entityType: "shopping_group",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: {
          type: "string",
          enum: ["list", "upsert", "apply_to_list", "save_from_current_list", "delete", "set_scene", "clear_scene"],
          description: "set_scene guarda solo la animación de groupId y stepId. clear_scene elimina la personalización de ese paso o de toda la receta con allSteps true.",

        },
        stepId: { type: "string" },
        allSteps: { type: "boolean" },
        scene: sceneInput,
        groupId: { type: "string", description: "ID del grupo o receta (opcional si coincide name)." },
        name: { type: "string", description: "Nombre de la receta o grupo." },
        kind: { type: "string", enum: ["group", "recipe"] },
        servings: { type: "number", description: "Porciones base (ej. 2)." },
        prepMinutes: { type: "integer", minimum: 1, maximum: 1440 },
        activeMinutes: { type: "integer", minimum: 1, maximum: 1440, description: "Tiempo activo (manos ocupadas)." },
        cookMinutes: { type: "integer", minimum: 1, maximum: 1440, description: "Tiempo de cocción." },
        restMinutes: { type: "integer", minimum: 1, maximum: 4320, description: "Reposo o marinado previo (min)." },
        effort: { type: "string", enum: ["heavy_day", "easy", "normal", "project"], description: "Nivel de energía/esfuerzo." },
        mealType: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack", "meal_prep"] },
        onePan: { type: "boolean", description: "Si se prepara en una sola olla/sartén." },
        equipment: { type: "array", items: { type: "string" }, description: "Utensilios necesarios (ej. Olla con tapa, Licuadora)." },
        nutritionPerServing: {
          type: "object",
          properties: { proteinG: { type: "number" }, sodiumMg: { type: "number" }, calories: { type: "number" } },
        },
        includePantryStaples: { type: "boolean", description: "Si es true en apply_to_list, incluye básicos de despensa." },
        query: { type: "string", description: "Filtro de texto en action='list'." },
        maxMinutes: { type: "integer", description: "Filtro máximo de minutos en action='list'." },
        notes: { type: "string" },
        store: { type: "string", enum: ["exito", "ara", "d1", "fruver", "otro"] },
        items: {
          type: "array",
          items: {
            type: "object",
            required: ["name"],
            properties: {
              id: { type: "string", description: "ID estable para vincular desde ingredientRefs." },
              name: { type: "string" },
              quantity: { type: "number", description: "Cantidad de compra/empaque." },
              unit: { type: "string", enum: ["und", "g", "kg", "ml", "l", "paq"] },
              recipeQuantity: { type: "number", description: "Cantidad real usada en la receta." },
              recipeUnit: { type: "string", enum: ["und", "g", "kg", "ml", "l", "paq", "cdta", "cda", "taza", "pizca", "diente", "rama", "al_gusto"] },
              pantryStaple: { type: "boolean", description: "Básico de despensa (sal, aceite, especias)." },
              substitutions: {
                type: "array",
                items: {
                  type: "object",
                  required: ["name"],
                  properties: {
                    name: { type: "string" },
                    ratio: { type: "number" },
                    amountText: { type: "string" },
                    note: { type: "string" },
                    durationDeltaSeconds: { type: "integer" },
                    lowSodium: { type: "boolean" },
                  },
                },
              },
              aisle: {
                type: "string",
                enum: ["proteinas", "frutas_verduras", "despensa", "lacteos", "bebidas", "aseo", "panaderia", "otros"],
              },
              store: { type: "string", enum: ["exito", "ara", "d1", "fruver", "otro"] },
              plu: { type: "string" },
              ean: { type: "string" },
              brand: { type: "string" },
              packageSize: { type: "number" },
              estimatedPriceCop: { type: "integer" },
              listPriceCop: { type: "integer" },
              note: { type: "string" },
            },
          },
        },
        tracks: {
          type: "array",
          description: "Estaciones/hilos paralelos (ej. Olla, Sartén, Horno).",
          items: {
            type: "object",
            required: ["id", "label"],
            properties: {
              id: { type: "string" },
              label: { type: "string" },
              color: { type: "string", enum: ["sage", "amber", "sky", "terracotta", "plum", "slate"] },
            },
          },
        },
        steps: {
          type: "array",
          description: "Pasos cortos y claros (1 a 2 líneas de texto cada uno).",
          items: {
            type: "object",
            required: ["text"],
            properties: {
              id: { type: "string" },
              title: { type: "string", description: "Título breve (2 a 5 palabras)." },
              text: { type: "string", description: "Instrucción directa y corta." },
              ingredients: { type: "array", items: { type: "string" } },
              ingredientRefs: {
                type: "array",
                description: "Ingredientes vinculados por ID/fracción para escalar automáticamente.",
                items: {
                  type: "object",
                  properties: {
                    ingredientId: { type: "string" },
                    name: { type: "string" },
                    quantity: { type: "number" },
                    unit: { type: "string" },
                    fraction: { type: "number" },
                    note: { type: "string" },
                  },
                },
              },
              troubleshooting: {
                type: "array",
                description: "Rescates rápidos 1-toque (issue -> fix).",
                items: {
                  type: "object",
                  required: ["issue", "fix"],
                  properties: { issue: { type: "string" }, fix: { type: "string" } },
                },
              },
              scene: sceneInput,
              visualCue: { type: "string", description: "Señal visual de punto listo." },
              tip: { type: "string", description: "Guardrail corto para evitar errores." },
              durationMinutes: { type: "integer", minimum: 1, maximum: 1440 },
              durationSeconds: { type: "integer", minimum: 5, maximum: 86400 },
              track: { type: "string", description: "ID o nombre del hilo paralelo." },
              kind: { type: "string", enum: ["active", "passive", "checkpoint"] },
              parallelWith: { type: "array", items: { type: "string" } },
              dependsOn: { type: "array", items: { type: "string" } },
              timerLabel: { type: "string" },
              autoStartTimer: { type: "boolean" },
              heat: {
                type: "string",
                enum: ["bajo", "medio-bajo", "medio", "medio-alto", "alto", "horno", "airfryer", "frio"],
                description: "Intensidad de fuego o equipo.",
              },
              temperatureC: { type: "integer", minimum: -30, maximum: 400, description: "Temperatura en °C (ej. 180)." },
              rounds: { type: "integer", minimum: 2, maximum: 12, description: "Repeticiones/lados (ej. 2 para ambos lados)." },
              roundLabel: { type: "string", description: "Etiqueta de vuelta (ej. Lado, Tanda)." },
              smartExtendSeconds: { type: "integer", minimum: 10, maximum: 3600, description: "Tiempo extra sugerido si falta cocción (s)." },
              reminders: {
                type: "array",
                description: "Avisos intermedios durante el temporizador.",
                items: {
                  type: "object",
                  required: ["message"],
                  properties: {
                    atSeconds: { type: "integer", minimum: 1 },
                    beforeEndSeconds: { type: "integer", minimum: 1 },
                    message: { type: "string" },
                    speak: { type: "boolean" },
                  },
                },
              },
            },
          },
        },
        excludeNames: { type: "array", items: { type: "string" } },
        scale: { type: "number", description: "Multiplicador de porciones al enviar a la lista." },
        itemIds: { type: "array", items: { type: "string" } },
        itemNames: { type: "array", items: { type: "string" } },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = shoppingGroupsArgs.parse(rawArgs ?? {});
      if (args.action === "set_scene" || args.action === "clear_scene") {
        const clear = args.action === "clear_scene";
        if (!args.groupId || (args.allSteps ? !clear || args.stepId : !args.stepId)
          || clear === Boolean(args.scene)) throw new Error("Specify groupId and stepId. Supply scene only for set_scene. Use allSteps only to clear the entire recipe.");
        const record = await repo.get("shopping_group", shoppingGroupSchema, args.groupId);
        if (!record || record.data.deletedAt || record.data.kind !== "recipe") throw new Error("Recipe not found");
        const steps = record.data.steps ?? [];
        if (!args.allSteps && !steps.some(s => s.id === args.stepId)) throw new Error("Step not found");
        const updatedAt = new Date().toISOString();
        const group = { ...record.data, updatedAt, steps: steps.map(step => {
          if (!args.allSteps && step.id !== args.stepId) return step;
          const next = { ...step };
          if (clear) delete next.scene;
          else next.scene = args.scene;
          return next;
        }) };
        await repo.put("shopping_group", shoppingGroupSchema, group, { baseVersion: record.version, updatedAt });
        return { group };
      }
      const [groupRecords, bookRecords] = await Promise.all([
        repo.list("shopping_group", shoppingGroupSchema),
        repo.list("price_book", priceBookSchema),
      ]);
      const bookEntries = bookRecords.map((r) => r.data);
      const now = new Date().toISOString();

      if (args.action === "list") {
        const lists = await repo.list("shopping_list", shoppingListSchema);
        const listItems = lists[0]?.data.items ?? [];
        const filtered = filterShoppingGroups(
          groupRecords.map((g) => g.data),
          {
            query: args.query,
            kind: args.kind,
            effort: args.effort,
            mealType: args.mealType,
            maxMinutes: args.maxMinutes,
            onePan: args.onePan,
          },
        );
        const enriched = filtered.map((g) => {
          const cost = computeRecipeCostSummary(g, bookEntries, listItems);
          return {
            ...g,
            kind: g.kind ?? (g.steps?.length ? "recipe" : "group"),
            estimatedTotalCop: calculateGroupTotalCop(g, bookEntries, listItems),
            ...(cost.costPerServingCop != null ? { estimatedCostPerServingCop: cost.costPerServingCop } : {}),
            estimatedNutritionPerServing: estimateRecipeNutritionPerServing(g, bookEntries),
          };
        });
        return { count: enriched.length, groups: enriched };
      }

      if (args.action === "delete") {
        const targetId = args.groupId ?? args.id;
        const record =
          (targetId ? groupRecords.find((g) => g.data.id === targetId) : undefined) ??
          (args.name ? groupRecords.find((g) => g.data.name.toLowerCase() === args.name!.toLowerCase()) : undefined);
        if (!record) throw new Error("SHOPPING_GROUP_NOT_FOUND");
        await repo.put(
          "shopping_group",
          shoppingGroupSchema,
          { ...record.data, updatedAt: now, deletedAt: now },
          { baseVersion: record.version, updatedAt: now, deletedAt: now },
        );
        return { deleted: record.data.id };
      }

      if (args.action === "upsert") {
        if (!args.name) throw new Error("GROUP_NAME_REQUIRED");
        if (!args.items?.length) throw new Error("GROUP_ITEMS_REQUIRED");
        const targetId = args.id ?? args.groupId;
        const existingRecord = targetId
          ? groupRecords.find((g) => g.data.id === targetId)
          : groupRecords.find((g) => g.data.name.toLowerCase() === args.name!.toLowerCase());

        let book = [...bookEntries];
        const linkedItems = args.items.map((raw) => {
          const it = { ...raw, aisle: raw.aisle === "otros" ? inferShoppingAisle(raw.name) : raw.aisle };
          const res = upsertPriceBookFromItem(book, { ...it, store: it.store ?? args.store ?? "exito" }, {
            source: it.estimatedPriceCop !== undefined ? "web" : undefined,
            priceCop: it.estimatedPriceCop,
            date: now,
          });
          book = res.book;
          return { ...it, priceBookId: res.entry?.id };
        });

        const nextGroup: ShoppingGroup = {
          ...(existingRecord?.data ?? {}),
          id: existingRecord?.data.id ?? targetId ?? crypto.randomUUID(),
          name: args.name,
          kind: args.kind ?? (args.steps?.length ? "recipe" : existingRecord?.data.kind ?? "group"),
          servings: args.servings ?? existingRecord?.data.servings,
          prepMinutes: args.prepMinutes ?? existingRecord?.data.prepMinutes,
          activeMinutes: args.activeMinutes ?? existingRecord?.data.activeMinutes,
          cookMinutes: args.cookMinutes ?? existingRecord?.data.cookMinutes,
          restMinutes: args.restMinutes ?? existingRecord?.data.restMinutes,
          effort: args.effort ?? existingRecord?.data.effort,
          mealType: args.mealType ?? existingRecord?.data.mealType,
          onePan: args.onePan ?? existingRecord?.data.onePan,
          equipment: args.equipment ?? existingRecord?.data.equipment,
          nutritionPerServing: args.nutritionPerServing ?? existingRecord?.data.nutritionPerServing,
          notes: args.notes ?? existingRecord?.data.notes,
          store: args.store ?? existingRecord?.data.store,
          tracks: args.tracks ?? existingRecord?.data.tracks,
          steps: args.steps
            ? args.steps.map((s) => ({
                id: s.id ?? crypto.randomUUID(),
                ...(s.title ? { title: s.title } : {}),
                text: s.text,
                ...(s.ingredients?.length ? { ingredients: s.ingredients } : {}),
                ...(s.ingredientRefs?.length ? { ingredientRefs: s.ingredientRefs } : {}),
                ...(s.troubleshooting?.length ? { troubleshooting: s.troubleshooting } : {}),
                ...(s.scene ? { scene: s.scene } : {}),
                ...(s.visualCue ? { visualCue: s.visualCue } : {}),
                ...(s.tip ? { tip: s.tip } : {}),
                ...(s.durationMinutes !== undefined ? { durationMinutes: s.durationMinutes } : {}),
                ...(s.durationSeconds !== undefined ? { durationSeconds: s.durationSeconds } : {}),
                ...(s.track ? { track: s.track } : {}),
                ...(s.kind ? { kind: s.kind } : {}),
                ...(s.parallelWith?.length ? { parallelWith: s.parallelWith } : {}),
                ...(s.dependsOn?.length ? { dependsOn: s.dependsOn } : {}),
                ...(s.timerLabel ? { timerLabel: s.timerLabel } : {}),
                ...(s.autoStartTimer !== undefined ? { autoStartTimer: s.autoStartTimer } : {}),
                ...(s.heat ? { heat: s.heat } : {}),
                ...(s.temperatureC !== undefined ? { temperatureC: s.temperatureC } : {}),
                ...(s.rounds !== undefined ? { rounds: s.rounds } : {}),
                ...(s.roundLabel ? { roundLabel: s.roundLabel } : {}),
                ...(s.smartExtendSeconds !== undefined ? { smartExtendSeconds: s.smartExtendSeconds } : {}),
                ...(s.reminders?.length ? { reminders: s.reminders } : {}),
              }))
            : existingRecord?.data.steps,
          items: linkedItems,
          updatedAt: now,
          deletedAt: null,
        };

        await repo.put("shopping_group", shoppingGroupSchema, nextGroup, {
          baseVersion: existingRecord?.version ?? 0,
          updatedAt: now,
        });
        const cachedCount = await persistBookChanges(repo, bookRecords, book, now);
        return {
          group: nextGroup,
          estimatedTotalCop: calculateGroupTotalCop(nextGroup, book),
          priceBookUpdated: cachedCount,
        };
      }

      if (args.action === "save_from_current_list") {
        if (!args.name) throw new Error("GROUP_NAME_REQUIRED");
        const lists = await repo.list("shopping_list", shoppingListSchema);
        const activeItems = lists[0]?.data.items ?? [];
        let chosen = activeItems;
        if (args.itemIds?.length) {
          const idSet = new Set(args.itemIds);
          chosen = chosen.filter((i) => idSet.has(i.id));
        } else if (args.itemNames?.length) {
          const nameSet = new Set(args.itemNames.map((n) => n.toLowerCase()));
          chosen = chosen.filter((i) => nameSet.has(i.name.toLowerCase()));
        }
        if (!chosen.length) throw new Error("NO_MATCHING_LIST_ITEMS");

        const existingGroup = groupRecords.find(
          (g) => (args.id && g.data.id === args.id) || g.data.name.toLowerCase() === args.name!.toLowerCase(),
        );
        const created = createGroupFromItems(chosen, {
          id: existingGroup?.data.id ?? args.id,
          name: args.name,
          kind: args.kind,
          servings: args.servings,
          prepMinutes: args.prepMinutes,
          notes: args.notes,
          store: args.store,
          steps: args.steps?.map((s) => ({
            id: s.id ?? crypto.randomUUID(),
            ...(s.title ? { title: s.title } : {}),
            text: s.text,
            ...(s.ingredients?.length ? { ingredients: s.ingredients } : {}),
            ...(s.scene ? { scene: s.scene } : {}),
            ...(s.visualCue ? { visualCue: s.visualCue } : {}),
            ...(s.tip ? { tip: s.tip } : {}),
            ...(s.durationMinutes !== undefined ? { durationMinutes: s.durationMinutes } : {}),
            ...(s.durationSeconds !== undefined ? { durationSeconds: s.durationSeconds } : {}),
            ...(s.track ? { track: s.track } : {}),
            ...(s.kind ? { kind: s.kind } : {}),
            ...(s.parallelWith?.length ? { parallelWith: s.parallelWith } : {}),
            ...(s.dependsOn?.length ? { dependsOn: s.dependsOn } : {}),
            ...(s.timerLabel ? { timerLabel: s.timerLabel } : {}),
            ...(s.autoStartTimer !== undefined ? { autoStartTimer: s.autoStartTimer } : {}),
            ...(s.heat ? { heat: s.heat } : {}),
            ...(s.temperatureC !== undefined ? { temperatureC: s.temperatureC } : {}),
            ...(s.rounds !== undefined ? { rounds: s.rounds } : {}),
            ...(s.roundLabel ? { roundLabel: s.roundLabel } : {}),
            ...(s.smartExtendSeconds !== undefined ? { smartExtendSeconds: s.smartExtendSeconds } : {}),
            ...(s.reminders?.length ? { reminders: s.reminders } : {}),
          })),
          existingGroups: groupRecords.map((g) => g.data),
        });
        const nextGroup: ShoppingGroup = { ...created, updatedAt: now, deletedAt: null };
        await repo.put("shopping_group", shoppingGroupSchema, nextGroup, {
          baseVersion: existingGroup?.version ?? 0,
          updatedAt: now,
        });
        return {
          group: nextGroup,
          itemCount: nextGroup.items.length,
          estimatedTotalCop: calculateGroupTotalCop(nextGroup, bookEntries),
        };
      }

      const targetId = args.groupId ?? args.id;
      const target =
        (targetId ? groupRecords.find((g) => g.data.id === targetId)?.data : undefined) ??
        (args.name
          ? groupRecords.find((g) => g.data.name.toLowerCase() === args.name!.toLowerCase())?.data
          : undefined);
      if (!target) throw new Error("SHOPPING_GROUP_NOT_FOUND");

      const lists = await repo.list("shopping_list", shoppingListSchema);
      const existing = lists[0];
      const before = existing?.data.items ?? [];
      const excludePantryStaples = !args.includePantryStaples;
      const skippedPantryNames = excludePantryStaples
        ? target.items.filter((it) => it.pantryStaple).map((it) => it.name)
        : [];
      const merged = mergeGroupsIntoShoppingList(before, [target], bookEntries, {
        scale: args.scale,
        excludeNames: args.excludeNames,
        excludePantryStaples,
      });
      const nextList: ShoppingListState = {
        ...(existing?.data ?? { id: activeId }),
        items: merged,
        updatedAt: now,
        deletedAt: null,
      };
      await repo.put("shopping_list", shoppingListSchema, nextList, {
        baseVersion: existing?.version ?? 0,
        updatedAt: now,
      });
      return {
        appliedGroup: target.name,
        addedCount: Math.max(0, merged.length - before.length),
        totalItems: merged.length,
        skippedPantryNames,
      };
    },
  },
];
