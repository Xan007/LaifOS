import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import type { Argon2idParams } from "@laifos/crypto";
import {
  boundarySchema,
  DEFAULT_USER_SETTINGS,
  habitSchema,
  IndexedDbVaultAdapter,
  journalEntrySchema,
  phraseSchema,
  planSchema,
  userSettingsSchema,
  VaultManager,
  type Boundary,
  type Habit,
  type JournalEntry,
  type Phrase,
  type Plan,
  type UserSettings,
} from "../src/index.ts";

const FAST_KDF: Argon2idParams = {
  v: 1,
  alg: "argon2id",
  memorySize: 1024,
  iterations: 1,
  parallelism: 1,
};

const NOW = "2026-12-20T06:00:00.000Z";
const adapters: IndexedDbVaultAdapter[] = [];

function createAdapter(suffix: string): IndexedDbVaultAdapter {
  const adapter = new IndexedDbVaultAdapter(`laifos-test-${suffix}-${crypto.randomUUID()}`);
  adapters.push(adapter);
  return adapter;
}

afterEach(async () => {
  for (const adapter of adapters.splice(0)) {
    await adapter.clearAll();
    await adapter.close();
  }
});

describe("VaultManager + Encrypted IndexedDB", () => {
  it("completes full lifecycle and stores zero plaintext in IndexedDB", async () => {
    const storage = createAdapter("lifecycle");
    const manager = new VaultManager(storage, { kdfParams: FAST_KDF });

    expect(await manager.hasVault()).toBe(false);
    await manager.createVault("mi-contraseña-segura");
    expect(await manager.hasVault()).toBe(true);
    expect(manager.isUnlocked()).toBe(true);

    const repo = manager.getRepo();
    const entry: JournalEntry = {
      id: "j-1",
      title: "Día de calma secreta",
      content: { doc: { type: "doc", content: [] }, plainText: "RESPIRO_PRIVADO_987" },
      emotions: ["calma"],
      toReread: true,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const habit: Habit = {
      id: "h-1",
      name: "Salir a caminar 10 min",
      type: "dual",
      positiveLabel: "Caminé",
      negativeLabel: "Me quedé quieto",
      schedule: "weekly",
      daysOfWeek: [0, 2, 4],
      reminderTime: "18:30",
      pinnedToToday: true,
      paused: false,
      order: 0,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const plan: Plan = {
      id: "p-1",
      title: "Ordenar el escritorio",
      cadence: "once",
      colorHue: 45,
      colorTint: 20,
      tapBehavior: "quick-fill",
      defaultFill: { ink: "#c99a5b" },
      stages: [
        {
          id: "st-1",
          title: "Inicio",
          steps: [
            {
              id: "step-1",
              text: "Recoger tazas",
              done: true,
              fill: { ink: "#86b38f" },
              substeps: [{ id: "sub-1", text: "Llevarlas a la cocina", done: true }],
            },
          ],
        },
      ],
      createdAt: NOW,
      updatedAt: NOW,
    };
    const phrase: Phrase = {
      id: "ph-1",
      text: "Un paso basta hoy",
      active: true,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const boundary: Boundary = {
      id: "b-1",
      category: "self",
      text: "No mirar el correo después de las 19:00",
      active: true,
      order: 0,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const settings: UserSettings = {
      ...DEFAULT_USER_SETTINGS,
      apiKeys: {
        claude: "sk-ant-SECRETO-LOCAL",
        klipy: "klipy-SECRETO-LOCAL",
      },
      updatedAt: NOW,
    };

    await repo.put("journal_entry", journalEntrySchema, entry);
    await repo.put("habit", habitSchema, habit);
    await repo.put("plan", planSchema, plan);
    await repo.put("phrase", phraseSchema, phrase);
    await repo.put("boundary", boundarySchema, boundary);
    await repo.put("user_settings", userSettingsSchema, settings);

    manager.lockVault();
    expect(manager.isUnlocked()).toBe(false);

    // Inspect raw IndexedDB records — nothing sensitive may appear in plaintext.
    const rawDump = JSON.stringify(await storage.listRecords());
    expect(rawDump).not.toContain("RESPIRO_PRIVADO_987");
    expect(rawDump).not.toContain("Día de calma secreta");
    expect(rawDump).not.toContain("Salir a caminar 10 min");
    expect(rawDump).not.toContain("Ordenar el escritorio");
    expect(rawDump).not.toContain("sk-ant-SECRETO-LOCAL");
    expect(rawDump).not.toContain("klipy-SECRETO-LOCAL");

    await expect(manager.unlockVault("contraseña-incorrecta")).rejects.toMatchObject({
      name: "CryptoError",
      code: "INVALID_PASSWORD",
    });

    await manager.unlockVault("mi-contraseña-segura");
    const unlockedRepo = manager.getRepo();
    expect(await unlockedRepo.get("journal_entry", journalEntrySchema, "j-1")).toEqual(entry);
    expect(await unlockedRepo.get("habit", habitSchema, "h-1")).toEqual(habit);
    expect(await unlockedRepo.get("plan", planSchema, "p-1")).toEqual(plan);
    expect(await unlockedRepo.get("phrase", phraseSchema, "ph-1")).toEqual(phrase);
    expect(await unlockedRepo.get("boundary", boundarySchema, "b-1")).toEqual(boundary);
    expect(await unlockedRepo.get("user_settings", userSettingsSchema, "settings")).toEqual(
      settings,
    );
  });

  it("blocks envelope swapping across records via strict AAD", async () => {
    const storage = createAdapter("aad");
    const manager = new VaultManager(storage, { kdfParams: FAST_KDF });
    await manager.createVault("aad-test-password");

    const repo = manager.getRepo();
    await repo.put("phrase", phraseSchema, {
      id: "ph-a",
      text: "Frase A",
      active: true,
      createdAt: NOW,
      updatedAt: NOW,
    });
    await repo.put("phrase", phraseSchema, {
      id: "ph-b",
      text: "Frase B",
      active: true,
      createdAt: NOW,
      updatedAt: NOW,
    });

    const recA = await storage.getRecord("ph-a");
    const recB = await storage.getRecord("ph-b");
    expect(recA).not.toBeNull();
    expect(recB).not.toBeNull();

    // Swap envelope from A into B's slot.
    await storage.putRecord({ ...recB!, envelope: recA!.envelope });

    await expect(repo.get("phrase", phraseSchema, "ph-b")).rejects.toMatchObject({
      name: "CryptoError",
      code: "AAD_MISMATCH",
    });
  });

  it("seals offline notes while locked and opens + clears them on unlock", async () => {
    const storage = createAdapter("offline");
    const manager = new VaultManager(storage, { kdfParams: FAST_KDF });
    await manager.createVault("offline-pass");
    manager.lockVault();

    await manager.sealOfflineQuickNote("nota rápida súper privada");
    const rawQueue = JSON.stringify(await storage.listOfflineQueue());
    expect(rawQueue).not.toContain("nota rápida súper privada");

    const result = await manager.unlockVault("offline-pass");
    expect(result.offlineNotes).toHaveLength(1);
    const saved = await manager.getRepo().list("journal_entry",journalEntrySchema);
    expect(saved.some(entry=>entry.content.plainText===result.offlineNotes[0]?.text)).toBe(true);
    expect(result.offlineNotes[0]?.text).toBe("nota rápida súper privada");
    expect(await storage.listOfflineQueue()).toHaveLength(0);
  });

  it("re-encrypts all records on changePassword and invalidates the old password", async () => {
    const storage = createAdapter("rekey");
    const manager = new VaultManager(storage, { kdfParams: FAST_KDF });
    await manager.createVault("old-pass");

    await manager.getRepo().put("phrase", phraseSchema, {
      id: "ph-keep",
      text: "Debe sobrevivir al cambio de contraseña",
      active: true,
      createdAt: NOW,
      updatedAt: NOW,
    });

    await manager.changePassword("old-pass", "new-strong-pass");
    manager.lockVault();

    await expect(manager.unlockVault("old-pass")).rejects.toMatchObject({
      code: "INVALID_PASSWORD",
    });

    await manager.unlockVault("new-strong-pass");
    const phrase = await manager.getRepo().get("phrase", phraseSchema, "ph-keep");
    expect(phrase?.text).toBe("Debe sobrevivir al cambio de contraseña");
  });

  it("exports master key for wrapping and unlocks with verified unwrapped master key", async () => {
    const storage = createAdapter("passkey-wrap");
    const manager = new VaultManager(storage, { kdfParams: FAST_KDF });
    await manager.createVault("passkey-master-pass");

    await manager.getRepo().put("phrase", phraseSchema, {
      id: "ph-bio",
      text: "Acceso rápido con huella",
      active: true,
      createdAt: NOW,
      updatedAt: NOW,
    });

    const wrappedMasterKey = manager.exportMasterKeyForWrapping();
    manager.lockVault();

    const wrongKey = wrappedMasterKey.slice();
    wrongKey[0] = wrongKey[0]! ^ 1;
    await expect(manager.unlockWithMasterKey(wrongKey)).rejects.toMatchObject({
      name: "CryptoError",
      code: "INVALID_PASSWORD",
    });

    await manager.unlockWithMasterKey(wrappedMasterKey);
    const phrase = await manager.getRepo().get("phrase", phraseSchema, "ph-bio");
    expect(phrase?.text).toBe("Acceso rápido con huella");
  });
});
