import { readFileSync, readdirSync } from "node:fs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { afterAll } from "vitest";
import type { Env } from "../src/types.ts";

const names = Array.from({ length: 16 }, (_, i) => "DB" + i);
let runtime: Miniflare | undefined;
let index = 0;
afterAll(async () => {
  await runtime?.dispose();
});

export async function createTestEnv(seedLegacy?: (db: D1Database) => Promise<void>) {
  runtime ??= new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: "export default {fetch(){return new Response()}}",
      d1Databases: names,
      r2Buckets: ["BLOBS"],
      compatibilityDate: "2025-05-01",
    }),
  );
  const bindings = await runtime.getBindings<{ BLOBS: R2Bucket } & Record<`DB${number}`, D1Database>>();
  const db = bindings[`DB${index++}`];
  const r2 = bindings.BLOBS;
  const dir = new URL("../migrations/", import.meta.url);
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    if (file.startsWith("0002")) await seedLegacy?.(db);
    const sql = readFileSync(new URL(file, dir), "utf8").replace(/^--.*$/gm, "");
    const statements = sql
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    await db.batch(statements.map((statement) => db.prepare(statement)));
  }
  const env: Env = {
    DB: db,
    BLOBS: r2,
    SERVER_ENC_KEY: crypto.randomUUID(),
    ALLOWED_ORIGINS: "https://app.test",
    SINGLE_USER_MODE: "false",
  };
  return { env, db, r2 };
}
