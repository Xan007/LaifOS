import { z } from "zod";
import { request, type CloudFolderAdapter, type RemoteFileMeta } from "./cloud-folder.ts";

const api = "https://www.googleapis.com/drive/v3/files";
const upload = "https://www.googleapis.com/upload/drive/v3/files";
const folder = "application/vnd.google-apps.folder";
const fields = "id,name,parents,mimeType,size,modifiedTime";
const entry = z.object({ id: z.string(), name: z.string(), parents: z.array(z.string()).optional(),
  mimeType: z.string(), size: z.string().optional(), modifiedTime: z.string() });
type Entry = z.infer<typeof entry>;
function meta(item: Entry, path: string): RemoteFileMeta {
  return { id: item.id, path, modifiedAt: item.modifiedTime, size: Number(item.size ?? 0) };
}

export class GoogleDriveFolderAdapter implements CloudFolderAdapter {
  constructor(private token: string) {}
  private directories = new Map<string, string>();

  async listFiles(prefix = "") {
    const entries = new Map<string, Entry>();
    const query = new URLSearchParams({ spaces: "appDataFolder", q: "trashed = false", pageSize: "1000",
      fields: "nextPageToken,files(" + fields + ")" });
    for (;;) {
      const res = await request(api + "?" + query, this.token);
      const page = z.object({ nextPageToken: z.string().optional(), files: z.array(entry) }).parse(await res.json());
      for (const item of page.files) entries.set(item.id, item);
      if (!page.nextPageToken) break;
      query.set("pageToken", page.nextPageToken);
    }
    this.directories.clear();
    const files: RemoteFileMeta[] = [];
    for (const item of entries.values()) {
      const parts = [item.name];
      let parent = item.parents?.[0];
      while (parent && entries.has(parent)) {
        const dir = entries.get(parent)!;
        if (parts.length > 16 || dir.mimeType !== folder) throw new Error("Carpeta no válida.");
        parts.unshift(dir.name);
        parent = dir.parents?.[0];
      }
      const path = parts.join("/");
      if (item.mimeType === folder) this.directories.set(path, item.id);
      else if (path.startsWith(prefix)) files.push(meta(item, path));
    }
    return files;
  }

  private async resolve(value: string) {
    if (/^[a-zA-Z0-9_-]+$/.test(value)) return value;
    const matches = (await this.listFiles(value)).filter(f => f.path === value);
    if (matches.length !== 1) throw new Error("No se encontró un archivo único.");
    return matches[0]!.id;
  }

  async readFile(value: string) {
    const id = await this.resolve(value);
    const res = await request(api + "/" + encodeURIComponent(id) + "?alt=media", this.token);
    return new Uint8Array(await res.arrayBuffer());
  }

  async writeFile(path: string, bytes: Uint8Array, contentType = "application/octet-stream") {
    if ((await this.listFiles(path)).some(f => f.path === path)) throw new Error("El archivo ya existe.");
    const parts = path.split("/");
    const name = parts.pop();
    let parent = "appDataFolder";
    let dir = "";
    for (const part of parts) {
      dir = dir ? dir + "/" + part : part;
      const existing = this.directories.get(dir);
      if (existing) { parent = existing; continue; }
      const res = await request(api + "?fields=id", this.token, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: part, parents: [parent], mimeType: folder }),
      });
      parent = z.object({ id: z.string() }).parse(await res.json()).id;
      this.directories.set(dir, parent);
    }
    const boundary = crypto.randomUUID();
    const marker = "--" + boundary;
    const metadata = JSON.stringify({ name, parents: [parent] });
    const body = new Blob([marker + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + metadata,
      "\r\n" + marker + "\r\nContent-Type: " + contentType + "\r\n\r\n", new Uint8Array(bytes),
      "\r\n" + marker + "--\r\n"]);
    const res = await request(upload + "?uploadType=multipart&fields=" + fields, this.token, {
      method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + boundary }, body,
    });
    return meta(entry.parse(await res.json()), path);
  }

  async deleteFile(value: string) {
    await request(api + "/" + encodeURIComponent(await this.resolve(value)), this.token, { method: "DELETE" });
  }
}
