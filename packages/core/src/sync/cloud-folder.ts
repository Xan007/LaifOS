import { z } from "zod";

export type FolderKind = "dropbox" | "gdrive";
export type SyncProviderKind = "local" | FolderKind | "cloudflare";
export interface RemoteFileMeta {
  id: string;
  path: string;
  modifiedAt: string;
  size: number;
}
export interface CloudFolderAdapter {
  listFiles(prefix?: string): Promise<RemoteFileMeta[]>;
  readFile(fileIdOrPath: string): Promise<Uint8Array>;
  writeFile(path: string, bytes: Uint8Array, contentType?: string): Promise<RemoteFileMeta>;
  deleteFile(fileIdOrPath: string): Promise<void>;
  deleteFiles?(fileIdsOrPaths: readonly string[]): Promise<void>;
}
export const credentialsSchema = z.object({
  accessToken: z.string().min(1),
  expiresAt: z.number(),
  refreshToken: z.string().optional(),
});
export type FolderCredentials = z.infer<typeof credentialsSchema>;
export const folderStateSchema = z.object({
  provider: z.enum(["dropbox", "gdrive"]),
  deviceId: z.string().uuid(),
  vaultId: z.string(),
  credentials: credentialsSchema.optional(),
  processedFileIds: z.array(z.string()),
  heads: z.array(z.object({ id: z.string(), iv: z.string(), ancestors: z.array(z.string()) })),
  lastSyncedAt: z.string().nullable(),
});
export type FolderState = z.infer<typeof folderStateSchema> & { revision?: string };

export function providerKind(folder: Pick<FolderState, "provider"> | null, cloud: unknown): SyncProviderKind {
  return folder?.provider ?? (cloud ? "cloudflare" : "local");
}

export const RATE_LIMIT_BACKOFF_MS = [5_000, 15_000, 30_000, 60_000, 120_000] as const;

export class CloudRateLimitError extends Error {
  readonly status: number;
  readonly retryAfterSeconds?: number;
  readonly tag?: string;

  constructor(
    message: string,
    options: { status: number; retryAfterSeconds?: number; tag?: string },
  ) {
    super(message);
    this.name = "CloudRateLimitError";
    this.status = options.status;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.tag = options.tag;
  }
}

export class CloudAuthError extends Error {
  readonly status = 401;

  constructor(message = "Vuelve a conectar tu cuenta.") {
    super(message);
    this.name = "CloudAuthError";
  }
}

export class CloudTransientError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "CloudTransientError";
    this.status = status;
  }
}

export function isRateLimitError(err: unknown): err is CloudRateLimitError {
  return err instanceof CloudRateLimitError;
}

export function isAuthError(err: unknown): err is CloudAuthError {
  return err instanceof CloudAuthError || (err instanceof Error && "status" in err && err.status === 401);
}

export function isTransientCloudError(err: unknown): boolean {
  if (err instanceof CloudRateLimitError || err instanceof CloudTransientError) return true;
  if (err instanceof TypeError) return true;
  if (err instanceof DOMException && err.name === "TimeoutError") return true;
  if (err instanceof Error && err.name === "TimeoutError") return true;
  return false;
}

export function computeRateLimitBackoffMs(
  attempt: number,
  retryAfterSeconds?: number,
  random: () => number = Math.random,
): number {
  if (typeof retryAfterSeconds === "number" && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return Math.ceil(retryAfterSeconds * 1000);
  }
  const idx = Math.max(0, Math.min(attempt, RATE_LIMIT_BACKOFF_MS.length - 1));
  const base = RATE_LIMIT_BACKOFF_MS[idx]!;
  const jitter = 0.85 + random() * 0.3;
  return Math.round(base * jitter);
}

function parseRetryAfterSeconds(header: string | null): number | undefined {
  if (!header) return undefined;
  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) {
    const secs = Number(trimmed);
    return Number.isFinite(secs) && secs > 0 ? secs : undefined;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const diffSecs = Math.ceil((dateMs - Date.now()) / 1000);
    return diffSecs > 0 ? diffSecs : undefined;
  }
  return undefined;
}

function extractRateLimitTag(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const record = body as Record<string, unknown>;
  const error = record.error && typeof record.error === "object" ? (record.error as Record<string, unknown>) : undefined;
  const reason = error?.reason && typeof error.reason === "object" ? (error.reason as Record<string, unknown>) : undefined;
  const candidates = [
    error?.[".tag"],
    reason?.[".tag"],
    record.error_summary,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    if (candidate.includes("too_many_write_operations")) return "too_many_write_operations";
    if (candidate.includes("rate_limit")) return "rate_limit";
  }
  return undefined;
}

export async function request(url: string, token: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + token);
  const res = await fetch(url, { ...init, headers, credentials: "omit", cache: "no-store",
    redirect: "error", referrerPolicy: "no-referrer", signal: init.signal ?? AbortSignal.timeout(60000) });
  if (!res.ok) {
    const retryAfterSeconds = parseRetryAfterSeconds(res.headers.get("Retry-After"));
    let tag: string | undefined;
    try {
      const contentType = res.headers.get("content-type") ?? "";
      if (contentType.includes("json")) {
        tag = extractRateLimitTag(await res.json());
      } else {
        const text = await res.text();
        if (text.includes("too_many_write_operations")) tag = "too_many_write_operations";
        else if (text.includes("rate_limit")) tag = "rate_limit";
      }
    } catch {
      // Ignore unreadable error bodies.
    }
    if (res.status === 429 || res.status === 503 || tag) {
      throw new CloudRateLimitError(
        "Guardado en este equipo, esperando nube",
        { status: res.status, retryAfterSeconds, tag },
      );
    }
    if (res.status === 401) {
      throw new CloudAuthError("Vuelve a conectar tu cuenta.");
    }
    if (res.status === 500 || res.status === 502 || res.status === 504) {
      throw new CloudTransientError(
        "La nube tardó en responder. Puedes volver a intentarlo.",
        res.status,
      );
    }
    throw new Error("No se pudo acceder a la carpeta. Revisa los permisos y el espacio disponible.");
  }
  return res;
}
