import { z } from "zod";
import { request, type CloudFolderAdapter, type RemoteFileMeta } from "./cloud-folder.ts";

const file = z.object({ id: z.string(), path_display: z.string(), size: z.number(), server_modified: z.string() });
function meta(raw: unknown): RemoteFileMeta {
  const entry = file.parse(raw);
  return { id: entry.id, path: entry.path_display.slice(1), size: entry.size, modifiedAt: entry.server_modified };
}
function path(value: string) {
  if (value.startsWith("id:")) return value;
  if (!/^[a-zA-Z0-9_./-]+$/.test(value) || value.includes("..")) throw new Error("Ruta inválida.");
  return "/" + value;
}

export class DropboxFolderAdapter implements CloudFolderAdapter {
  constructor(private token: string, private signal?: AbortSignal) {}

  private deadline() {
    if (!this.signal) return AbortSignal.timeout(60000);
    const timeout = AbortSignal.timeout(30000);
    return AbortSignal.any ? AbortSignal.any([this.signal, timeout]) : timeout;
  }

  private async rpc(action: string, args: object) {
    return request("https://api.dropboxapi.com/2/files/" + action, this.token, {
      method: "POST", signal: this.deadline(), headers: { "Content-Type": "application/json" }, body: JSON.stringify(args),
    });
  }

  async listFiles(prefix = "") {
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
          if (entry.path.startsWith(prefix)) files.push(entry);
        }
      }
      if (page.has_more && (!page.cursor || page.cursor === cursor)) throw new Error("No se pudo listar la carpeta.");
      cursor = page.has_more ? page.cursor : "";
    } while (cursor);
    return files;
  }

  async readFile(id: string) {
    const res = await request("https://content.dropboxapi.com/2/files/download", this.token, {
      method: "POST", signal: this.deadline(), headers: { "Dropbox-API-Arg": JSON.stringify({ path: path(id) }) },
    });
    return new Uint8Array(await res.arrayBuffer());
  }

  async writeFile(name: string, bytes: Uint8Array) {
    const args = { path: path(name), mode: "add", autorename: false, strict_conflict: true };
    const res = await request("https://content.dropboxapi.com/2/files/upload", this.token, {
      method: "POST", signal: this.deadline(), headers: { "Dropbox-API-Arg": JSON.stringify(args), "Content-Type": "application/octet-stream" },
      body: new Uint8Array(bytes),
    });
    return meta(await res.json());
  }

  async deleteFile(id: string) {
    await this.rpc("delete_v2", { path: path(id) });
  }
}
