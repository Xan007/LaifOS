import { Hono } from "hono";
import { z } from "zod";
import { readBounded } from "../security/body.ts";
import { InMemoryRateLimiter } from "../security/rate-limit.ts";
import type { AppVariables, Env } from "../types.ts";

const FISH_TTS_URL = "https://api.fish.audio/v1/tts";
const FISH_MODEL_LIST_URL = "https://api.fish.audio/model";
const FISH_COVER_BASE = "https://public-platform.r2.fish.audio/";

const fishTtsSchema = z.object({
  action: z.literal("tts"),
  key: z.string().trim().min(1).max(512),
  text: z.string().trim().min(1).max(600),
  model: z.enum(["s3-pro-free", "s3-pro"]).default("s3-pro-free"),
  referenceId: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{4,120}$/)
    .optional(),
  format: z.enum(["pcm", "mp3"]).default("pcm"),
  speed: z.number().min(0.85).max(1.25).default(1),
});

const fishSearchSchema = z.object({
  action: z.literal("search"),
  key: z.string().max(512).optional(),
  query: z.string().trim().max(100).optional(),
  language: z.enum(["es", "en", ""]).default("es"),
  sortBy: z.enum(["task_count", "score", "created_at"]).default("score"),
  page: z.number().int().min(1).max(20).default(1),
});

const fishRequestSchema = z.discriminatedUnion("action", [fishTtsSchema, fishSearchSchema]);

export const fishTtsLimiter = new InMemoryRateLimiter(60_000, 60);
export const fishSearchLimiter = new InMemoryRateLimiter(60_000, 20);

function getClientIp(req: Request): string {
  const cf = req.headers.get("CF-Connecting-IP")?.trim();
  if (cf) return cf;
  const fwd = req.headers.get("X-Forwarded-For")?.split(",")[0]?.trim();
  if (fwd) return fwd;
  return "local";
}

