import { readFileSync, readdirSync } from "node:fs";
import { DEFAULT_KDF_PARAMS, createSalt, deriveDelegatedDataKeyBytes, deriveMasterKey, deriveSubkeys, fromBase64Url, randomBytes, toBase64Url } from "@laifos/crypto";

import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { afterAll } from "vitest";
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

export { createTestHarness, OWNER_VAULT_ID, OTHER_VAULT_ID };
