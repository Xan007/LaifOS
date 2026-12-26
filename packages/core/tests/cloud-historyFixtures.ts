import "fake-indexeddb/auto";

import { CloudFolderSyncEngine, IndexedDbVaultAdapter, VaultManager, journalEntrySchema, type CloudFolderAdapter } from "../src/index.ts";

const now = new Date().toISOString();
class InMemoryCloudFolderAdapter implements CloudFolderAdapter {
  files = new Map<string, Uint8Array>();
  async listFiles(prefix = "") {
    return [...this.files].filter(([path]) => path.startsWith(prefix)).reverse()
      .map(([path, bytes]) => ({ id: path, path, modifiedAt: now, size: bytes.length }));
  }
  async writeFile(path: string, bytes: Uint8Array) {
    if (this.files.has(path)) throw new Error("Duplicate");
    this.files.set(path, bytes.slice());
    return { id: path, path, size: bytes.length, modifiedAt: now };
  }
  async readFile(path: string) { return this.files.get(path)!.slice(); }
  async deleteFile(path: string) { this.files.delete(path); }
}
function device() {
  const storage = new IndexedDbVaultAdapter(crypto.randomUUID());
  const manager = new VaultManager(storage, {
    kdfParams: { v: 1, alg: "argon2id", memorySize: 1024, iterations: 1, parallelism: 1 },
  });
  const engine = new CloudFolderSyncEngine({ storage, manager });
  return { storage, manager, engine };
}
const password = "private-test-password";
const dates = { createdAt: now, updatedAt: now };
const entry = (plainText: string) => journalEntrySchema.parse({
  ...dates, id: "entry", title: "private-title", content: { doc: { type: "doc" }, plainText },
  emotions: [], toReread: false,
});
async function setup() {
  const a = device(), b = device(), folder = new InMemoryCloudFolderAdapter();
  await a.manager.createVault(password);
  await a.manager.getRepo().put("journal_entry", journalEntrySchema, entry("private-text"));
  return { a, b, folder };
}


export { now, InMemoryCloudFolderAdapter, device, password, dates, entry, setup };
