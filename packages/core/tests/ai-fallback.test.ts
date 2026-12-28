import { describe, expect, it, vi } from "vitest";
import {
  AiRouterError,
  DEFAULT_USER_SETTINGS,
  resolveAiProviders,
  runWithFallback,
  type AiFallbackEntry,
  type AiProviderConfig,
  type AiProviderId,
} from "../src/index.ts";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const CHAIN: AiFallbackEntry[] = [
  { id: "1", provider: "groq", model: "openai/gpt-oss-120b", enabled: true },
  { id: "2", provider: "gemini", model: "gemini-2.5-flash", enabled: true },
  { id: "3", provider: "anthropic", model: "claude-sonnet-4-20250514", enabled: true },
];

const PROVIDERS: Partial<Record<AiProviderId, AiProviderConfig>> = {
  groq: { enabled: true, apiKey: "gsk_SECRET_GROQ_KEY" },
  gemini: { enabled: true, apiKey: "AIza_SECRET_GEMINI_KEY" },
  anthropic: { enabled: true, apiKey: "sk-ant-SECRET_CLAUDE_KEY" },
};

describe("runWithFallback", () => {
  it("returns directly from model #1 with fallbackUsed: false", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({ choices: [{ message: { content: "Hola desde Groq" } }] }),
    );

    const res = await runWithFallback(
      { messages: [{ role: "user", content: "hola" }], systemPrompt: "Sé breve" },
      { chain: CHAIN, providers: PROVIDERS, fetchFn: fetchMock },
    );

    expect(res.content).toBe("Hola desde Groq");
    expect(res.provider).toBe("groq");
    expect(res.model).toBe("openai/gpt-oss-120b");
    expect(res.fallbackUsed).toBe(false);
    expect(res.attempts).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to #2 on 429 or 500 and sets fallbackUsed: true", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "rate limit" }, 429))
      .mockResolvedValueOnce(
        jsonResponse({
          candidates: [{ content: { parts: [{ text: "Respuesta de Gemini" }] } }],
        }),
      );

    const res = await runWithFallback(
      { messages: [{ role: "user", content: "hola" }] },
      { chain: CHAIN, providers: PROVIDERS, fetchFn: fetchMock },
    );

    expect(res.content).toBe("Respuesta de Gemini");
    expect(res.provider).toBe("gemini");
    expect(res.model).toBe("gemini-2.5-flash");
    expect(res.fallbackUsed).toBe(true);
    expect(res.attempts).toHaveLength(2);
    expect(res.attempts[0]).toMatchObject({ provider: "groq", ok: false, status: 429 });
    expect(res.attempts[1]).toMatchObject({ provider: "gemini", ok: true });
  });

  it("skips provider #1 cleanly when it has no API key configured", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        candidates: [{ content: { parts: [{ text: "Directo a Gemini" }] } }],
      }),
    );

    const res = await runWithFallback(
      { messages: [{ role: "user", content: "hola" }] },
      {
        chain: CHAIN,
        providers: {
          groq: { enabled: true, apiKey: "" },
          gemini: { enabled: true, apiKey: "AIza_OK" },
        },
        fetchFn: fetchMock,
      },
    );

    expect(res.provider).toBe("gemini");
    expect(res.fallbackUsed).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws AiRouterError summarizing attempts without leaking API keys when all fail", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "server" }, 500))
      .mockResolvedValueOnce(jsonResponse({ error: "quota" }, 429))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));

    let caught: unknown;
    try {
      await runWithFallback(
        { messages: [{ role: "user", content: "hola" }] },
        { chain: CHAIN, providers: PROVIDERS, fetchFn: fetchMock },
      );
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(AiRouterError);
    const routerError = caught as AiRouterError;
    expect(routerError.code).toBe("ALL_MODELS_FAILED");
    expect(routerError.attempts).toHaveLength(3);
    expect(routerError.message).not.toContain("gsk_SECRET_GROQ_KEY");
    expect(routerError.message).not.toContain("AIza_SECRET_GEMINI_KEY");
    expect(routerError.message).not.toContain("sk-ant-SECRET_CLAUDE_KEY");
  });

  it("stops immediately without fallback when caller aborts via AbortSignal", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      controller.abort();
      if (init?.signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      return jsonResponse({ error: "should not reach" }, 500);
    });

    await expect(
      runWithFallback(
        { messages: [{ role: "user", content: "hola" }], signal: controller.signal },
        { chain: CHAIN, providers: PROVIDERS, fetchFn: fetchMock },
      ),
    ).rejects.toMatchObject({ name: "AbortError" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("preserves legacy apiKeys.claude via resolveAiProviders", () => {
    const resolved = resolveAiProviders({
      ...DEFAULT_USER_SETTINGS,
      aiProviders: {},
      apiKeys: { claude: "sk-ant-legacy-123" },
    });

    expect(resolved.anthropic).toEqual({
      enabled: true,
      apiKey: "sk-ant-legacy-123",
    });
  });
});

