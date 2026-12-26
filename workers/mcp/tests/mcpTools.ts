import { expect } from 'vitest';
type Call = (method:string, params?:Record<string,unknown>) => Promise<{
  status:number;json:{result?:Record<string,unknown>}
}>;
export async function verifyTools(callMcp:Call) {
    const init = await callMcp("initialize", { protocolVersion: "2025-11-25" });
    expect(init.status).toBe(200);
    expect(init.json.result?.protocolVersion).toBe("2025-11-25");
    expect((init.json.result?.capabilities as { tools?: { listChanged?: boolean } })?.tools?.listChanged).toBe(true);
    expect((init.json.result?.serverInfo as { version?: string })?.version).toMatch(/^1\.2\.0-[0-9a-f]{8}$/);

    const listedTools = await callMcp("tools/list");
    const toolsList = listedTools.json.result?.tools as Array<{ name: string; inputSchema: { properties?: Record<string, unknown> } }>;
    expect(toolsList.length).toBe(30);
    expect(toolsList.some((t) => t.name === "laifos_thought_get")).toBe(true);
    expect(toolsList.some((t) => t.name === "laifos_training_warmup")).toBe(true);
    const mutateTool = toolsList.find((t) => t.name === "laifos_training_mutate")!;
    expect(mutateTool.inputSchema.properties?.globalWarmup).toBeDefined();
    expect(mutateTool.inputSchema.properties?.warmupSteps).toBeDefined();
    expect(mutateTool.inputSchema.properties?.steps).toBeDefined();
    expect(mutateTool.inputSchema.properties?.action).toBeDefined();

    const createPlan = await callMcp("tools/call", {
      name: "laifos_plan_upsert",
      arguments: {
        title: "Plan semanal",
        stages: [{ title: "Inicio", steps: [{ text: "Paso uno" }] }],
      },
    });
    const createdPlan = (createPlan.json.result?.structuredContent as {
      created: { id: string; stages: Array<{ steps: Array<{ id: string }> }> };
    }).created;
    const stepId = createdPlan.stages[0]!.steps[0]!.id;
    const toggledStep = await callMcp("tools/call", {
      name: "laifos_plan_step_toggle",
      arguments: { planId: createdPlan.id, stepId, done: true },
    });
    expect((toggledStep.json.result?.structuredContent as { done: boolean }).done).toBe(true);

    const createdThought = await callMcp("tools/call", {
      name: "laifos_thought_upsert",
      arguments: { title: "Ancla calma", body: "Respira lento antes de decidir.", pinned: true, topics: ["calma"] },
    });
    const thoughtCreated = (createdThought.json.result?.structuredContent as { created: { id: string; pinned: boolean } }).created;
    expect(thoughtCreated.pinned).toBe(true);

    // Add postscript, mark helpful, read full thought, search by postscript, unpin and verify
    await callMcp("tools/call", {
      name: "laifos_thought_postscript",
      arguments: { id: thoughtCreated.id, text: "Me ayudó tras la reunión difícil." },
    });
    await callMcp("tools/call", {
      name: "laifos_thought_upsert",
      arguments: { id: thoughtCreated.id, markHelpful: true, pinned: false },
    });
    const fetchedThought = await callMcp("tools/call", {
      name: "laifos_thought_get",
      arguments: { id: thoughtCreated.id },
    });
    const fullThought = (fetchedThought.json.result?.structuredContent as {
      thought: { pinned: boolean; helpfulCount?: number; postscripts?: Array<{ text: string }> };
    }).thought;
    expect(fullThought.pinned).toBe(false);
    expect(fullThought.helpfulCount).toBe(1);
    expect(fullThought.postscripts?.[0]?.text).toContain("reunión difícil");

    const searchedThoughts = await callMcp("tools/call", {
      name: "laifos_thoughts_list",
      arguments: { query: "reunión difícil" },
    });
    expect((searchedThoughts.json.result?.structuredContent as { count: number }).count).toBe(1);

    const thoughtGlobalSearch = await callMcp("tools/call", {
      name: "laifos_search",
      arguments: { query: "reunión difícil" },
    });
    expect(
      (thoughtGlobalSearch.json.result?.structuredContent as { results: Array<{ type: string; id: string }> }).results.some(
        (r) => r.type === "thought" && r.id === thoughtCreated.id,
      ),
    ).toBe(true);

    // Re-pin so downstream assertions expecting a pinned thought stay unaffected
    await callMcp("tools/call", {
      name: "laifos_thought_upsert",
      arguments: { id: thoughtCreated.id, pinned: true },
    });

    const mutatedShop = await callMcp("tools/call", {
      name: "laifos_shopping_mutate",
      arguments: {
        addItems: [
          {
            name: "Leche deslactosada",
            quantity: 2,
            unit: "l",
            aisle: "lacteos",
            store: "exito",
            estimatedPriceCop: 6392,
            listPriceCop: 7990,
            plu: "102030",
            priceSource: "web",
          },
        ],
      },
    });
    const mutatedContent = mutatedShop.json.result?.structuredContent as {
      totalItems: number;
      items: Array<{ id: string; priceSource: string; plu?: string }>;
    };
    expect(mutatedContent.totalItems).toBe(1);
    expect(mutatedContent.items[0]?.priceSource).toBe("web");
    expect(mutatedContent.items[0]?.plu).toBe("102030");

    // Confirm shelf price via MCP and verify PriceBook preserves confirmedStorePriceCop against web upsert
    await callMcp("tools/call", {
      name: "laifos_shopping_mutate",
      arguments: {
        confirmPrices: [{ itemId: mutatedContent.items[0]!.id, confirmedPriceCop: 6200 }],
      },
    });
    await callMcp("tools/call", {
      name: "laifos_price_book",
      arguments: {
        action: "upsert",
        items: [{ name: "Leche deslactosada", store: "exito", onlinePriceCop: 6900, plu: "102030" }],
      },
    });
    const bookCheck = await callMcp("tools/call", {
      name: "laifos_price_book",
      arguments: { query: "deslactosada" },
    });
    const bookItem = (
      bookCheck.json.result?.structuredContent as {
        items: Array<{ confirmedStorePriceCop?: number; onlinePriceCop?: number }>;
      }
    ).items[0];
    expect(bookItem?.confirmedStorePriceCop).toBe(6200);
    expect(bookItem?.onlinePriceCop).toBe(6900);

    // Upsert recipe with steps, save from current list, and apply with excludeNames
    const upsertedRecipe = await callMcp("tools/call", {
      name: "laifos_shopping_groups",
      arguments: {
        action: "upsert",
        name: "Pasta Alfredo",
        kind: "recipe",
        servings: 2,
        prepMinutes: 25,
        items: [
          { name: "Pasta fettuccine", quantity: 1, unit: "paq", aisle: "despensa", estimatedPriceCop: 5400 },
          { name: "Sal", quantity: 1, unit: "und", aisle: "despensa", estimatedPriceCop: 1500 },
        ],
        steps: [{ text: "Cocina la pasta al dente.", durationMinutes: 10 }],
      },
    });
    const recipeId = (
      upsertedRecipe.json.result?.structuredContent as { group: { id: string; steps: unknown[] } }
    ).group.id;
    expect(
      (upsertedRecipe.json.result?.structuredContent as { group: { steps: unknown[] } }).group.steps,
    ).toHaveLength(1);

    const appliedRecipe = await callMcp("tools/call", {
      name: "laifos_shopping_groups",
      arguments: { action: "apply_to_list", groupId: recipeId, excludeNames: ["Sal"], scale: 2 },
    });
    expect((appliedRecipe.json.result?.structuredContent as { addedCount: number }).addedCount).toBe(1);

    const savedFromList = await callMcp("tools/call", {
      name: "laifos_shopping_groups",
      arguments: { action: "save_from_current_list", name: "Mi mercado base" },
    });
    expect((savedFromList.json.result?.structuredContent as { itemCount: number }).itemCount).toBe(2);

    const compared = await callMcp("tools/call", {
      name: "laifos_shopping_compare",
      arguments: {
        candidates: [
          { name: "Avena 500g", priceCop: 5000, quantity: 500, unit: "g" },
          { name: "Avena 1kg", priceCop: 8000, quantity: 1, unit: "kg" },
        ],
      },
    });
    expect((compared.json.result?.structuredContent as { verdictTone: string }).verdictTone).toBe("clear_winner");

}
