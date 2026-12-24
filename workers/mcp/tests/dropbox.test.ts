import {
  DEFAULT_KDF_PARAMS,
  createSalt,
  deriveMasterKey,
  deriveSubkeys,
  encryptPayload,
  sha256,
  toBase64Url,
  utf8Encode,
} from "@laifos/crypto";
import {
  buildRecordAad,
  todoItemSchema,
  type CloudFolderAdapter,
  type RemoteFileMeta,
} from "@laifos/core";
import { describe, expect, it } from "vitest";
import { DropboxVaultMcpRepo } from "../src/vault/dropbox-repo.ts";

class MemoryFolderAdapter implements CloudFolderAdapter {
  readonly files = new Map<string, { meta: RemoteFileMeta; bytes: Uint8Array }>();

  async listFiles(prefix = ""): Promise<RemoteFileMeta[]> {
    return [...this.files.values()]
      .map((f) => f.meta)
      .filter((m) => m.path.startsWith(prefix));
  }

  async readFile(id: string): Promise<Uint8Array> {
    for (const entry of this.files.values()) {
      if (entry.meta.id === id || entry.meta.path === id) return entry.bytes;
    }
    throw new Error(`File not found: ${id}`);
  }

  async writeFile(path: string, bytes: Uint8Array): Promise<RemoteFileMeta> {
    const meta: RemoteFileMeta = {
      id: `id:${path}`,
      path,
      size: bytes.byteLength,
      modifiedAt: new Date().toISOString(),
    };
    this.files.set(path, { meta, bytes });
    return meta;
  }

  async deleteFile(id: string): Promise<void> {
    for (const [k, entry] of this.files.entries()) {
      if (entry.meta.id === id || entry.meta.path === id) this.files.delete(k);
    }
  }
}

describe("DropboxVaultMcpRepo", () => {
  it("reads and writes encrypted LaifOS deltas directly to Dropbox folder format", async () => {
    const kdf = { ...DEFAULT_KDF_PARAMS, memorySize: 1024, iterations: 1, parallelism: 1 };
    const salt = createSalt();
    const masterKey = await deriveMasterKey("dropbox-test-pass", salt, kdf);
    const { dataKey, authVerifier } = await deriveSubkeys(masterKey);
    const vaultId = crypto.randomUUID();
    const now = new Date().toISOString();

    const adapter = new MemoryFolderAdapter();
    await adapter.writeFile(
      "vault-meta.json",
      utf8Encode(
        JSON.stringify({
          v: 1,
          vaultId,
          salt: toBase64Url(salt),
          kdfParams: kdf,
          authVerifierHash: toBase64Url(await sha256(authVerifier)),
          sealedBoxPublicKey: "dummy-rsa-pub",
          updatedAt: now,
        }),
      ),
    );

    // Seed an existing encrypted todo in a delta file from a PC device
    const pcDeviceId = crypto.randomUUID();
    const existingTodoId = crypto.randomUUID();
    const existingTodo = todoItemSchema.parse({
      id: existingTodoId,
      text: "Tarea desde PC",
      done: false,
      bucket: "today",
      createdAt: now,
      completedAt: null,
      updatedAt: now,
      deletedAt: null,
    });
    const recEnv = await encryptPayload(
      dataKey,
      utf8Encode(JSON.stringify(existingTodo)),
      buildRecordAad("todo_item", existingTodoId),
    );
    const batchId = `${Date.now()}-${crypto.randomUUID()}`;
    const deltaEnv = await encryptPayload(
      dataKey,
      utf8Encode(
        JSON.stringify({
          publicKey: "dummy-rsa-pub",
          changes: [
            {
              record: {
                id: existingTodoId,
                entityType: "todo_item",
                version: 1,
                updatedAt: now,
                deletedAt: null,
                envelope: recEnv,
              },
              ancestors: [],
              deviceId: pcDeviceId,
            },
          ],
        }),
      ),
      `laifos-v1|delta|${vaultId}|${pcDeviceId}|${batchId}`,
    );
    await adapter.writeFile(`devices/${pcDeviceId}/delta-${batchId}.enc`, utf8Encode(JSON.stringify(deltaEnv)));

    // Now use DropboxVaultMcpRepo as Gemini MCP device
    const mcpDeviceId = crypto.randomUUID();
    const repo = new DropboxVaultMcpRepo(adapter, dataKey, mcpDeviceId);
    const initialTodos = await repo.list("todo_item", todoItemSchema);
    expect(initialTodos).toHaveLength(1);
    expect(initialTodos[0]?.data.text).toBe("Tarea desde PC");

    // Write a new todo from Gemini MCP
    const geminiTodoId = crypto.randomUUID();
    await repo.put("todo_item", todoItemSchema, {
      id: geminiTodoId,
      text: "Tarea creada por Gemini",
      done: false,
      bucket: "today",
      createdAt: now,
      completedAt: null,
      updatedAt: now,
      deletedAt: null,
    });

    // Fresh repo instance (simulating PC/Android reading Dropbox) sees both todos!
    const freshRepo = new DropboxVaultMcpRepo(adapter, dataKey, crypto.randomUUID());
    const allTodos = await freshRepo.list("todo_item", todoItemSchema);
    expect(allTodos.map((t) => t.data.text).sort()).toEqual([
      "Tarea creada por Gemini",
      "Tarea desde PC",
    ]);
  });
});
