import { readFileSync, readdirSync } from "node:fs";
import {
  DEFAULT_KDF_PARAMS,
  createSalt,
  decryptPayload,
  deriveDelegatedDataKeyBytes,
  deriveMasterKey,
  deriveSubkeys,
  encryptPayload,
  fromBase64Url,
  randomBytes,
  sha256,
  toBase64Url,
  utf8Decode,
  utf8Encode,
} from "@laifos/crypto";
import { buildRecordAad, habitSchema } from "@laifos/core";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { afterAll, describe, expect, it } from "vitest";
import { createMcpApp } from "../src/app.ts";
import { hashOpaqueId } from "../src/security/split-key.ts";
import type { Env } from "../src/types.ts";

const FAST_KDF = { ...DEFAULT_KDF_PARAMS, memorySize: 1024, iterations: 1, parallelism: 1 };
const OWNER_VAULT_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_VAULT_ID = "22222222-2222-4222-8222-222222222222";

let runtime: Miniflare | undefined;
let dbCounter = 0;

afterAll(async () => {
  await runtime?.dispose();
});

async function hashVerifierPbkdf2(authVerifierB64: string, serverSaltB64: string): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    fromBase64Url(authVerifierB64),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: fromBase64Url(serverSaltB64), iterations: 100_000 },
    keyMaterial,
    256,
  );
  return toBase64Url(new Uint8Array(derived));
}

async function createTestHarness() {
  runtime ??= new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: "export default {fetch(){return new Response()}}",
      d1Databases: ["DB0", "DB1", "DB2", "DB3"],
      r2Buckets: ["BLOBS"],
      compatibilityDate: "2025-05-01",
    }),
  );
  const bindings = await runtime.getBindings<{ BLOBS: R2Bucket } & Record<string, D1Database>>();
  const db = bindings[`DB${dbCounter++}`];
  const migrationsDir = new URL("../../api/migrations/", import.meta.url);
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    const sql = readFileSync(new URL(file, migrationsDir), "utf8").replace(/^--.*$/gm, "");
    const stmts = sql.split(";").map((s) => s.trim()).filter(Boolean);
    await db.batch(stmts.map((s) => db.prepare(s)));
  }

  const env: Env = {
    DB: db,
    BLOBS: bindings.BLOBS,
    MCP_OWNER_VAULT_ID: OWNER_VAULT_ID,
    MCP_KEK_SECRET: toBase64Url(randomBytes(32)),
    SERVER_ENC_KEY: toBase64Url(randomBytes(32)),
    PWA_ORIGIN: "https://laifos.pages.dev",
    ALLOWED_ORIGINS: "https://laifos.pages.dev",
    MCP_PUBLIC_URL: "https://laifos-mcp.example.workers.dev",
  };

  async function seedVault(vaultId: string, accountKey: string, password: string) {
    const salt = createSalt();
    const masterKey = await deriveMasterKey(password, salt, FAST_KDF);
    const { dataKeyBytes, authVerifier } = await deriveDelegatedDataKeyBytes(masterKey);
    const subkeys = await deriveSubkeys(masterKey);
    const serverSalt = toBase64Url(randomBytes(16));
    const authVerifierB64 = toBase64Url(authVerifier);
    const verifierHash = await hashVerifierPbkdf2(authVerifierB64, serverSalt);
    const now = new Date().toISOString();

    await db
      .prepare(
        "INSERT INTO vaults (vault_id, account_key, salt, kdf_params_json, sealed_box_public_key_json, auth_verifier_hash, server_salt, totp_enabled, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)",
      )
      .bind(
        vaultId,
        accountKey,
        toBase64Url(salt),
        JSON.stringify(FAST_KDF),
        JSON.stringify("dummy-pub-key"),
        verifierHash,
        serverSalt,
        now,
        now,
      )
      .run();

    const sessionToken = toBase64Url(randomBytes(32));
    await db
      .prepare(
        "INSERT INTO sessions (session_id, vault_id, device_id, device_label, scope, token_hash, expires_at, last_seen_at, created_at) VALUES (?, ?, ?, ?, 'full', ?, ?, ?, ?)",
      )
      .bind(
        crypto.randomUUID(),
        vaultId,
        "dev-1",
        "Test PC",
        await hashOpaqueId(sessionToken),
        new Date(Date.now() + 86_400_000).toISOString(),
        now,
        now,
      )
      .run();

    return {
      vaultId,
      accountKey,
      password,
      authVerifierB64,
      dataKeyB64: toBase64Url(dataKeyBytes),
      dataKey: subkeys.dataKey,
      sessionToken,
    };
  }

  return { app: createMcpApp(), env, db, seedVault };
}

