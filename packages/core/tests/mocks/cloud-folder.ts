import {
  CloudFolderSyncEngine,
  IndexedDbVaultAdapter,
  VaultManager,
  journalEntrySchema,
  type CloudFolderAdapter,
} from "../../src/index.ts";
class SimulatedDropboxAdapter implements CloudFolderAdapter {
  files = new Map<string, Uint8Array>();
  counts = { listFiles: 0, readFile: 0, writeFile: 0, deleteFile: 0, deleteFiles: 0 };
  resetCounts() {
    this.counts = { listFiles: 0, readFile: 0, writeFile: 0, deleteFile: 0, deleteFiles: 0 };
  }
  async listFiles(prefix = "") {
    this.counts.listFiles++;
    const now = new Date().toISOString();
    return [...this.files]
      .filter(([path]) => path.startsWith(prefix))
      .reverse()
      .map(([path, bytes]) => ({ id: path, path, modifiedAt: now, size: bytes.length }));
  }
  async writeFile(path: string, bytes: Uint8Array) {
    this.counts.writeFile++;
    if (this.files.has(path)) throw new Error("Duplicate");
    this.files.set(path, bytes.slice());
    return { id: path, path, size: bytes.length, modifiedAt: new Date().toISOString() };
  }
  async readFile(path: string) {
    this.counts.readFile++;
    return this.files.get(path)!.slice();
  }
  async deleteFile(path: string) {
    this.counts.deleteFile++;
    this.files.delete(path);
  }
  async deleteFiles(paths: readonly string[]) {
    this.counts.deleteFiles++;
    for (const p of paths) this.files.delete(p);
  }
}
function makeDevice() {
  const storage = new IndexedDbVaultAdapter(crypto.randomUUID());
  const manager = new VaultManager(storage, {
    kdfParams: { v: 1, alg: "argon2id", memorySize: 1024, iterations: 1, parallelism: 1 },
  });
  const engine = new CloudFolderSyncEngine({ storage, manager });
  return { storage, manager, engine };
}
const password = "compaction-test-password";
const mkEntry = (id: string, text: string, updatedAt = new Date().toISOString()) =>
  journalEntrySchema.parse({
    id,
    title: `Entry ${id}`,
    content: { doc: { type: "doc" }, plainText: text },
    emotions: [],
    toReread: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt,
  });

export { SimulatedDropboxAdapter, makeDevice, password, mkEntry };
