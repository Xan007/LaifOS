import {createApp} from '../src/app.ts';
import { afterEach, expect, it, vi } from "vitest";
import { googleOAuth } from "../src/routes/google-oauth.ts";
import { createTestEnv } from "./mock-env.ts";

afterEach(() => { vi.unstubAllGlobals(); });

it("limits Google exchange to the web origin or fixed loopback", async () => {
  const { env } = await createTestEnv();
  const client = { ...env, GOOGLE_CLIENT_ID: "demo", GOOGLE_CLIENT_SECRET: "demo" };
  const exchange = vi.fn(async (_url: string, _options: RequestInit) =>
    Response.json({ access_token: "demo", expires_in: 60 }));
  vi.stubGlobal("fetch", exchange);
  const send = (extra: Record<string,unknown>) => googleOAuth.request("/exchange", {
    method: "POST",
    headers: { Origin: "https://app.test", "Content-Type": "application/json" },
    body: JSON.stringify({ code: "demo", code_verifier: "a".repeat(48), ...extra }),
  }, client);
  expect((await send({ redirect_uri: "https://other.invalid/" })).status).toBe(400);
  expect((await send({android:true})).status).toBe(200);
  expect((await send({})).status).toBe(200);
  expect((await send({ desktop: true })).status).toBe(200);
  expect(exchange.mock.calls.map(([,options]) =>
    (options.body as URLSearchParams).get("redirect_uri"))).toEqual([
      "http://localhost/api/v1/oauth/android/callback", "https://app.test/", "http://127.0.0.1:48291/oauth/callback",
    ]);
});

it('returns Android authorization only to the fixed deep link without other parameters',async()=>{
 const {env}=await createTestEnv();
 const app=createApp();
 const state=crypto.randomUUID();
 const path='/api/v1/oauth/android/callback?state='+state;
 const response=await app.request(path+'&code=a%2Bb&access_token=ignored',{},env);
 expect(response.status).toBe(302);
 expect(response.headers.get('Location')).toBe('laifos://oauth/callback?state='+state+'&code=a%2Bb');
 expect(response.headers.get('Cache-Control')).toBe('no-store');
 expect((await app.request(path+'&code=a&code=b',{},env)).status).toBe(400);
});
