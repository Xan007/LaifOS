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

export async function request(url: string, token: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + token);
  const res = await fetch(url, { ...init, headers, credentials: "omit", cache: "no-store",
    redirect: "error", referrerPolicy: "no-referrer", signal: init.signal ?? AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(res.status === 401 ? "Vuelve a conectar tu cuenta." :
    "No se pudo acceder a la carpeta. Revisa los permisos y el espacio disponible.");
  return res;
}
