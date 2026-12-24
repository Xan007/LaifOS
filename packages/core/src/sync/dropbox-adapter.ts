import { z } from "zod";
import {
  computeRateLimitBackoffMs,
  isAuthError,
  isRateLimitError,
  request,
  type CloudFolderAdapter,
  type RemoteFileMeta,
} from "./cloud-folder.ts";
import { abortableSleep } from "./cloud-folder-pull.ts";

const file = z.object({ id: z.string(), path_display: z.string(), size: z.number(), server_modified: z.string() });
function meta(raw: unknown): RemoteFileMeta {
  const entry = file.parse(raw);
  return { id: entry.id, path: entry.path_display.replace(/^\/+/, ""), size: entry.size, modifiedAt: entry.server_modified };
}
function path(value: string) {
  if (value.startsWith("id:")) return value;
  const clean = value.replace(/^\/+/, "");
  if (!/^[a-zA-Z0-9_./-]+$/.test(clean) || clean.includes("..")) throw new Error("Ruta inválida.");
  return "/" + clean;
}

export class DropboxFolderAdapter implements CloudFolderAdapter {
  private currentToken: string;

  constructor(
    token: string,
    private signal?: AbortSignal,
    private onUnauthorized?: () => Promise<string | null>,
  ) {
    this.currentToken = token;
  }

  private deadline() {
    if (!this.signal) return AbortSignal.timeout(60000);
    const timeout = AbortSignal.timeout(30000);
    return AbortSignal.any ? AbortSignal.any([this.signal, timeout]) : timeout;
  }

  private async runWithAuth(exec: (token: string) => Promise<Response>): Promise<Response> {
    try {
      return await exec(this.currentToken);
    } catch (err) {
      if (!isAuthError(err) || !this.onUnauthorized) throw err;
      const refreshed = await this.onUnauthorized();
      if (!refreshed) throw err;
      this.currentToken = refreshed;
      return exec(this.currentToken);
    }
  }

  private async rpc(action: string, args: object) {
    return this.runWithAuth((token) =>
      request("https://api.dropboxapi.com/2/files/" + action, token, {
        method: "POST", signal: this.deadline(), headers: { "Content-Type": "application/json" }, body: JSON.stringify(args),
      }),
    );
  }

  async listFiles(prefix = "") {
    const cleanPrefix = prefix.replace(/^\/+/, "");
    const files: RemoteFileMeta[] = [];
    let cursor = "";
    do {
      const res = cursor ? await this.rpc("list_folder/continue", { cursor })
        : await this.rpc("list_folder", { path: "", recursive: true });
      const page = z.object({ entries: z.array(z.object({ ".tag": z.string() }).passthrough()),
        cursor: z.string(), has_more: z.boolean() }).parse(await res.json());
      for (const item of page.entries) {
        if (item[".tag"] === "file") {
          const entry = meta(item);
          if (entry.path.startsWith(cleanPrefix)) files.push(entry);
        }
      }
      if (page.has_more && (!page.cursor || page.cursor === cursor)) throw new Error("No se pudo listar la carpeta.");
      cursor = page.has_more ? page.cursor : "";
    } while (cursor);
    return files;
  }

  async readFile(id: string) {
    const res = await this.runWithAuth((token) =>
      request("https://content.dropboxapi.com/2/files/download", token, {
        method: "POST", signal: this.deadline(), headers: { "Dropbox-API-Arg": JSON.stringify({ path: path(id) }) },
      }),
    );
    return new Uint8Array(await res.arrayBuffer());
  }

  async writeFile(name: string, bytes: Uint8Array) {
    const args = { path: path(name), mode: "add", autorename: false, strict_conflict: true };
    const res = await this.runWithAuth((token) =>
      request("https://content.dropboxapi.com/2/files/upload", token, {
        method: "POST", signal: this.deadline(), headers: { "Dropbox-API-Arg": JSON.stringify(args), "Content-Type": "application/octet-stream" },
        body: new Uint8Array(bytes),
      }),
    );
    return meta(await res.json());
  }

  async deleteFile(id: string) {
    await this.rpc("delete_v2", { path: path(id) });
  }

  async deleteFiles(ids: readonly string[]) {
    if (!ids.length) return;
    const chunkSize = 500;
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize);
      const res = await this.rpcWithRateLimitRetry("delete_batch", {
        entries: chunk.map((id) => ({ path: path(id) })),
      });
      const result = z
        .object({ ".tag": z.string(), async_job_id: z.string().optional() })
        .passthrough()
        .parse(await res.json());
      if (result[".tag"] === "async_job_id" && result.async_job_id) {
        await this.pollDeleteBatch(result.async_job_id);
      }
    }
  }

  private async rpcWithRateLimitRetry(action: string, args: object): Promise<Response> {
    const maxRetries = 4;
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.rpc(action, args);
      } catch (err) {
        if (this.signal?.aborted || !isRateLimitError(err) || attempt >= maxRetries) throw err;
        const delayMs = Math.min(computeRateLimitBackoffMs(attempt, err.retryAfterSeconds), 15_000);
        await abortableSleep(delayMs, this.signal);
      }
    }
  }

  private async pollDeleteBatch(asyncJobId: string): Promise<void> {
    const maxPolls = 30;
    for (let i = 0; i < maxPolls; i++) {
      await abortableSleep(Math.min(500 * (i + 1), 2_000), this.signal);
      const res = await this.rpcWithRateLimitRetry("delete_batch/check", { async_job_id: asyncJobId });
      const status = z.object({ ".tag": z.string() }).passthrough().parse(await res.json());
      if (status[".tag"] === "complete") return;
      if (status[".tag"] !== "in_progress") {
        throw new Error("No se pudo completar el borrado en lote en Dropbox.");
      }
    }
    throw new Error("Tiempo de espera agotado al compactar en Dropbox.");
  }
}
