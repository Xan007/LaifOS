import { protocol, serverUrl } from "./protocol.ts";
import type { ZodType } from "zod";
import type { OfflineSealedRecord } from "../schemas/vault.ts";
import type {
  AuthParamsResponse,
  AuthSessionResponse,
  ServerSealedItem,
  SessionListItem,
  SyncPullResponse,
  SyncPushResponse,
} from "./types.ts";

export interface SyncClientOptions {
  readonly serverUrl: string;
  readonly fetchFn?: typeof fetch;
}

export interface PushRecordPayload {
  readonly id: string;
  readonly entityType: string;
  readonly baseVersion: number;
  readonly version: number;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly envelope: {
    readonly v: 1;
    readonly alg: "AES-256-GCM";
    readonly iv: string;
    readonly ct: string;
  };
}

export class SyncHttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "SyncHttpError";
    this.status = status;
    this.code = code;
  }
}

export class SyncClient {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(options: SyncClientOptions) {
    this.baseUrl = serverUrl.parse(options.serverUrl).replace(/\/+$/, "");
    this.fetchFn = options.fetchFn ?? fetch;
  }

  private async request<T>(
    schema: ZodType<T>,
    path: string,
    init: RequestInit = {},
    token?: string,
  ): Promise<T> {
    const headers = new Headers(init.headers);
    if (!headers.has("Content-Type") && init.body !== undefined) {
      headers.set("Content-Type", "application/json");
    }
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    const res = await this.fetchFn(`${this.baseUrl}${path}`, {
      ...init,
      credentials:"omit",redirect:"error",cache:"no-store",
      headers,
    });

    if (!res.ok) {
      const error = protocol.error.safeParse(await res.json().catch(()=>null));
      const code = error.success ? error.data.error : "HTTP_ERROR";
      const message = code === "REGISTRATION_UNAVAILABLE" ? "Registro no disponible. Si ya subiste tu bóveda, inicia sesión." :
        code === "TOTP_REQUIRED" ? "Introduce un código de 2FA válido." :
        res.status === 401 ? "La sesión o las credenciales no son válidas." :
        res.status === 429 ? "Demasiados intentos. Espera unos minutos." :
        "No se pudo completar la solicitud de sincronización.";
      throw new SyncHttpError(res.status,code,message);
    }
    return schema.parse(await res.json());
  }

  getAuthParams(accountKey: string): Promise<AuthParamsResponse> {
    return this.request(protocol.params, "/api/v1/auth/params", {
      method: "POST",
      body: JSON.stringify({ accountKey }),
    });
  }

  register(payload: {
    accountKey: string;
    vaultId: string;
    salt: string;
    kdfParams: unknown;
    sealedBoxPublicKey: string;
    authVerifier: string;
    deviceId: string;
    deviceLabel: string;
  }): Promise<AuthSessionResponse> {
    return this.request(protocol.auth, "/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  login(payload: {
    accountKey: string;
    authVerifier: string;
    totpCode?: string;
    recoveryCode?: string;
    deviceId: string;
    deviceLabel: string;
  }): Promise<AuthSessionResponse> {
    return this.request(protocol.auth, "/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  listSessions(token: string): Promise<{ sessions: SessionListItem[] }> {
    return this.request(protocol.sessions,
      "/api/v1/auth/sessions",
      { method: "GET" },
      token,
    );
  }

  revokeSession(token: string, sessionId: string): Promise<{ ok: boolean }> {
    return this.request(protocol.ok,
      `/api/v1/auth/sessions/${encodeURIComponent(sessionId)}`,
      { method: "DELETE" },
      token,
    );
  }

  logout(token: string): Promise<{ ok: boolean }> {
    return this.request(protocol.ok, "/api/v1/auth/logout", { method: "POST" }, token);
  }

  setupTotp(token: string): Promise<{ secret: string; otpauthUri: string }> {
    return this.request(protocol.setup,
      "/api/v1/auth/totp/setup",
      { method: "POST", body: JSON.stringify({}) },
      token,
    );
  }

  verifyTotp(
    token: string,
    secret: string,
    code: string,
  ): Promise<{ enabled: boolean; recoveryCodes: string[] }> {
    return this.request(protocol.verify,
      "/api/v1/auth/totp/verify",
      { method: "POST", body: JSON.stringify({ secret, code }) },
      token,
    );
  }

  disableTotp(
    token: string,
    payload: { authVerifier: string; totpCode?: string; recoveryCode?: string },
  ): Promise<{ enabled: boolean }> {
    return this.request(protocol.disable,
      "/api/v1/auth/totp/disable",
      { method: "POST", body: JSON.stringify(payload) },
      token,
    );
  }

  async pull(token: string, since: number, limit = 200): Promise<SyncPullResponse> {
    const page = await this.request(protocol.pull,
      `/api/v1/sync/pull?since=${encodeURIComponent(String(since))}&limit=${encodeURIComponent(String(limit))}`,
      { method: "GET" },
      token,
    );
    let cursor = since;
    for (const record of page.records) {
      if (record.serverSeq <= cursor) throw new Error("Secuencia de sincronización inválida.");
      cursor = record.serverSeq;
    }
    if (cursor !== page.nextSeq || (page.hasMore && cursor === since)) throw new Error("Cursor inválido.");
    return page;
  }

  push(token: string, records: readonly PushRecordPayload[]): Promise<SyncPushResponse> {
    return this.request(protocol.push,
      "/api/v1/sync/push",
      { method: "POST", body: JSON.stringify({ records }) },
      token,
    );
  }

  uploadSealed(token: string, record: OfflineSealedRecord): Promise<{ ok: boolean; id: string }> {
    return this.request(protocol.sealed,
      "/api/v1/sealed",
      { method: "POST", body: JSON.stringify(record) },
      token,
    );
  }

  listSealed(token: string): Promise<{ items: ServerSealedItem[] }> {
    return this.request(protocol.items,
      "/api/v1/sealed",
      { method: "GET" },
      token,
    );
  }

  deleteSealed(token: string, id: string): Promise<{ ok: boolean }> {
    return this.request(protocol.ok,
      `/api/v1/sealed/${encodeURIComponent(id)}`,
      { method: "DELETE" },
      token,
    );
  }

  async putBlob(
    token: string,
    blobId: string,
    bytes: Uint8Array,
  ): Promise<{ ok: boolean; blobId: string; sizeBytes: number }> {
    const res = await this.fetchFn(
      `${this.baseUrl}/api/v1/blobs/${encodeURIComponent(blobId)}`,
      {
        redirect:"error", credentials:"omit", cache:"no-store",
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/octet-stream",
        },
        body: new Uint8Array(bytes),
      },
    );
    if (!res.ok) {
      throw new SyncHttpError(res.status, "BLOB_UPLOAD_FAILED", `Blob upload failed (${res.status}).`);
    }
    return protocol.blob.parse(await res.json());
  }

  async getBlob(token: string, blobId: string): Promise<Uint8Array> {
    const res = await this.fetchFn(
      `${this.baseUrl}/api/v1/blobs/${encodeURIComponent(blobId)}`,
      {
        redirect:"error", credentials:"omit", cache:"no-store",
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (!res.ok) {
      throw new SyncHttpError(res.status, "BLOB_DOWNLOAD_FAILED", `Blob download failed (${res.status}).`);
    }
    return new Uint8Array(await res.arrayBuffer());
  }

  deleteBlob(token: string, blobId: string): Promise<{ ok: boolean }> {
    return this.request(protocol.ok,
      `/api/v1/blobs/${encodeURIComponent(blobId)}`,
      { method: "DELETE" },
      token,
    );
  }
}
