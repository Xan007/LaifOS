import { Hono } from "hono";
import { z } from "zod";
import type { Env } from "../types.ts";

const token = z.string().min(1).max(8192);
const exchange = z.object({
  android: z.literal(true).optional(),
  desktop: z.literal(true).optional(),
  code: token,
  code_verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/),
}).strict();
const refresh = z.object({ refresh_token: token }).strict();
const result = z.object({
  access_token: token, expires_in: z.number().positive(), refresh_token: token.optional(),
});

export const googleOAuth = new Hono<{ Bindings: Env }>();

googleOAuth.on("POST", ["/exchange", "/refresh"], async c => {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = c.env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) return c.json({ error: "NOT_CONFIGURED" }, 501);
  const origin = c.req.header("Origin");
  if (!origin || !c.env.ALLOWED_ORIGINS?.split(",").map(s => s.trim()).includes(origin))
    return c.json({ error: "ORIGIN_DENIED" }, 403);
  const body: unknown = await c.req.json().catch(() => null);
  const parsed = (c.req.path.endsWith("/exchange") ? exchange : refresh).safeParse(body);
  if (!parsed.success) return c.json({ error: "INVALID_INPUT" }, 400);
  const params = new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET });
  if ("code" in parsed.data) {
    params.set("grant_type", "authorization_code");
    if (parsed.data.android && parsed.data.desktop) return c.json({ error: "INVALID_INPUT" },400);
    const callback = parsed.data.android ? new URL(c.req.url).origin + "/api/v1/oauth/android/callback"
      : parsed.data.desktop ? "http://127.0.0.1:48291/oauth/callback" : origin + "/";
    params.set("redirect_uri",callback);
    params.set("code", parsed.data.code);
    params.set("code_verifier", parsed.data.code_verifier);
  } else {
    params.set("grant_type", "refresh_token");
    params.set("refresh_token", parsed.data.refresh_token);
  }
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", body: params, redirect: "error", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) return c.json({ error: "OAUTH_FAILED" }, 400);
  const data = result.safeParse(await response.json());
  if (!data.success) return c.json({ error: "INVALID_RESPONSE" }, 502);
  return c.json(data.data);
});
