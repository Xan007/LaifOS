import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import type { Argon2idParams } from "@laifos/crypto";
import { EntityProfile } from "@laifos/entities";
import {
  DEFAULT_USER_SETTINGS,
  campusSchema,
  stageSchema,
  academicTermSchema,
  exportReadableVault,
  exportVaultBackup,
  habitSchema,
  importVaultBackup,
  IndexedDbVaultAdapter,
  journalEntrySchema,
  phraseSchema,
  planSchema,
  userSettingsSchema,
  VaultManager,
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
  const adapter = new IndexedDbVaultAdapter(`laifos-backup-${suffix}-${crypto.randomUUID()}`);
  adapters.push(adapter);
  return adapter;
}

afterEach(async () => {
  for (const adapter of adapters.splice(0)) {
    await adapter.clearAll();
    await adapter.close();
  }
});

describe("vault backup (.laifos)", () => {
  it("exports, wipes IndexedDB, rejects wrong password, and restores 100% of records", async () => {
    const storage = createAdapter("roundtrip");
    const manager = new VaultManager(storage, { kdfParams: FAST_KDF });
    await manager.createVault("backup-secret");

    const repo = manager.getRepo();
    await repo.put("journal_entry", journalEntrySchema, {
      id: "j-backup",
      title: "Entrada respaldada",
      content: { doc: { type: "doc" }, plainText: "Todo intacto." },
      emotions: ["tranquilidad"],
      toReread: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    await repo.put("phrase", phraseSchema, {
      id: "ph-backup",
      text: "Despacio también se llega",
      active: true,
      createdAt: NOW,
      updatedAt: NOW,
    });

    const stage = stageSchema.parse({ id: "current-stage", title: "Etapa", start: "2027-01-01", end: "2027-02-01", updatedAt: NOW });
    const campus = campusSchema.parse({ id: "campus-private", classes: [], links: [], updatedAt: NOW });
    const term = academicTermSchema.parse({ id: "academic-term", start: stage.start, end: stage.end,
      periods: [{ start: stage.start, end: stage.end }], updatedAt: NOW });
    await repo.put("stage", academicTermSchema, term);
    await repo.put("stage", stageSchema, stage);
    await repo.put("campus", campusSchema, campus);
    const backupBytes = await exportVaultBackup(manager.getBackupContext());
    manager.lockVault();
    await storage.clearAll();
    expect(await manager.hasVault()).toBe(false);

    await expect(
      importVaultBackup(storage, "wrong-password", backupBytes, { kdfParams: FAST_KDF }),
    ).rejects.toMatchObject({
      name: "CryptoError",
      code: "INVALID_PASSWORD",
    });

    await importVaultBackup(storage, "backup-secret", backupBytes, { kdfParams: FAST_KDF });
    await manager.unlockVault("backup-secret");

    const restoredEntry = await manager.getRepo().get("journal_entry", journalEntrySchema, "j-backup");
    const restoredPhrase = await manager.getRepo().get("phrase", phraseSchema, "ph-backup");

    expect(await manager.getRepo().get("stage", academicTermSchema, term.id)).toEqual(term);
    expect(await manager.getRepo().get("stage", stageSchema, stage.id)).toEqual(stage);
    expect(await manager.getRepo().get("campus", campusSchema, campus.id)).toEqual(campus);
    expect(restoredEntry?.title).toBe("Entrada respaldada");
    expect(restoredPhrase?.text).toBe("Despacio también se llega");
  });

  it("round-trips full domain data (.laifos) and excludes secrets from readable export", async () => {
    const storage = createAdapter("full");
    const manager = new VaultManager(storage, { kdfParams: FAST_KDF });
    await manager.createVault("full-secret");
    const repo = manager.getRepo();

    await repo.put("journal_entry", journalEntrySchema, {
      id: "j-full",
      title: "Día intenso",
      content: { doc: { type: "doc" }, plainText: "Respiré hondo y salí a caminar." },
      emotions: ["cansancio", "alivio"],
      emotionCheckIns: [
        {
          emotion: "cansancio",
          signals: ["ojos pesados"],
          triggerTags: ["Reunión larga"],
          helpedBy: ["Caminar 10 minutos"],
          confirmedAt: NOW,
        },
      ],
      toReread: true,
      createdAt: NOW,
      updatedAt: NOW,
    });

    await repo.put("habit", habitSchema, {
      id: "h-full",
      name: "Agua",
      type: "dual",
      schedule: "free",
      pinnedToToday: true,
      paused: false,
      order: 0,
      roots: [
        { id: "r1", kind: "friction", text: "Se me olvida", status: "crossed", createdAt: NOW },
        { id: "r2", kind: "experiment", text: "Vaso en el escritorio", status: "working", parentId: "r1", createdAt: NOW },
      ],
      createdAt: NOW,
      updatedAt: NOW,
    });

    await repo.put("plan", planSchema, {
      id: "p-full",
      title: "Descanso semanal",
      cadence: "daily",
      colorHue: 150,
      tapBehavior: "open-canvas",
      stages: [
        {
          id: "s1",
          title: "Mañana",
          steps: [{ id: "st1", text: "Estirar", done: true }],
        },
      ],
      createdAt: NOW,
      updatedAt: NOW,
    });

    const blobBytes = new TextEncoder().encode("sprite-data");
    await repo.putBlob("entity-blob-1", blobBytes);
    await repo.put("entity", EntityProfile, {
      id: "trazos-1",
      name: "Trazos",
      active: true,
      movementMode: "wander",
      scale: "md",
      autonomyLevel: "balanced",
      respectDespejar: true,
      clips: {
        idle: {
          state: "idle",
          frameCount: 1,
          frameWidth: 256,
          frameHeight: 256,
          fps: 6,
          loop: true,
          spriteBlobId: "entity-blob-1",
        },
      },
      dialogues: [],
      createdAt: NOW,
      updatedAt: NOW,
    });

    await repo.put("user_settings", userSettingsSchema, {
      ...DEFAULT_USER_SETTINGS,
      updatedAt: NOW,
      apiKeys: { klipy: "SUPER-SECRET-KLIPY-KEY" },
    });

    const readable = await exportReadableVault(manager.getBackupContext(), { now: () => new Date(NOW) });
    expect(readable.markdown).toContain("Día intenso");
    expect(readable.markdown).toContain("Reunión larga");
    expect(readable.markdown).toContain("Caminar 10 minutos");
    expect(readable.markdown).toContain("Vaso en el escritorio");
    expect(readable.markdown).not.toContain("SUPER-SECRET-KLIPY-KEY");
    expect(readable.json).not.toContain("SUPER-SECRET-KLIPY-KEY");
    expect(readable.json).not.toContain("sealedBoxPrivateKey");

    const backupBytes = await exportVaultBackup(manager.getBackupContext());
    manager.lockVault();
    await storage.clearAll();
    await importVaultBackup(storage, "full-secret", backupBytes, { kdfParams: FAST_KDF });
    await manager.unlockVault("full-secret");

    const restored = manager.getRepo();
    expect((await restored.get("habit", habitSchema, "h-full"))?.roots).toHaveLength(2);
    expect((await restored.get("journal_entry", journalEntrySchema, "j-full"))?.emotionCheckIns?.[0]?.helpedBy).toEqual(["Caminar 10 minutos"]);
    expect((await restored.get("plan", planSchema, "p-full"))?.title).toBe("Descanso semanal");
    expect(await restored.getBlob("entity-blob-1")).toEqual(blobBytes);
    expect((await restored.get("user_settings", userSettingsSchema, "settings"))?.apiKeys?.klipy).toBe("SUPER-SECRET-KLIPY-KEY");
  });
});