function sanitizeFishCover(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const candidate = trimmed.startsWith("coverimage/") ? `${FISH_COVER_BASE}${trimmed}` : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:") return undefined;
    const host = parsed.hostname.toLowerCase();
    if (host === "fish.audio" || host.endsWith(".fish.audio")) return parsed.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

function fishConnectionError(reason: unknown): Response {
  if (reason instanceof Error && reason.name === "TimeoutError") {
    return Response.json(
      { error: "FISH_TIMEOUT", message: "Fish Audio tardó demasiado en responder." },
      { status: 504 },
    );
  }
  return Response.json(
    { error: "FISH_UPSTREAM", message: "No se pudo conectar con Fish Audio." },
    { status: 502 },
  );
}

function mapFishError(status: number): Response {
  if (status === 401 || status === 403) {
    return Response.json(
      { error: "FISH_AUTH", message: "La clave de Fish Audio no es válida o no tiene acceso." },
      { status: 401 },
    );
  }
  if (status === 402) {
    return Response.json(
      { error: "FISH_QUOTA", message: "Fish Audio requiere saldo o acceso para este modelo." },
      { status: 402 },
    );
  }
  if (status === 429) {
    return Response.json(
      { error: "FISH_RATE_LIMIT", message: "Fish Audio alcanzó su límite temporal. Espera un momento." },
      { status: 429 },
    );
  }
  if (status === 400 || status === 404 || status === 422) {
    return Response.json(
      { error: "FISH_VOICE", message: "Fish Audio rechazó la voz seleccionada. Elige otra voz." },
      { status: 400 },
    );
  }
  return Response.json(
    { error: "FISH_UPSTREAM", message: "Fish Audio no está disponible ahora." },
    { status: 502 },
  );
}

interface RawFishModelItem {
  samples?: { audio?: unknown }[];
  _id?: unknown;
  title?: unknown;
  description?: unknown;
  cover_image?: unknown;
  languages?: unknown;
  task_count?: unknown;
  like_count?: unknown;
  author?: { nickname?: unknown } | null;
}

export const voiceRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

voiceRoutes.post("/fish", async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = fishRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "INVALID_INPUT", message: "Solicitud de voz no válida." }, { status: 400 });
  }

  const ip = getClientIp(c.req.raw);
  const limiter = parsed.data.action === "tts" ? fishTtsLimiter : fishSearchLimiter;
  const check = limiter.check(ip);
  if (!check.allowed) {
    return Response.json(
      { error: "RATE_LIMITED", message: "Demasiadas solicitudes seguidas. Espera unos segundos." },
      { status: 429, headers: { "Retry-After": String(check.retryAfterSec) } },
    );
  }

  const signal = AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(parsed.data.action === "tts" ? 70_000 : 15_000)]);

  if (parsed.data.action === "tts") {
    const body: Record<string, unknown> = {
      text: parsed.data.text,
      format: parsed.data.format,
      latency: "low",
      chunk_length: 100,
    };
    if (parsed.data.format === "pcm") body.sample_rate = 24000;
    if (parsed.data.referenceId) body.reference_id = parsed.data.referenceId;
    if (Math.abs(parsed.data.speed - 1) > 0.01) body.prosody = { speed: parsed.data.speed };

    let upstream: Response;
    try {
      // Use redirect: "manual" (redirect: "error" fails in workerd).
      upstream = await fetch(FISH_TTS_URL, {
        method: "POST",
        redirect: "manual",
        headers: {
          Authorization: `Bearer ${parsed.data.key}`,
          "Content-Type": "application/json",
          model: parsed.data.model,
        },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      return fishConnectionError(signal.reason ?? error);
    }

    if (upstream.status >= 300 && upstream.status < 400) {
      await upstream.body?.cancel();
      return Response.json(
        { error: "FISH_UPSTREAM", message: "Fish Audio devolvió una redirección inesperada." },
        { status: 502 },
      );
    }
    if (!upstream.ok || !upstream.body) {
      await upstream.body?.cancel();
      return mapFishError(upstream.status);
    }

    if (/json|text\//i.test(upstream.headers.get("Content-Type") ?? "")) {
      await upstream.body.cancel();
      return mapFishError(502);
    }
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": parsed.data.format === "mp3" ? "audio/mpeg" : "audio/pcm",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  }

  // Search voices
  const url = new URL(FISH_MODEL_LIST_URL);
  url.searchParams.set("page_size", "12");
  url.searchParams.set("page_number", String(parsed.data.page));
  url.searchParams.set("sort_by", parsed.data.sortBy);
  if (parsed.data.query) url.searchParams.set("title", parsed.data.query);
  if (parsed.data.language) url.searchParams.set("language", parsed.data.language);

  let upstream: Response;
  try {
    upstream = await fetch(url.toString(), {
      method: "GET",
      redirect: "manual",
      headers: { Accept: "application/json" },
      signal,
    });
  } catch (error) {
    return fishConnectionError(signal.reason ?? error);
  }

  if (upstream.status >= 300 && upstream.status < 400) {
    await upstream.body?.cancel();
    return Response.json(
      { error: "FISH_UPSTREAM", message: "Fish Audio devolvió una redirección inesperada." },
      { status: 502 },
    );
  }
  if (!upstream.ok) {
    await upstream.body?.cancel();
    return mapFishError(upstream.status);
  }

  const bytes = await readBounded(upstream, 512 * 1024);
  if (!bytes) {
    return Response.json(
      { error: "FISH_UPSTREAM", message: "Respuesta demasiado grande de Fish Audio." },
      { status: 502 },
    );
  }

  let data: { items?: RawFishModelItem[]; has_more?: unknown; total?: unknown } = {};
  try {
    data = JSON.parse(new TextDecoder().decode(bytes)) as { items?: RawFishModelItem[]; has_more?: unknown; total?: unknown };
  } catch {
    return Response.json(
      { error: "FISH_UPSTREAM", message: "Respuesta no válida de Fish Audio." },
      { status: 502 },
    );
  }

  const total = typeof data.total === "number" ? data.total : 0;
  const items = Array.isArray(data.items)
    ? data.items
        .filter((it): it is RawFishModelItem & { _id: string } => typeof it?._id === "string" && it._id.length > 0)
        .map((it) => ({
          id: it._id,
          sample: typeof it.samples?.[0]?.audio === "string" &&
            /^https:\/\/platform\.r2\.fish\.audio\/task\/[a-f0-9]{32}\.mp3$/.test(it.samples[0].audio)
            ? it.samples[0].audio : undefined,
          title: typeof it.title === "string" ? it.title.slice(0, 120) : "Voz sin nombre",
          description: typeof it.description === "string" ? it.description.slice(0, 180) : "",
          coverImage: sanitizeFishCover(it.cover_image),
          languages: Array.isArray(it.languages)
            ? it.languages.filter((l): l is string => typeof l === "string").slice(0, 4)
            : [],
          author: typeof it.author?.nickname === "string" ? it.author.nickname.slice(0, 60) : "",
          taskCount: typeof it.task_count === "number" ? it.task_count : 0,
          likeCount: typeof it.like_count === "number" ? it.like_count : 0,
        }))
    : [];

  return Response.json({
    items,
    total: total || items.length,
    hasMore: parsed.data.page < 20 && (typeof data.has_more === "boolean" ? data.has_more : parsed.data.page * 12 < total),
  });
});
