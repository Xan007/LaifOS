import { afterEach, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { createTestEnv } from "./mock-env.ts";

afterEach(() => vi.unstubAllGlobals());

it("keeps Google exchange and refresh optional, origin-bound and stateless", async () => {
  const app = createApp();
  const { env } = await createTestEnv();
  const send = (path: string, body: object, origin = "https://app.test") =>
    app.fetch(new Request("https://api.test/api/v1/oauth/google/" + path, {
      method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body),
    }), env);
  expect((await send("exchange", {})).status).toBe(501);
  expect((await send("refresh", {})).status).toBe(501);
  Object.assign(env, { GOOGLE_CLIENT_ID: "client", GOOGLE_CLIENT_SECRET: "test", DB: undefined });
  const grants: URLSearchParams[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    grants.push(init.body as URLSearchParams);
    return Response.json({ access_token: "access", expires_in: 3600, refresh_token: "refresh", extra: "omit" });
  });
  expect((await send("exchange", {}, "https://other.test")).status).toBe(403);
  expect((await send("exchange", { code: "code" })).status).toBe(400);
  const res = await send("exchange", { code: "code", code_verifier: "v".repeat(64) });
  expect(res.status).toBe(200);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect(await res.json()).toEqual({ access_token: "access", expires_in: 3600, refresh_token: "refresh" });
  expect((await send("refresh", { refresh_token: "refresh" })).status).toBe(200);
  expect(grants[0]?.get("redirect_uri")).toBe("https://app.test/");
  expect(grants[0]?.get("code_verifier")).toBe("v".repeat(64));
  expect(grants[1]?.get("grant_type")).toBe("refresh_token");
  expect(grants).toHaveLength(2);
});