describe("LaifOS Gemini MCP Worker", () => {
  it("completes RFC 9728/8414/7591 discovery, enforces Owner-Only Gate, runs Split-Key MCP tools, rotates tokens, and obeys Kill Switch", async () => {
    const { app, env, db, seedVault } = await createTestHarness();
    const owner = await seedVault(OWNER_VAULT_ID, "owner@laifos.test", "super-secret-master-key");
    const intruder = await seedVault(OTHER_VAULT_ID, "other@laifos.test", "other-user-password");

    // 1. Unauthenticated /mcp returns 401 with RFC 9728 WWW-Authenticate
    const unauth = await app.request("https://laifos-mcp.example.workers.dev/mcp", { method: "POST" }, env);
    expect(unauth.status).toBe(401);
    expect(unauth.headers.get("WWW-Authenticate")).toContain("/.well-known/oauth-protected-resource");

    // 2. OAuth metadata includes iss (RFC 9207) and S256
    const metaRes = await app.request("https://laifos-mcp.example.workers.dev/.well-known/oauth-authorization-server", {}, env);
    expect(metaRes.status).toBe(200);
    const meta = (await metaRes.json()) as { issuer: string; registration_endpoint: string; code_challenge_methods_supported: string[] };
    expect(meta.issuer).toBe("https://laifos-mcp.example.workers.dev");
    expect(meta.code_challenge_methods_supported).toContain("S256");

    // 3. DCR rejects non-Google redirect URIs
    const badDcr = await app.request(
      "https://laifos-mcp.example.workers.dev/oauth/register",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_name: "Evil", redirect_uris: ["https://evil.example/cb"] }),
      },
      env,
    );
    expect(badDcr.status).toBe(400);

    // 4. DCR accepts Google Gemini redirect URI
    const redirectUri = "https://oauth-redirect.googleusercontent.com/r/laifos-gemini";
    const dcrRes = await app.request(
      "https://laifos-mcp.example.workers.dev/oauth/register",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_name: "Google Gemini", redirect_uris: [redirectUri] }),
      },
      env,
    );
    expect(dcrRes.status).toBe(201);
    const { client_id: clientId } = (await dcrRes.json()) as { client_id: string };

    // 5. Authorize accepts Gemini's long (>2500 char) opaque state parameter
    const longState = "s".repeat(2600);
    const codeVerifier = toBase64Url(randomBytes(48));
    const codeChallenge = toBase64Url(await sha256(utf8Encode(codeVerifier)));

    const authUrl = new URL("https://laifos-mcp.example.workers.dev/oauth/authorize");
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("code_challenge", codeChallenge);
    authUrl.searchParams.set("code_challenge_method", "S256");
    authUrl.searchParams.set("state", longState);

    const authRes = await app.request(authUrl.toString(), {}, env);
    expect(authRes.status).toBe(302);
    const consentLocation = new URL(authRes.headers.get("Location")!);
    expect(consentLocation.origin).toBe("https://laifos.pages.dev");
    const requestId = consentLocation.searchParams.get("request_id")!;
    expect(requestId).toBeTruthy();

    // 6. Non-owner vault is strictly blocked with 403 OWNER_ONLY
    const intruderRes = await app.request(
      "https://laifos-mcp.example.workers.dev/oauth/approve",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          accountKey: intruder.accountKey,
          authVerifier: intruder.authVerifierB64,
          dataKeyB64: intruder.dataKeyB64,
        }),
      },
      env,
    );
    expect(intruderRes.status).toBe(403);

    // 7. Owner approves with master-derived authVerifier + delegated dataKey
    const approveRes = await app.request(
      "https://laifos-mcp.example.workers.dev/oauth/approve",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          accountKey: owner.accountKey,
          authVerifier: owner.authVerifierB64,
          dataKeyB64: owner.dataKeyB64,
        }),
      },
      env,
    );
    expect(approveRes.status).toBe(200);
    const { redirectUrl } = (await approveRes.json()) as { redirectUrl: string };
    const callback = new URL(redirectUrl);
    expect(callback.searchParams.get("state")).toBe(longState);
    expect(callback.searchParams.get("iss")).toBe("https://laifos-mcp.example.workers.dev");
    const code = callback.searchParams.get("code")!;
    expect(code.startsWith("lc1.")).toBe(true);

    // 8. Exchange code for access + refresh tokens using PKCE
    const tokenRes = await app.request(
      "https://laifos-mcp.example.workers.dev/oauth/token",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          code_verifier: codeVerifier,
          redirect_uri: redirectUri,
          client_id: clientId,
        }).toString(),
      },
      env,
    );
    expect(tokenRes.status).toBe(200);
    const tokens = (await tokenRes.json()) as { access_token: string; refresh_token: string };
    expect(tokens.access_token.startsWith("la1.")).toBe(true);
    expect(tokens.refresh_token.startsWith("lr1.")).toBe(true);

    // Verify Split-Key at rest: neither plaintext dataKey nor grant_secret appears in D1
    const grantRow = await db.prepare("SELECT wrapped_data_key_json FROM mcp_oauth_grants").first<{ wrapped_data_key_json: string }>();
    expect(grantRow?.wrapped_data_key_json).not.toContain(owner.dataKeyB64);
    expect(grantRow?.wrapped_data_key_json).not.toContain(tokens.access_token.split(".")[2]);

    // Seed an encrypted habit from the PWA side to verify cross-compatibility
    const habitId = crypto.randomUUID();
    const now = new Date().toISOString();
    const habit = habitSchema.parse({
      id: habitId,
      name: "Caminar 15 minutos",
      type: "positive",
      schedule: "free",
      pinnedToToday: true,
      paused: false,
      order: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    const habitEnv = await encryptPayload(owner.dataKey, utf8Encode(JSON.stringify(habit)), buildRecordAad("habit", habitId));
    await db
      .prepare(
        "INSERT INTO sync_records (vault_id, record_id, entity_type, version, server_seq, updated_at, deleted_at, envelope_json) VALUES (?, ?, 'habit', 1, 1, ?, NULL, ?)",
      )
      .bind(OWNER_VAULT_ID, habitId, now, JSON.stringify(habitEnv))
      .run();

    // 9. MCP initialize + tools/list + create todo + log habit + create journal + get today
    const callMcp = async (method: string, params?: Record<string, unknown>, token = tokens.access_token) => {
      const res = await app.request(
        "https://laifos-mcp.example.workers.dev/mcp",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        },
        env,
      );
      return { status: res.status, json: (await res.json()) as { result?: Record<string, unknown> } };
    };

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

    const addedBoundary = await callMcp("tools/call", {
      name: "laifos_base_upsert",
      arguments: { kind: "boundary", category: "self", text: "No trabajar después de las 8pm" },
    });
    expect((addedBoundary.json.result?.structuredContent as { created: { text: string } }).created.text).toContain("8pm");

    // Verify MCP routine creation & update with executionStyle 'circuit' + rounds sync
    const circuitRoutine = await callMcp("tools/call", {
      name: "laifos_training_mutate",
      arguments: {
        action: "create_routine",
        name: "Empuje Rotando",
        executionStyle: "circuit",
        rounds: 4,
        exercises: [
          { exerciseId: "ex-1", targetSets: 3, targetRepsOrSec: 12, restSeconds: 90 },
          { exerciseId: "ex-2", targetSets: 2, targetRepsOrSec: 10, restSeconds: 60 },
        ],
      },
    });
    const createdCircuit = (circuitRoutine.json.result?.structuredContent as {
      created: { id: string; executionStyle: string; exercises: Array<{ targetSets: number; targetRepsOrSec: number }> };
    }).created;
    expect(createdCircuit.executionStyle).toBe("circuit");
    expect(createdCircuit.exercises.map((e) => e.targetSets)).toEqual([4, 4]);
    expect(createdCircuit.exercises.map((e) => e.targetRepsOrSec)).toEqual([12, 10]);

    const globalSearch = await callMcp("tools/call", {
      name: "laifos_search",
      arguments: { query: "deslactosada" },
    });
    expect((globalSearch.json.result?.structuredContent as { count: number }).count).toBeGreaterThanOrEqual(1);

    const createTodo = await callMcp("tools/call", {
      name: "laifos_todo_create",
      arguments: { text: "Probar Gemini MCP en móvil", bucket: "today" },
    });
    expect(createTodo.status).toBe(200);
    const createdTodoId = ((createTodo.json.result?.structuredContent as { created: { id: string } }).created).id;

    // Verify PWA can decrypt the MCP-written todo using its own dataKey + AAD
    const storedTodo = await db
      .prepare("SELECT envelope_json FROM sync_records WHERE vault_id = ? AND record_id = ?")
      .bind(OWNER_VAULT_ID, createdTodoId)
      .first<{ envelope_json: string }>();
    const decryptedTodoBytes = await decryptPayload(
      owner.dataKey,
      JSON.parse(storedTodo!.envelope_json),
      buildRecordAad("todo_item", createdTodoId),
    );
    expect(JSON.parse(utf8Decode(decryptedTodoBytes)).text).toBe("Probar Gemini MCP en móvil");

    const logHabit = await callMcp("tools/call", {
      name: "laifos_habit_log",
      arguments: { habitId, kind: "positive", leafType: "full" },
    });
    expect(logHabit.status).toBe(200);

    const createJournal = await callMcp("tools/call", {
      name: "laifos_journal_create",
      arguments: { title: "Día de pruebas", text: "Todo funcionó limpio.", emotions: ["calma"] },
    });
    const entryId = (createJournal.json.result?.structuredContent as { id: string }).id;

    await callMcp("tools/call", {
      name: "laifos_journal_append",
      arguments: { id: entryId, text: "Segunda línea añadida desde Gemini." },
    });

    const today = await callMcp("tools/call", { name: "laifos_get_today", arguments: {} });
    const todayData = today.json.result?.structuredContent as {
      todos: { today: Array<{ text: string }> };
      habits: Array<{ name: string; todayPositive: number }>;
      recentJournal: Array<{ title: string }>;
    };
    expect(todayData.todos.today[0]?.text).toBe("Probar Gemini MCP en móvil");
    expect(todayData.habits[0]?.todayPositive).toBe(1);
    expect(todayData.recentJournal[0]?.title).toBe("Día de pruebas");

    // 10. Refresh token rotation
    const refreshRes = await app.request(
      "https://laifos-mcp.example.workers.dev/oauth/token",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: tokens.refresh_token,
        }).toString(),
      },
      env,
    );
    expect(refreshRes.status).toBe(200);
    const rotated = (await refreshRes.json()) as { access_token: string };

    // 11. Admin status + Kill Switch revokes access immediately
    const statusRes = await app.request(
      "https://laifos-mcp.example.workers.dev/admin/status",
      { headers: { Authorization: `Bearer ${owner.sessionToken}` } },
      env,
    );
    expect(statusRes.status).toBe(200);
    const statusJson = (await statusRes.json()) as { isOwner: boolean; grants: unknown[]; audit: unknown[] };
    expect(statusJson.isOwner).toBe(true);
    expect(statusJson.audit.length).toBeGreaterThanOrEqual(4);

    const revokeRes = await app.request(
      "https://laifos-mcp.example.workers.dev/admin/revoke",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${owner.sessionToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({}),
      },
      env,
    );
    expect(revokeRes.status).toBe(200);

    // Rotated access token now immediately fails with 401
    const afterKill = await callMcp("ping", {}, rotated.access_token);
    expect(afterKill.status).toBe(401);
  });
});
