import type { AeadEnvelope, Argon2idParams, SealedBoxEnvelope } from "@laifos/crypto";
import type { EntityType } from "../schemas/vault.ts";

export interface SyncState {
  readonly serverUrl: string;
  readonly accountKey: string;
  readonly deviceId: string;
  readonly deviceLabel: string;
  readonly sessionToken: string;
  readonly sessionId: string;
  readonly sealedUploadToken?: string;
  readonly lastServerSeq: number;
  readonly lastSyncedAt: string | null;
  readonly totpEnabled: boolean;
}

export interface SyncOutboxItem {
  readonly recordId: string;
  readonly entityType: EntityType;
  readonly baseVersion: number;
  readonly queuedAt: string;
}

export interface ServerSyncRecord {
  readonly id: string;
  readonly entityType: EntityType;
  readonly version: number;
  readonly serverSeq: number;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly envelope: AeadEnvelope;
}

export interface ServerSealedItem {
  readonly id: string;
  readonly createdAt: string;
  readonly sealedBox: SealedBoxEnvelope;
}

export interface AuthParamsResponse {
  readonly salt: string;
  readonly kdfParams: Argon2idParams;
}

export interface AuthSessionResponse {
  readonly token: string;
  readonly sessionId: string;
  readonly expiresAt: string;
  readonly sealedUploadToken?: string;
  readonly vaultMeta: {
    readonly vaultId: string;
    readonly accountKey: string;
    readonly salt: string;
    readonly kdfParams: Argon2idParams;
    readonly sealedBoxPublicKey: string;
    readonly totpEnabled: boolean;
  };
}

export interface SessionListItem {
  readonly sessionId: string;
  readonly deviceId: string;
  readonly deviceLabel: string;
  readonly lastSeenAt: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly isCurrent: boolean;
}

export interface SyncPullResponse {
  readonly records: ServerSyncRecord[];
  readonly nextSeq: number;
  readonly hasMore: boolean;
}

export interface SyncPushResponse {
  readonly accepted: Array<{ id: string; version: number; serverSeq: number }>;
  readonly conflicts: Array<{ id: string; serverRecord: ServerSyncRecord }>;
  readonly serverSeq: number;
}

export interface SyncSummary {
  readonly pulled: number;
  readonly pushed: number;
  readonly conflictsResolved: number;
  readonly sealedImported: number;
  readonly lastServerSeq: number;
  readonly lastSyncedAt: string;
}
