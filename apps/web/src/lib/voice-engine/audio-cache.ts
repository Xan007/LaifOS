/** Two-tier (memory L1 + IndexedDB L2) cache for synthesized workout PCM clips. */

import { COUNTDOWN, WORKOUT_CUES } from '@laifos/core';
import { decryptPayload, encryptPayload, type AeadEnvelope } from '@laifos/crypto';
import { clearDecodedAudioCache } from './pcm-player';

const fixed = new Set([...COUNTDOWN, ...Object.values(WORKOUT_CUES), 'Diez segundos. Tres, dos, uno.']
  .map(line => line.toLowerCase()));

function isPublicClip(key: string) {
  const match = /^(?:fish:s3-pro(?:-free)?:[\w-]+|gemini:[\w-]+):\d\.\d{2}:(.+)$/.exec(key);
  if (!match) return false;
  const phrase = match[1]!;
  return fixed.has(phrase);
}

export function formatVoiceBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return String(Math.max(1, Math.round(bytes / 1024))) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

const DB_NAME = 'laifos-workout-voice-cache';
const STORE_NAME = 'clips';
const MAX_MEMORY_ENTRIES = 80;
const MAX_IDB_ENTRIES = 200;

interface CachedClipRecord {
  key: string;
  pcm?: ArrayBuffer;
  encrypted?: AeadEnvelope;
  size?: number;
  lastUsedAt: number;
}

let vaultKey: CryptoKey | undefined;

export function bindVoiceCache(key?: CryptoKey) {
  if (key === vaultKey) return;
  clearSessionAudio();
  vaultKey = key;
}

export const DYNAMIC_ENCRYPTED_SLOT = 'dynamic-encrypted';

// Use only the stock slot as an index. The exact spoken text is authenticated
// as AAD, never saved in the clear. An edited phrase invalidates the old clip.
function isAllowedPrivateSlot(cue?: string): boolean {
  if (!cue) return false;
  const lower = cue.toLowerCase();
  return fixed.has(lower) || /^cheer:\d+$/.test(lower);
}

async function resolveStorageSlot(key: string, cue?: string): Promise<string | null> {
  if (isPublicClip(key)) return key;
  if (!vaultKey || !cue) return null;
  if (isAllowedPrivateSlot(cue)) {
    const prefix = /^(?:fish:s3-pro(?:-free)?:[\w-]+|gemini:[\w-]+):\d\.\d{2}:/.exec(key)?.[0];
    return prefix ? 'private:' + prefix + cue.toLowerCase() : null;
  }
  if (cue === DYNAMIC_ENCRYPTED_SLOT) {
    if (typeof crypto === 'undefined' || !crypto.subtle?.digest) return null;
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode('laifos-voice-dyn|' + key),
    );
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    return 'private:dyn:' + hex;
  }
  return null;
}

const memoryCache = new Map<string, Uint8Array>();

export function buildVoiceCacheKey(
  provider: string,
  voiceId: string,
  text: string,
  speed = 1,
  deliveryStyle?: string,
): string {
  const cleanText = text.trim().toLowerCase().replace(/\s+/g, ' ');
  const cleanVoice = (voiceId || 'default').trim().toLowerCase();
  const cleanSpeed = Number.isFinite(speed) ? speed.toFixed(2) : '1.00';
  const cleanStyle = deliveryStyle?.trim().toLowerCase().replace(/\s+/g, ' ');
  return cleanStyle
    ? `${provider}:${cleanVoice}:${cleanSpeed}:${cleanText}@${cleanStyle}`
    : `${provider}:${cleanVoice}:${cleanSpeed}:${cleanText}`;
}

