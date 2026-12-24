import { utf8Decode } from "@laifos/crypto";
import {
  vaultMetaSchema,
  type CloudFolderAdapter,
  type RemoteFileMeta,
} from "@laifos/core";
import { z } from "zod";

export const META_PATH = "vault-meta.json";
export const PUBLIC_META_SCHEMA = vaultMetaSchema.omit({ createdAt: true }).strict();
export type DropboxVaultMeta = z.infer<typeof PUBLIC_META_SCHEMA>;

const tokenCache = new Map<string, { token: string; expiresAt: number }>();

/** Exchanges a Dropbox offline refresh_token for a short-lived access_token (cached ~3.5h in isolate RAM). */
export async function refreshDropboxAccessToken(
  refreshToken: string,
  clientId: string,
  forceRefresh = false,
): Promise<string> {
  const cacheKey = `${clientId}:${refreshToken.slice(-16)}`;
  const cached = tokenCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId,
  });
  const res = await fetch("https://api.dropboxapi.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error("DROPBOX_TOKEN_REFRESH_FAILED");
  const data = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
  if (typeof data.access_token !== "string" || !data.access_token) {
    throw new Error("DROPBOX_TOKEN_REFRESH_FAILED");
  }
  const expiresInSec = typeof data.expires_in === "number" && data.expires_in > 120 ? data.expires_in : 10_800;
  tokenCache.set(cacheKey, { token: data.access_token, expiresAt: Date.now() + expiresInSec * 1000 });
  return data.access_token;
}

const dbxFileSchema = z.object({
  id: z.string(),
  path_display: z.string(),
  size: z.number(),
  server_modified: z.string(),
});

function toRemoteMeta(raw: unknown): RemoteFileMeta {
  const entry = dbxFileSchema.parse(raw);
  return {
    id: entry.id,
    path: entry.path_display.replace(/^\/+/, ""),
    size: entry.size,
    modifiedAt: entry.server_modified,
  };
}

function dbxPath(value: string): string {
  if (value.startsWith("id:")) return value;
  const clean = value.replace(/^\/+/, "");
  if (!/^[a-zA-Z0-9_./-]+$/.test(clean) || clean.includes("..")) {
    throw new Error("INVALID_DROPBOX_PATH");
  }
  return "/" + clean;
}

/**
 * Cloudflare Workers-native Dropbox adapter (avoids browser-only `cache: "no-store"`
 * and `credentials: "omit"` options that throw in workerd).
 */
export class WorkerDropboxAdapter implements CloudFolderAdapter {
  private token: string;
  private readonly refreshToken: string;
  private readonly clientId: string;

  constructor(token: string, refreshToken: string, clientId: string) {
    this.token = token;
    this.refreshToken = refreshToken;
    this.clientId = clientId;
  }

  private async fetchWithAuth(url: string, init: RequestInit): Promise<Response> {
    const run = async (accessToken: string) => {
      const headers = new Headers(init.headers);
      headers.set("Authorization", `Bearer ${accessToken}`);
      return fetch(url, { ...init, headers });
    };
    let res = await run(this.token);
    if (res.status === 401) {
      this.token = await refreshDropboxAccessToken(this.refreshToken, this.clientId, true);
      res = await run(this.token);
    }
    if (res.status === 429) {
      const retrySec = Math.min(Number(res.headers.get("Retry-After") ?? "1") || 1, 3);
      await new Promise((r) => setTimeout(r, retrySec * 1000));
      res = await run(this.token);
    }
    if (!res.ok) throw new Error(`DROPBOX_HTTP_${res.status}`);
    return res;
  }

  async listFilesWithCursor(
    previousCursor?: string,
  ): Promise<{ files: RemoteFileMeta[]; cursor: string; reset: boolean }> {
    const files: RemoteFileMeta[] = [];
    let cursor = previousCursor ?? "";
    let reset = false;
    let first = true;
    do {
      const endpoint = cursor
        ? "https://api.dropboxapi.com/2/files/list_folder/continue"
        : "https://api.dropboxapi.com/2/files/list_folder";
      const body = cursor ? { cursor } : { path: "", recursive: true, limit: 2000 };
      let res: Response;
      try {
        res = await this.fetchWithAuth(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      } catch (err) {
        if (first && previousCursor) {
          cursor = "";
          reset = true;
          first = false;
          continue;
        }
        throw err;
      }
      first = false;
      const page = z
        .object({
          entries: z.array(z.object({ ".tag": z.string() }).passthrough()),
          cursor: z.string(),
          has_more: z.boolean(),
        })
        .parse(await res.json());
      for (const item of page.entries) {
        if (item[".tag"] === "file") files.push(toRemoteMeta(item));
      }
      cursor = page.cursor;
      if (!page.has_more) break;
    } while (cursor);
    return { files, cursor, reset };
  }

  async listFiles(prefix = ""): Promise<RemoteFileMeta[]> {
    const cleanPrefix = prefix.replace(/^\/+/, "");
    const { files } = await this.listFilesWithCursor();
    return cleanPrefix ? files.filter((f) => f.path.startsWith(cleanPrefix)) : files;
  }

  async readFile(id: string): Promise<Uint8Array> {
    const res = await this.fetchWithAuth("https://content.dropboxapi.com/2/files/download", {
      method: "POST",
      headers: { "Dropbox-API-Arg": JSON.stringify({ path: dbxPath(id) }) },
    });
    return new Uint8Array(await res.arrayBuffer());
  }

  async writeFile(name: string, bytes: Uint8Array): Promise<RemoteFileMeta> {
    const args = { path: dbxPath(name), mode: "add", autorename: false, strict_conflict: true };
    const res = await this.fetchWithAuth("https://content.dropboxapi.com/2/files/upload", {
      method: "POST",
      headers: {
        "Dropbox-API-Arg": JSON.stringify(args),
        "Content-Type": "application/octet-stream",
      },
      body: new Uint8Array(bytes),
    });
    return toRemoteMeta(await res.json());
  }

  async deleteFile(id: string): Promise<void> {
    await this.fetchWithAuth("https://api.dropboxapi.com/2/files/delete_v2", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: dbxPath(id) }),
    });
  }
}

/** Creates a Workers-native Dropbox adapter with automatic token refresh on 401. */
export async function createDropboxAdapter(
  refreshToken: string,
  clientId: string,
): Promise<CloudFolderAdapter> {
  const token = await refreshDropboxAccessToken(refreshToken, clientId);
  return new WorkerDropboxAdapter(token, refreshToken, clientId);
}

/** Downloads and validates `vault-meta.json` from the user's Dropbox app folder. */
export async function readDropboxVaultMeta(adapter: CloudFolderAdapter): Promise<DropboxVaultMeta> {
  const files = await adapter.listFiles();
  const metaFile = files.find((f) => f.path === META_PATH);
  if (!metaFile) throw new Error("DROPBOX_VAULT_META_NOT_FOUND");
  const raw = await adapter.readFile(metaFile.id);
  return PUBLIC_META_SCHEMA.parse(JSON.parse(utf8Decode(raw)));
}
