import { generateTotpCode } from "@laifos/crypto";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { createTestEnv } from "./mock-env.ts";

const SAMPLE_VERIFIER = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const SAMPLE_SALT = "BBBBBBBBBBBBBBBBBBBBBB";
const SAMPLE_PUBKEY = "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAtestpubkey";

function jsonReq(path: string, method: string, body?: unknown, token?: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return new Request(`http://localhost${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("workers/api zero-knowledge backend", () => {
  it("handles register -> params -> login -> session revoke and never stores raw authVerifier", async () => {
    const app = createApp();
    const { env, db } = await createTestEnv();

    const vaultId = crypto.randomUUID();
    const regRes = await app.fetch(
      jsonReq("/api/v1/auth/register", "POST", {
        accountKey: "Me@LaifOS.Local",
        vaultId,
        salt: SAMPLE_SALT,
        kdfParams: { v: 1, alg: "argon2id", memorySize: 65536, iterations: 3, parallelism: 1 },
        sealedBoxPublicKey: SAMPLE_PUBKEY,
        authVerifier: SAMPLE_VERIFIER,
        deviceId: "pc-1",
        deviceLabel: "PC",
      }),
      env,
    );
    expect(regRes.status).toBe(201);
    const reg = (await regRes.json()) as { token: string; sessionId: string };
    expect(reg.token).toBeTruthy();

    // Ensure raw authVerifier is never stored in D1.
    const storedVault = await db.prepare("SELECT * FROM vaults WHERE vault_id=?").bind(vaultId).first();
    expect(storedVault).toBeTruthy();
    expect(storedVault?.auth_verifier_hash).not.toBe(SAMPLE_VERIFIER);
    expect(JSON.stringify(storedVault)).not.toContain(SAMPLE_VERIFIER);

    // Pre-login params lookup (case-insensitive).
    const paramsRes = await app.fetch(
      jsonReq("/api/v1/auth/params", "POST", { accountKey: "me@laifos.local" }),
      env,
    );
    expect(paramsRes.status).toBe(200);
    const params = await paramsRes.json<object>();
    expect(Object.keys(params).sort()).toEqual(["kdfParams","salt"]);

    // Login from a second device.
    const loginRes = await app.fetch(
      jsonReq("/api/v1/auth/login", "POST", {
        accountKey: "me@laifos.local",
        authVerifier: SAMPLE_VERIFIER,
        deviceId: "android-1",
        deviceLabel: "Android",
      }),
      env,
    );
    expect(loginRes.status).toBe(200);
    const login = (await loginRes.json()) as { token: string; sessionId: string };

    // List sessions and revoke the first one.
    const listRes = await app.fetch(
      jsonReq("/api/v1/auth/sessions", "GET", undefined, login.token),
      env,
    );
    expect(listRes.status).toBe(200);
    const list = (await listRes.json()) as { sessions: Array<{ sessionId: string }> };
    expect(list.sessions.length).toBe(2);

    const revokeRes = await app.fetch(
      jsonReq(`/api/v1/auth/sessions/${reg.sessionId}`, "DELETE", undefined, login.token),
      env,
    );
    expect(revokeRes.status).toBe(200);

    // Revoked token must now fail with 401.
    const deniedRes = await app.fetch(
      jsonReq("/api/v1/auth/sessions", "GET", undefined, reg.token),
      env,
    );
    expect(deniedRes.status).toBe(401);
  });

  it("enforces TOTP 2FA and single-use recovery codes", async () => {
    const app = createApp();
    const { env } = await createTestEnv();

    const regRes = await app.fetch(
      jsonReq("/api/v1/auth/register", "POST", {
        accountKey: "totp-user",
        vaultId: crypto.randomUUID(),
        salt: SAMPLE_SALT,
        kdfParams: { v: 1, alg: "argon2id", memorySize: 65536, iterations: 3, parallelism: 1 },
        sealedBoxPublicKey: SAMPLE_PUBKEY,
        authVerifier: SAMPLE_VERIFIER,
        deviceId: "pc-1",
        deviceLabel: "PC",
      }),
      env,
    );
    const { token } = (await regRes.json()) as { token: string };

    const setupRes = await app.fetch(
      jsonReq("/api/v1/auth/totp/setup", "POST", {}, token),
      env,
    );
    expect(setupRes.status).toBe(200);
    const setup = (await setupRes.json()) as { secret: string; otpauthUri: string };
    expect(setup.otpauthUri).toContain("otpauth://totp/");

    const code = await generateTotpCode(setup.secret);
    const verifyRes = await app.fetch(
      jsonReq("/api/v1/auth/totp/verify", "POST", { secret: setup.secret, code }, token),
      env,
    );
    expect(verifyRes.status).toBe(200);
    const verified = (await verifyRes.json()) as { enabled: boolean; recoveryCodes: string[] };
    expect(verified.enabled).toBe(true);
    expect(verified.recoveryCodes).toHaveLength(8);

    // Login without TOTP fails.
    const noTotpRes = await app.fetch(
      jsonReq("/api/v1/auth/login", "POST", {
        accountKey: "totp-user",
        authVerifier: SAMPLE_VERIFIER,
      }),
      env,
    );
    expect(noTotpRes.status).toBe(401);

    // Login with valid TOTP succeeds.
    const okTotpRes = await app.fetch(
      jsonReq("/api/v1/auth/login", "POST", {
        accountKey: "totp-user",
        authVerifier: SAMPLE_VERIFIER,
        totpCode: await generateTotpCode(setup.secret,Date.now()+30000),
      }),
      env,
    );
    expect(okTotpRes.status).toBe(200);

    // Login with recovery code succeeds once and fails on reuse.
    const recoveryCode = verified.recoveryCodes[0]!;
    const okRecoveryRes = await app.fetch(
      jsonReq("/api/v1/auth/login", "POST", {
        accountKey: "totp-user",
        authVerifier: SAMPLE_VERIFIER,
        recoveryCode,
      }),
      env,
    );
    expect(okRecoveryRes.status).toBe(200);

    const reuseRecoveryRes = await app.fetch(
      jsonReq("/api/v1/auth/login", "POST", {
        accountKey: "totp-user",
        authVerifier: SAMPLE_VERIFIER,
        recoveryCode,
      }),
      env,
    );
    expect(reuseRecoveryRes.status).toBe(401);
  });

  it("supports monotonic delta sync push/pull and optimistic concurrency conflicts", async () => {
    const app = createApp();
    const { env } = await createTestEnv();

    const regRes = await app.fetch(
      jsonReq("/api/v1/auth/register", "POST", {
        accountKey: "sync-user",
        vaultId: crypto.randomUUID(),
        salt: SAMPLE_SALT,
        kdfParams: { v: 1, alg: "argon2id", memorySize: 65536, iterations: 3, parallelism: 1 },
        sealedBoxPublicKey: SAMPLE_PUBKEY,
        authVerifier: SAMPLE_VERIFIER,
      }),
      env,
    );
    const { token } = (await regRes.json()) as { token: string };

    const push1 = await app.fetch(
      jsonReq(
        "/api/v1/sync/push",
        "POST",
        {
          records: [
            {
              id: "entry-1",
              entityType: "journal_entry",
              baseVersion: 0,
              version: 1,
              updatedAt: "2026-12-20T01:00:00.000Z",
              deletedAt: null,
              envelope: { v: 1, alg: "AES-256-GCM", iv: "AAAAAAAAAAAAAAAA", ct: "CCCCCCCCCCCCCCCCCCCCCCCC" },
            },
          ],
        },
        token,
      ),
      env,
    );
    expect(push1.status).toBe(200);
    const push1Body = (await push1.json()) as {
      accepted: Array<{ id: string; serverSeq: number; version: number }>;
      conflicts: unknown[];
    };
    expect(push1Body.accepted).toHaveLength(1);
    expect(push1Body.accepted[0]?.serverSeq).toBe(1);
    expect(push1Body.conflicts).toHaveLength(0);

    // Stale baseVersion triggers conflict.
    const conflictPush = await app.fetch(
      jsonReq(
        "/api/v1/sync/push",
        "POST",
        {
          records: [
            {
              id: "entry-1",
              entityType: "journal_entry",
              baseVersion: 0,
              version: 2,
              updatedAt: "2026-12-20T01:05:00.000Z",
              deletedAt: null,
              envelope: { v: 1, alg: "AES-256-GCM", iv: "DDDDDDDDDDDDDDDD", ct: "EEEEEEEEEEEEEEEEEEEEEEEE" },
            },
          ],
        },
        token,
      ),
      env,
    );
    const conflictBody = (await conflictPush.json()) as {
      accepted: unknown[];
      conflicts: Array<{ id: string; serverRecord: { version: number } }>;
    };
    expect(conflictBody.accepted).toHaveLength(0);
    expect(conflictBody.conflicts).toHaveLength(1);
    expect(conflictBody.conflicts[0]?.serverRecord.version).toBe(1);

    // Pull since 0 returns entry-1.
    const pullRes = await app.fetch(
      jsonReq("/api/v1/sync/pull?since=0&limit=200", "GET", undefined, token),
      env,
    );
    const pullBody = (await pullRes.json()) as {
      records: Array<{ id: string; serverSeq: number }>;
      nextSeq: number;
      hasMore: boolean;
    };
    expect(pullBody.records).toHaveLength(1);
    expect(pullBody.nextSeq).toBe(1);
    expect(pullBody.hasMore).toBe(false);
  });

  it("blocks SSRF attempts on relay endpoints", async () => {
    const app = createApp();
    const { env } = await createTestEnv();

    const regRes = await app.fetch(
      jsonReq("/api/v1/auth/register", "POST", {
        accountKey: "relay-user",
        vaultId: crypto.randomUUID(),
        salt: SAMPLE_SALT,
        kdfParams: { v: 1, alg: "argon2id", memorySize: 65536, iterations: 3, parallelism: 1 },
        sealedBoxPublicKey: SAMPLE_PUBKEY,
        authVerifier: SAMPLE_VERIFIER,
      }),
      env,
    );
    const { token } = (await regRes.json()) as { token: string };

    const blockedUrls = [
      "http://127.0.0.1:8787/secret",
      "https://169.254.169.254/latest/meta-data/",
      "https://evil.example.com/v1/chat/completions",
      "http://api.openai.com/v1/chat/completions",
    ];

    for (const url of blockedUrls) {
      const res = await app.fetch(
        jsonReq("/api/v1/relay/ai", "POST", { url, method: "POST" }, token),
        env,
      );
      expect(res.status).toBe(403);
    }
  });
});