function setMemory(key: string, bytes: Uint8Array): void {
  if (memoryCache.has(key)) memoryCache.delete(key);
  memoryCache.set(key, bytes);
  if (memoryCache.size > MAX_MEMORY_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (oldest !== undefined) memoryCache.delete(oldest);
  }
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      // Older derived clips could contain private text even under a stock cue key.
      const req = indexedDB.open(DB_NAME, 3);
      req.onblocked = () => resolve(null);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (db.objectStoreNames.contains(STORE_NAME)) db.deleteObjectStore(STORE_NAME);
        db.createObjectStore(STORE_NAME, { keyPath: 'key' }).createIndex('lastUsedAt', 'lastUsedAt');
      };
      req.onsuccess = () => {
        req.result.onversionchange = () => req.result.close();
        resolve(req.result);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function getMemoryCachedClip(key: string): Uint8Array | null {
  const mem = memoryCache.get(key);
  if (!mem) return null;
  setMemory(key, mem);
  return mem;
}

export async function getCachedClip(key: string, storedOnly = false, cue?: string): Promise<Uint8Array | null> {
  const mem = storedOnly ? undefined : memoryCache.get(key);
  if (mem) {
    setMemory(key, mem);
    return mem;
  }

  const session = vaultKey;
  const slot = await resolveStorageSlot(key, cue);
  if (!slot || session !== vaultKey) return null;
  const record = await readRecord(slot);
  if (!record || session !== vaultKey) return null;
  try {
    const bytes = slot === key && record.pcm ? new Uint8Array(record.pcm)
      : session && record.encrypted ? await decryptPayload(session, record.encrypted, 'workout-audio|' + key) : null;
    if (!bytes || bytes.length < 64 || bytes.length % 2 || session !== vaultKey) return null;
    setMemory(key, bytes);
    return bytes;
  } catch {
    return null;
  }
}

async function readRecord(key: string): Promise<CachedClipRecord | null> {
  const db = await openCacheDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const rec = req.result as CachedClipRecord | undefined;
        resolve(rec ?? null);
      };
      req.onerror = () => resolve(null);
      tx.onabort = () => { db.close(); resolve(null); };
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function putCachedClip(key: string, pcm: Uint8Array, cue?: string): Promise<void> {
  if (pcm.byteLength < 64 || pcm.byteLength > 2 * 1024 * 1024) return;
  setMemory(key, pcm);
  const session = vaultKey;
  const slot = await resolveStorageSlot(key, cue);
  if (!slot || session !== vaultKey) return;
  const record: CachedClipRecord = { key: slot, lastUsedAt: Date.now(), size: pcm.byteLength };
  if (slot === key) record.pcm = toArrayBuffer(pcm);
  else if (session) {
    try { record.encrypted = await encryptPayload(session, pcm, 'workout-audio|' + key); }
    catch { return; }
  } else return;
  const db = await openCacheDb();
  if (session !== vaultKey) { db?.close(); return; }
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);

      const allReq = store.count();
      allReq.onsuccess = () => {
        if (allReq.result <= MAX_IDB_ENTRIES) return;
        const oldest = store.index('lastUsedAt').openKeyCursor();
        oldest.onsuccess = () => {
          if (oldest.result) store.delete(oldest.result.primaryKey);
        };
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function getVoiceAudioCacheStats(): Promise<{ count: number; bytes: number }> {
  const db = await openCacheDb();
  if (!db) {
    let bytes = 0;
    for (const val of memoryCache.values()) bytes += val.byteLength;
    return { count: memoryCache.size, bytes };
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = (req.result as CachedClipRecord[] | undefined) ?? [];
        const bytes = rows.reduce((sum, r) => sum + (r.size ?? r.pcm?.byteLength ?? 0), 0);
        resolve({ count: rows.length, bytes });
      };
      req.onerror = () => resolve({ count: memoryCache.size, bytes: 0 });
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
      resolve({ count: 0, bytes: 0 });
    }
  });
}

export function clearSessionAudio() {
  memoryCache.clear();
  clearDecodedAudioCache();
}

export async function deleteCachedClip(key: string, cue?: string): Promise<void> {
  memoryCache.delete(key);
  clearDecodedAudioCache();
  const slot = await resolveStorageSlot(key, cue);
  if (!slot) return;
  const db = await openCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slot);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = tx.onerror = () => { db.close(); resolve(); };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function clearVoiceAudioCache(): Promise<void> {
  clearSessionAudio();
  const db = await openCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
