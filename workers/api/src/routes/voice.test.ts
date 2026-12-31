import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../app.ts";
import { fishSearchLimiter, fishTtsLimiter } from "./voice.ts";

describe("voiceRoutes (/api/v1/voice/fish)", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    fishTtsLimiter.reset("local");
    fishTtsLimiter.reset("1.2.3.4");
    fishSearchLimiter.reset("local");
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("lists public samples without forwarding credentials or trusting external audio URLs", async () => {
    const sample = "https://platform.r2.fish.audio/task/" + "a".repeat(32) + ".mp3";
    const upstream = vi.fn().mockResolvedValue(Response.json({
      total: 3, has_more: true, items: [
        { _id: "safe", samples: [{ audio: sample }] },
        { _id: "bad", samples: [{ audio: "https://example.invalid/sample.mp3" }] },
      ],
    }));
    globalThis.fetch = upstream;
    const response = await createApp().request("http://localhost/api/v1/voice/fish", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "search", query: "calma", language: "es" }),
    });
    const result = await response.json() as { items: { sample?: string }[]; hasMore: boolean };
    expect(result.items[0]?.sample).toBe(sample);
    expect(result.items[1]?.sample).toBeUndefined();
    expect(result.hasMore).toBe(true);
    expect(upstream.mock.calls[0]?.[1].headers).not.toHaveProperty("Authorization");
    expect(new URL(upstream.mock.calls[0]?.[0]).searchParams.get("title")).toBe("calma");
  });

  it.each([
    ["TimeoutError", 504, "FISH_TIMEOUT"],
    ["NetworkError", 502, "FISH_UPSTREAM"],
  ] as const)("distinguishes %s without exposing provider details", async (name, status, code) => {
    globalThis.fetch = vi.fn().mockRejectedValue(new DOMException("private detail", name));
    const response = await createApp().request("http://localhost/api/v1/voice/fish", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "tts", key: "sk-test", text: "Tres" }),
    });
    expect(response.status).toBe(status);
    const body = await response.text();
    expect(JSON.parse(body).error).toBe(code);
    expect(body).not.toContain("private detail");
  });

  it("rejects invalid payloads with 400", async () => {
    const app = createApp();
    const res = await app.request("http://localhost/api/v1/voice/fish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "tts", key: "", text: "hola" }),
    });
    expect(res.status).toBe(400);
  });

  it("streams PCM audio on success and uses redirect manual", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { "Content-Type": "audio/pcm" },
      }),
    );
    globalThis.fetch = fetchMock as typeof fetch;

    const app = createApp();
    const res = await app.request("http://localhost/api/v1/voice/fish", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
      body: JSON.stringify({
        action: "tts",
        key: "sk-test-fish",
        text: "Vas por la mitad.",
        model: "s3-pro-free",
        referenceId: "abc12345",
        speed: 1.15,
      }),
    }, { ALLOWED_ORIGINS: "http://localhost:5173" } as never);

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("audio/pcm");
    expect(res.headers.get("X-Accel-Buffering")).toBe("no");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:5173");
    const buf = new Uint8Array(await res.arrayBuffer());
    expect(Array.from(buf)).toEqual([1, 2, 3, 4]);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.fish.audio/v1/tts");
    expect(init.redirect).toBe("manual");
    const headers = init.headers as Record<string, string>;
    expect(headers.model).toBe("s3-pro-free");
    expect(headers.Authorization).toBe("Bearer sk-test-fish");
    const sentBody = JSON.parse(String(init.body)) as { prosody?: { speed?: number } };
    expect(sentBody.prosody?.speed).toBe(1.15);
  });

  it("rejects 3xx upstream redirects with 502", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(null, { status: 302, headers: { Location: "https://evil.example" } }),
    ) as typeof fetch;

    const app = createApp();
    const res = await app.request("http://localhost/api/v1/voice/fish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "tts", key: "sk-test", text: "Tres" }),
    });
    expect(res.status).toBe(502);
  });

  it.each([
    [401, 401],
    [402, 402],
    [429, 429],
    [422, 400],
    [500, 502],
  ])("maps upstream HTTP %i to %i", async (upstreamStatus, expectedStatus) => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response("err", { status: upstreamStatus })) as typeof fetch;

    const app = createApp();
    const res = await app.request("http://localhost/api/v1/voice/fish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "tts", key: "sk-test", text: "Uno" }),
    });
    expect(res.status).toBe(expectedStatus);
  });

  it("sanitizes voice search cover images and fields", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      Response.json({
        total: 2,
        items: [
          {
            _id: "v-1",
            title: "Coach Calma",
            description: "Voz en español",
            cover_image: "coverimage/v-1.png",
            languages: ["es"],
            task_count: 14200,
            like_count: 320,
            author: { nickname: "ana" },
          },
          {
            _id: "v-2",
            title: "Malicious",
            cover_image: "https://evil.example/a.png",
          },
        ],
      }),
    ) as typeof fetch;

    const app = createApp();
    const res = await app.request("http://localhost/api/v1/voice/fish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "search", key: "sk-test", query: "coach", language: "es", sortBy: "score" }),
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { items: Array<{ id: string; coverImage?: string; taskCount: number; likeCount: number }>; hasMore: boolean };
    expect(data.items).toHaveLength(2);
    expect(data.items[0]?.coverImage).toBe("https://public-platform.r2.fish.audio/coverimage/v-1.png");
    expect(data.items[0]?.taskCount).toBe(14200);
    expect(data.items[0]?.likeCount).toBe(320);
    expect(data.items[1]?.coverImage).toBeUndefined();
    expect(data.hasMore).toBe(false);
  });

  it("enforces per-IP rate limiting", async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => new Response(new Uint8Array([1, 2]), { status: 200 })) as typeof fetch;
    const app = createApp();
    const makeReq = () =>
      app.request("http://localhost/api/v1/voice/fish", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "1.2.3.4" },
        body: JSON.stringify({ action: "tts", key: "sk-test", text: "Uno" }),
      });

    for (let i = 0; i < 60; i += 1) {
      const okRes = await makeReq();
      expect(okRes.status).toBe(200);
    }
    const limited = await makeReq();
    expect(limited.status).toBe(429);
  });
});