it("does not forward content to another provider after a credential failure",async()=>{
  const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({},401));
  await expect(runWithFallback({messages:[{role:"user",content:"test"}]},
    {chain:CHAIN,providers:PROVIDERS,fetchFn})).rejects.toBeInstanceOf(AiRouterError);
  expect(fetchFn).toHaveBeenCalledOnce();
  expect(fetchFn.mock.calls[0]?.[1]?.redirect).toBe("error");
});

it("falls back automatically to model #2 when model #1 times out", async () => {
  const fetchFn = vi
    .fn<typeof fetch>()
    .mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        }),
    )
    .mockResolvedValueOnce(
      jsonResponse({ candidates: [{ content: { parts: [{ text: "Respuesta del respaldo" }] } }] }),
    );

  const res = await runWithFallback(
    { messages: [{ role: "user", content: "hola" }] },
    { chain: CHAIN, providers: PROVIDERS, timeoutMs: 25, fetchFn },
  );

  expect(res.provider).toBe("gemini");
  expect(res.content).toBe("Respuesta del respaldo");
  expect(res.fallbackUsed).toBe(true);
  expect(res.attempts[0]).toMatchObject({ provider: "groq", ok: false, reason: "timeout" });
});

it("allows skipping the active attempt via onAttemptStart.skip() and moving to model #2", async () => {
  const fetchFn = vi
    .fn<typeof fetch>()
    .mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        }),
    )
    .mockResolvedValueOnce(
      jsonResponse({ candidates: [{ content: { parts: [{ text: "Saltado a Gemini" }] } }] }),
    );

  const res = await runWithFallback(
    { messages: [{ role: "user", content: "hola" }] },
    {
      chain: CHAIN,
      providers: PROVIDERS,
      timeoutMs: 5_000,
      fetchFn,
      onAttemptStart: (attempt) => {
        if (attempt.index === 0) {
          expect(attempt.hasNext).toBe(true);
          setTimeout(() => attempt.skip(), 15);
        }
      },
    },
  );

  expect(res.provider).toBe("gemini");
  expect(res.content).toBe("Saltado a Gemini");
  expect(res.attempts[0]).toMatchObject({ provider: "groq", ok: false, reason: "skipped" });
});

it("allows extending the timeout via onAttemptStart.extend() so a slow model succeeds", async () => {
  const fetchFn = vi.fn<typeof fetch>().mockImplementationOnce(
    (_url, init) =>
      new Promise((resolve, reject) => {
        const t = setTimeout(
          () => resolve(jsonResponse({ choices: [{ message: { content: "Valió la espera" } }] })),
          60,
        );
        init?.signal?.addEventListener("abort", () => {
          clearTimeout(t);
          reject(new DOMException("Aborted", "AbortError"));
        });
      }),
  );

  const res = await runWithFallback(
    { messages: [{ role: "user", content: "hola" }] },
    {
      chain: CHAIN,
      providers: PROVIDERS,
      timeoutMs: 30,
      fetchFn,
      onAttemptStart: (attempt) => {
        setTimeout(() => attempt.extend(200), 10);
      },
    },
  );

  expect(res.provider).toBe("groq");
  expect(res.content).toBe("Valió la espera");
  expect(res.fallbackUsed).toBe(false);
});
