import { decryptPayload, encryptPayload, randomBytes, sha256, toBase64Url, utf8Decode, utf8Encode } from "@laifos/crypto";
import { buildRecordAad, habitSchema } from "@laifos/core";
import { describe, expect, it } from "vitest";


import { createTestHarness, OWNER_VAULT_ID, OTHER_VAULT_ID } from "./mcpHarness.ts";
import { verifyTools } from "./mcpTools.ts";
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
    await verifyTools(callMcp);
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
    const logId = (logHabit.json.result?.structuredContent as { log: { id: string } }).log.id;
    const edit = await callMcp("tools/call", {
      name: "laifos_habit_log",
      arguments: { habitId, action: "edit", logId, newDate: "2024-01-01", leafType: "minimal", note: "Test" },
    });
    expect(edit.json.result?.structuredContent).toMatchObject({
      log: { id: logId, date: "2024-01-01", leafType: "minimal", note: "Test" },
    });
    const garden = await callMcp("tools/call", { name: "laifos_habits_list", arguments: {} });
    expect(garden.json.result?.structuredContent).toMatchObject({
      habits: expect.arrayContaining([expect.objectContaining({
        id: habitId, stage: "Brote", maturedCount: 0,
        logs: [expect.objectContaining({ id: logId, date: "2024-01-01" })],
      })]),
    });
    const remove = await callMcp("tools/call", {
      name: "laifos_habit_log", arguments: { habitId, action: "delete", date: "2024-01-01" },
    });
    expect(remove.json.result?.structuredContent).toMatchObject({ total: 0 });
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
