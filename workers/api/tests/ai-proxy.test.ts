import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";

const env = {
  ALLOWED_ORIGINS: "https://laifos.pages.dev",
  SINGLE_USER_MODE: "false",
  SERVER_ENC_KEY: "test-server-encryption-key-32-bytes-minimum",
} as never;

describe("POST /api/v1/ai/proxy", () => {
  it("blocks private IPs, localhost, HTTP, and arbitrary paths", async () => {
    const app = createApp();
    const badUrls = [
      "http://integrate.api.nvidia.com/v1/chat/completions",
      "https://127.0.0.1/v1/chat/completions",
      "https://169.254.169.254/latest/meta-data",
      "https://integrate.api.nvidia.com/v1/admin/secret",
    ];
    for (const url of badUrls) {
      const res = await app.request(
        "/api/v1/ai/proxy",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: "https://laifos.pages.dev" },
          body: JSON.stringify({ url, method: "POST", body: {} }),
        },
        env,
      );
      expect(res.status).toBe(400);
    }
  });
});

describe("AI Worker transport", () => {
  const origin = "https://client.invalid";
  const base = "https://provider.invalid/v1";
  const send = (path: string, method: string, from = origin) => createApp().request("/api/v1/ai/proxy", {
    method: "POST",
    headers: { Origin: from, "Content-Type": "application/json" },
    body: JSON.stringify({ url: base + path, method, apiKey: "test", body: { stream: true } }),
  }, { ALLOWED_ORIGINS: origin, AI_PROXY_BASES: base } as never);

  afterEach(() => vi.unstubAllGlobals());

  it("restricts origins, paths and methods before calling any provider", async () => {
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    expect((await send("/models", "GET", "https://other.invalid")).status).toBe(403);
    expect((await send("/models", "POST")).status).toBe(400);
    expect((await send("/chat/completions", "GET")).status).toBe(400);
    expect((await send("/models?extra=1", "GET")).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("forwards JSON and streams without forwarding upstream cookies or errors", async () => {
    const upstream = vi.fn()
      .mockResolvedValueOnce(Response.json({ data: [] }))
      .mockResolvedValueOnce(new Response("data: ok", { headers: { "Content-Type": "text/event-stream", "Set-Cookie": "skip" } }))
      .mockResolvedValueOnce(new Response("sensitive", { status: 429, headers: { "Retry-After": "8" } }));
    vi.stubGlobal("fetch", upstream);
    expect((await send("/models", "GET")).status).toBe(200);
    expect(upstream.mock.calls[0][1].body).toBeUndefined();
    const res = await send("/chat/completions", "POST");
    expect(await res.text()).toBe("data: ok");
    expect(res.headers.get("Set-Cookie")).toBeNull();
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const error = await send("/models", "GET");
    expect(error.headers.get("Retry-After")).toBe("8");
    expect(await error.text()).not.toContain("sensitive");
  });
});
