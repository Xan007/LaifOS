import { expect } from 'vitest';
type Call = (method:string, params?:Record<string,unknown>) => Promise<{
  status:number;json:{result?:Record<string,unknown>}
}>;
export async function verifyTools(callMcp:Call) {
    const init = await callMcp("initialize", { protocolVersion: "2025-11-25" });
    expect(init.status).toBe(200);
    expect(init.json.result?.protocolVersion).toBe("2025-11-25");
    expect((init.json.result?.capabilities as { tools?: { listChanged?: boolean } })?.tools?.listChanged).toBe(false);
    expect((init.json.result?.serverInfo as { name?: string; version?: string })?.name).toBe("laifos_mcp");
    expect((init.json.result?.serverInfo as { version?: string })?.version).toMatch(/^1\.2\.0-[0-9a-f]{8}$/);

    const listedTools = await callMcp("tools/list");
    const toolsList = listedTools.json.result?.tools as Array<{ name: string; inputSchema: { properties?: Record<string, unknown> } }>;
    expect(toolsList.find(t => t.name === "laifos_university_get")).toMatchObject({ annotations: { readOnlyHint: true } });
    expect(toolsList.find(t => t.name === "laifos_todo_create")).toMatchObject({ annotations: { readOnlyHint: false } });
    const invalid = await callMcp("tools/call", { name: "laifos_university_get", arguments: { day: 7 } });
    expect(invalid.json.result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining("day") }] });
    expect(toolsList.length).toBe(40);
    expect(toolsList.find(t => t.name === "laifos_cook_animation")).toMatchObject({ annotations: { readOnlyHint: true } });
    const animate = async (args: Record<string, unknown>) => (await callMcp("tools/call", {
      name: "laifos_cook_animation", arguments: args,
    })).json.result;
    const guide = (await animate({}))?.structuredContent as { examples: unknown[] };
    expect(guide.examples.length).toBeGreaterThan(1);
    for (const scene of guide.examples) {
      expect(await animate({ scene })).toMatchObject({ structuredContent: { valid: true, scene } });
    }
    expect(await animate({ scene: { action: "custom" } })).toMatchObject({ isError: true });
    const date = "2026-02-12";
    const morning = async (args?: Record<string, unknown>) => (await callMcp("tools/call", {
      name: args ? "laifos_morning_update" : "laifos_morning_get", arguments: { date, ...args },
    })).json.result;
    expect(await morning()).toMatchObject({ structuredContent: { version: 0, status: "unshared" } });
    expect(await morning({ action: "prepare", version: 0, steps: ["Agua"] })).toMatchObject({ isError: true });
    expect(await morning({ action: "prepare", version: 0, note: "Hola", steps: ["Agua", "Luz"] }))
      .toMatchObject({ structuredContent: { version: 1, note: "Hola" } });
    expect(await morning({ action: "done", version: 1 })).toMatchObject({ structuredContent: { status: "in_progress" } });
    expect(await morning({ action: "done", version: 1 })).toMatchObject({ isError: true });
    expect(await morning({ action: "skip", version: 2 })).toMatchObject({ structuredContent: { status: "completed" } });
    const prepareWeek = (messages: string[]) => callMcp("tools/call", {
      name: "laifos_morning_week", arguments: { date: "2026-02-28", messages },
    });
    const messages = ["Agua", "Luz", "Pies", "Ventana", "Estirar", "Ojos", "Hombros"];
    expect((await prepareWeek(messages.slice(1))).json.result).toMatchObject({ isError: true });
    expect((await prepareWeek(messages)).json.result).toMatchObject({
      structuredContent: { prepared: expect.arrayContaining(["2026-02-28", "2026-03-06"]), preserved: [] },
    });
    expect((await prepareWeek(messages)).json.result).toMatchObject({ structuredContent: { prepared: [] } });
    expect(toolsList.some((t) => t.name === "laifos_cook_live")).toBe(true);
    expect(toolsList.some((t) => t.name === "laifos_university_get")).toBe(true);
    expect(toolsList.some((t) => t.name === "laifos_university_upsert")).toBe(true);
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
            planId: createdPlan.id,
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
    expect(mutatedContent.items[0]).toMatchObject({ planId: createdPlan.id });
    expect(mutatedContent.items[0]?.priceSource).toBe("web");
    expect(mutatedContent.items[0]?.plu).toBe("102030");

    // Confirm shelf price via MCP and verify PriceBook preserves confirmedStorePriceCop against web upsert
    await callMcp("tools/call", {
      name: "laifos_shopping_mutate",
      arguments: {
        confirmPrices: [{ itemId: mutatedContent.items[0]!.id, confirmedPriceCop: 6200 }],
      },
    });
    // Adding the same item again via MCP merges quantity instead of duplicating, and infers aisle for new items
    const mergedShop = await callMcp("tools/call", {
      name: "laifos_shopping_mutate",
      arguments: {
        addItems: [
          { name: "Leche deslactosada", quantity: 1, unit: "l", store: "exito" },
          { name: "Lentejas", quantity: 500, unit: "g", estimatedPriceCop: 3500 },
        ],
      },
    });
    const mergedContent = mergedShop.json.result?.structuredContent as {
      totalItems: number;
      summary: { estimatedTotalCop: number };
      items: Array<{ id: string; name: string; quantity: number; aisle: string }>;
    };
    expect(mergedContent.totalItems).toBe(2);
    expect(mergedContent.items.find((x) => x.name === "Leche deslactosada")?.quantity).toBe(3);
    const lentilsItem = mergedContent.items.find((x) => x.name === "Lentejas");
    expect(lentilsItem?.aisle).toBe("despensa");
    // 3 * 6200 (Leche) + 3500 (500 g Lentejas package price, NOT 500 * 3500!) = 22100
    expect(mergedContent.summary.estimatedTotalCop).toBe(22100);

    // Clean up extra Lentejas so downstream assertions match exact expected counts
    await callMcp("tools/call", {
      name: "laifos_shopping_mutate",
      arguments: { removeItemIds: [lentilsItem!.id] },
    });

    const shopGet = await callMcp("tools/call", {
      name: "laifos_shopping_get",
      arguments: {},
    });
    expect(
      (shopGet.json.result?.structuredContent as { summary: { estimatedTotalCop: number } }).summary.estimatedTotalCop,
    ).toBe(18600);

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
        items: Array<{ confirmedStorePriceCop?: number; onlinePriceCop?: number; effectivePriceCop?: number }>;
      }
    ).items[0];
    expect(bookItem?.confirmedStorePriceCop).toBe(6200);
    expect(bookItem?.onlinePriceCop).toBe(6900);
    expect(bookItem?.effectivePriceCop).toBe(6200);

    // Upsert recipe with rich Cook Mode steps (title, visualCue, ingredients), save from current list, and apply by name fallback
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
        steps: [
          {
            title: "Cocer pasta",
            text: "Cocina la pasta al dente.",
            scene: { action: "boil", food: "pasta", pace: "gentle" },
            visualCue: "Blanda por fuera y firme al centro",
            ingredients: ["1 paq Pasta fettuccine"],
            durationMinutes: 10,
          },
        ],
      },
    });
    const recipeGroup = (
      upsertedRecipe.json.result?.structuredContent as {
        group: { id: string; steps: Array<{ id: string; visualCue?: string; title?: string }> };
      }
    ).group;
    expect(recipeGroup.steps).toHaveLength(1);
    expect(recipeGroup.steps[0]).toMatchObject({ scene: { action: "boil", food: "pasta", pace: "gentle" } });
    expect(recipeGroup.steps[0]?.visualCue).toBe("Blanda por fuera y firme al centro");
    const changeDrawing = async (action: string, args: Record<string, unknown>) =>
      (await callMcp("tools/call", { name: "laifos_shopping_groups",
        arguments: { action, groupId: recipeGroup.id, ...args } })).json.result;
    const recipeStepId = recipeGroup.steps[0]!.id;
    const scene = guide.examples[0];
    expect(await changeDrawing("clear_scene", {})).toMatchObject({ isError: true });
    expect(await changeDrawing("set_scene", { stepId: recipeStepId, scene })).toMatchObject({
      structuredContent: { group: { steps: [{ scene, durationMinutes: 10 }] } },
    });
    const clean = await changeDrawing("clear_scene", { stepId: recipeStepId });
    expect(clean).toMatchObject({ structuredContent: { group: { steps: [{ text: "Cocina la pasta al dente." }] } } });
    expect(clean?.structuredContent).not.toHaveProperty("group.steps.0.scene");
    expect(await changeDrawing("clear_scene", { allSteps: true })).toMatchObject({
      structuredContent: { group: { steps: [{ durationMinutes: 10 }] } },
    });

    const appliedRecipe = await callMcp("tools/call", {
      name: "laifos_shopping_groups",
      arguments: { action: "apply_to_list", name: "Pasta Alfredo", excludeNames: ["Sal"], scale: 2 },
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

    // Verify course-linked tareas, todo timing, plan reset, multiple stages/countdowns, and term via MCP
    const createdTask = await callMcp("tools/call", {
      name: "laifos_todo_create",
      arguments: {
        text: "Taller de recursión",
        bucket: "week",
        course: "Lenguaje de Programación",
        timing: { until: "2027-02-20" },
      },
    });
    const taskId = (createdTask.json.result?.structuredContent as { created: { id: string; course: string } }).created.id;
    const onlyTasks = await callMcp("tools/call", {
      name: "laifos_todos_list",
      arguments: { onlyTasks: true, course: "Programación" },
    });
    expect((onlyTasks.json.result?.structuredContent as { count: number }).count).toBe(1);

    await callMcp("tools/call", {
      name: "laifos_todo_update",
      arguments: { id: taskId, timing: { until: "2027-02-25" } },
    });

    await callMcp("tools/call", {
      name: "laifos_plan_upsert",
      arguments: { id: createdPlan.id, reset: true },
    });
    const plansAfterReset = await callMcp("tools/call", { name: "laifos_plans_list", arguments: {} });
    const resetPlan = (plansAfterReset.json.result?.structuredContent as {
      plans: Array<{ id: string; stages: Array<{ steps: Array<{ done: boolean }> }> }>;
    }).plans.find((p) => p.id === createdPlan.id);
    expect(resetPlan?.stages[0]?.steps[0]?.done).toBe(false);

    await callMcp("tools/call", {
      name: "laifos_university_upsert",
      arguments: {
        action: "set_term",
        start: "2027-02-08",
        end: "2027-05-28",
        periods: [{ start: "2027-02-08", end: "2027-05-28" }],
      },
    });
    await callMcp("tools/call", {
      name: "laifos_university_upsert",
      arguments: {
        action: "set_stage",
        title: "Llega paquete",
        start: "2027-01-01",
        end: "2027-01-12",
        kind: "countdown",
        visual: "orb",
        colorHue: 235,
      },
    });
    const uniGet = await callMcp("tools/call", { name: "laifos_university_get", arguments: {} });
    const uniData = uniGet.json.result?.structuredContent as {
      term: { start: string };
      stages: Array<{ title: string; kind: string; visual: string }>;
      tasks: Array<{ id: string; course: string }>;
    };
    expect(uniData.term.start).toBe("2027-02-08");
    expect(uniData.stages[0]).toMatchObject({ title: "Llega paquete", kind: "countdown", visual: "orb" });
    expect(uniData.tasks[0]).toMatchObject({ id: taskId, course: "Lenguaje de Programación" });

    // Clean up task so downstream today assertions stay focused
    await callMcp("tools/call", { name: "laifos_todo_update", arguments: { id: taskId, delete: true } });

    // Parallel recipe + 1:1 live Cook Mode control via laifos_cook_live
    const parallelRecipe = await callMcp("tools/call", {
      name: "laifos_shopping_groups",
      arguments: {
        action: "upsert",
        name: "Pasta paralela",
        kind: "recipe",
        servings: 2,
        tracks: [
          { id: "olla", label: "Olla", color: "sky" },
          { id: "sarten", label: "Sartén", color: "amber" },
        ],
        items: [
          { name: "Pasta", quantity: 250, unit: "g" },
          { name: "Tomate", quantity: 3, unit: "und" },
        ],
        steps: [
          {
            id: "boil-w",
            title: "Hervir agua",
            text: "Pon agua a hervir",
            track: "olla",
            kind: "passive",
            durationMinutes: 6,
            parallelWith: ["sauce-1"],
            reminders: [{ beforeEndSeconds: 60, message: "Ya casi hierve", speak: true }],
          },
          {
            id: "sauce-1",
            title: "Salsa rápida",
            text: "Sofríe ajo y tomate",
            track: "sarten",
            kind: "active",
            durationSeconds: 180,
          },
          {
            id: "cook-p",
            title: "Echar pasta",
            text: "Cocina pasta al dente",
            track: "olla",
            dependsOn: ["boil-w"],
            durationMinutes: 9,
          },
        ],
      },
    });
    const parallelGroupId = (parallelRecipe.json.result?.structuredContent as { group: { id: string } }).group.id;

    const cookStart = await callMcp("tools/call", {
      name: "laifos_cook_live",
      arguments: {
        action: "start",
        groupId: parallelGroupId,
        startTimers: [
          {
            id: "t-agua",
            label: "Agua pasta",
            seconds: 360,
            stepId: "boil-w",
            track: "olla",
            reminders: [{ atSeconds: 180, message: "Revisa el agua", speak: true }],
          },
        ],
        pushMessages: [{ text: "Arrancamos: mientras hierve el agua vamos con el sofrito", tone: "tip", speak: true }],
        setVoiceEnabled: true,
      },
    });
    const startedCook = cookStart.json.result?.structuredContent as {
      started: boolean;
      tracks: Array<{ id: string }>;
      timers: Array<{ id: string; remainingSeconds: number; pendingReminders: Array<{ message: string }> }>;
      unreadMessages: Array<{ text: string }>;
    };
    expect(startedCook.started).toBe(true);
    expect(startedCook.tracks.map((t) => t.id)).toEqual(["olla", "sarten"]);
    expect(startedCook.timers[0]?.id).toBe("t-agua");
    expect(startedCook.timers[0]?.remainingSeconds).toBeGreaterThan(350);
    expect(startedCook.timers[0]?.pendingReminders[0]?.message).toBe("Revisa el agua");
    expect(startedCook.unreadMessages[0]?.text).toContain("Arrancamos");

    const cookUpdate = await callMcp("tools/call", {
      name: "laifos_cook_live",
      arguments: {
        action: "update",
        completeStepIds: ["sauce-1"],
        extendTimers: [{ label: "Agua pasta", deltaSeconds: 60 }],
        pushMessages: [{ text: "Baja el fuego a medio", tone: "warning", speak: true }],
        patchSteps: [{ id: "cook-p", scene: { action: "mix", food: "pasta", hand: "left",
          then: [{ action: "custom", seconds: 3, layers: [{ object: "spoon", frames: [{ x: 20, y: 50 }, { x: 80, y: 50 }] }] }] }, tip: "Guarda media taza del agua de cocción" }],
      },
    });
    const updatedCook = cookUpdate.json.result?.structuredContent as {
      updated: boolean;
      steps: Array<{ id: string; completed: boolean }>;
      timers: Array<{ label: string; remainingSeconds: number }>;
      unreadMessages: Array<{ text: string }>;
    };
    expect(updatedCook.updated).toBe(true);
    expect(updatedCook.steps.find(s => s.id === "cook-p")).toMatchObject({ scene: { action: "mix", food: "pasta", hand: "left",
          then: [{ action: "custom", seconds: 3, layers: [{ object: "spoon", frames: [{ x: 20, y: 50 }, { x: 80, y: 50 }] }] }] } });
    expect(updatedCook.steps.find((s) => s.id === "sauce-1")?.completed).toBe(true);
    expect(updatedCook.timers[0]?.remainingSeconds).toBeGreaterThan(400);
    expect(updatedCook.unreadMessages).toHaveLength(2);

    const cleared = await callMcp("tools/call", { name: "laifos_cook_live", arguments: {
      action: "update", patchSteps: [{ id: "cook-p", clearScene: true }],
    } });
    const result = cleared.json.result?.structuredContent as { steps: { id: string; scene?: unknown }[]; timers: unknown[] };
    expect(result.steps.find(s => s.id === "cook-p")).toMatchObject({ tip: "Guarda media taza del agua de cocción" });
    expect(result.steps.find(s => s.id === "cook-p")?.scene).toBeUndefined();
    expect(result.timers.length).toBeGreaterThan(0);
    const cookGet = await callMcp("tools/call", { name: "laifos_cook_live", arguments: { action: "get" } });
    expect((cookGet.json.result?.structuredContent as { active: boolean }).active).toBe(true);

    await callMcp("tools/call", { name: "laifos_cook_live", arguments: { action: "finish" } });
    const cookAfterFinish = await callMcp("tools/call", { name: "laifos_cook_live", arguments: { action: "get" } });
    expect((cookAfterFinish.json.result?.structuredContent as { active: boolean }).active).toBe(false);

    // Rich recipe metadata, pantryStaple exclusion, live swaps & calibration finish
    const richRecipe = await callMcp("tools/call", {
      name: "laifos_shopping_groups",
      arguments: {
        action: "upsert",
        name: "Pollo rápido",
        kind: "recipe",
        servings: 2,
        prepMinutes: 15,
        effort: "heavy_day",
        mealType: "dinner",
        onePan: true,
        equipment: ["Sartén con tapa"],
        items: [
          { id: "p1", name: "Pollo", quantity: 1, unit: "paq", recipeQuantity: 300, recipeUnit: "g" },
          { id: "s1", name: "Sal", quantity: 1, unit: "und", pantryStaple: true },
        ],
        steps: [
          {
            id: "cook-chicken",
            title: "Cocinar pollo",
            text: "Dora {{p1}} tapado.",
            durationMinutes: 6,
            ingredientRefs: [{ ingredientId: "p1" }],
            troubleshooting: [{ issue: "Se pega", fix: "Agrega 2 cdas de agua" }],
          },
        ],
      },
    });
    const richId = (richRecipe.json.result?.structuredContent as { group: { id: string } }).group.id;

    const filtered = await callMcp("tools/call", {
      name: "laifos_shopping_groups",
      arguments: { action: "list", effort: "heavy_day", onePan: true },
    });
    const filteredGroups = (filtered.json.result?.structuredContent as { groups: Array<{ id: string }> }).groups;
    expect(filteredGroups.some((g) => g.id === richId)).toBe(true);

    const applied = await callMcp("tools/call", {
      name: "laifos_shopping_groups",
      arguments: { action: "apply_to_list", groupId: richId },
    });
    expect((applied.json.result?.structuredContent as { skippedPantryNames: string[] }).skippedPantryNames).toEqual(["Sal"]);

    await callMcp("tools/call", {
      name: "laifos_cook_live",
      arguments: {
        action: "start",
        groupId: richId,
        startTimers: [{ id: "t-pollo", label: "Pollo", seconds: 360, stepId: "cook-chicken" }],
      },
    });
    await callMcp("tools/call", {
      name: "laifos_cook_live",
      arguments: {
        action: "update",
        applySwaps: [{ originalName: "Pollo", replacementName: "Pavo" }],
        extendTimers: [{ timerId: "t-pollo", deltaSeconds: 120 }],
      },
    });
    const finishRes = await callMcp("tools/call", {
      name: "laifos_cook_live",
      arguments: { action: "finish", actualServings: 2, note: "Quedó perfecto" },
    });
    const finishData = finishRes.json.result?.structuredContent as { finished: boolean; calibrationSuggestions: Array<{ stepId: string }> };
    expect(finishData.finished).toBe(true);
    expect(finishData.calibrationSuggestions[0]?.stepId).toBe("cook-chicken");
}
