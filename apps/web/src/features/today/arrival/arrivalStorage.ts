import type { ArrivalFrequency } from '@laifos/core';
import type { EntityProfile } from '@laifos/entities';
import type { ArrivalLens, DaySlot } from './types';

const SEEN_KEY = 'laifos.arrival.seen.v1';
const HOSTS_KEY = 'laifos.arrival.recent-hosts.v1';
const LENSES_KEY = 'laifos.arrival.recent-lenses.v1';

interface SeenRecord {
  date: string;
  slot: DaySlot;
}

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaySlot(date: Date): DaySlot {
  return date.getHours() < 14 ? 'morning' : 'evening';
}

function readStorage<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota or privacy mode errors */
  }
}

export function shouldShowArrival(frequency: ArrivalFrequency, now: Date = new Date()): boolean {
  if (frequency === 'manual') return false;
  const seen = readStorage<SeenRecord>(SEEN_KEY);
  const date = formatLocalDateKey(now);
  if (!seen) return true;
  if (frequency === 'daily') return seen.date !== date;
  const slot = getDaySlot(now);
  return seen.date !== date || seen.slot !== slot;
}

export function markArrivalSeen(now: Date = new Date()): void {
  writeStorage(SEEN_KEY, {
    date: formatLocalDateKey(now),
    slot: getDaySlot(now),
  } satisfies SeenRecord);
}

export function eligibleHosts(entities: readonly EntityProfile[], nowMs: number = Date.now()): EntityProfile[] {
  return entities.filter(
    (entity) =>
      !entity.deletedAt &&
      !entity.sleeping &&
      (!entity.hiddenUntil || Date.parse(entity.hiddenUntil) <= nowMs),
  );
}

export function readRecentHostIds(): string[] {
  const list = readStorage<unknown>(HOSTS_KEY);
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
}

export function rememberHostId(id: string): void {
  const next = [id, ...readRecentHostIds().filter((item) => item !== id)].slice(0, 12);
  writeStorage(HOSTS_KEY, next);
}

export function pickNextHost(
  entities: readonly EntityProfile[],
  excludeId?: string,
  nowMs: number = Date.now(),
  recentIds: readonly string[] = readRecentHostIds(),
): EntityProfile | null {
  const pool = eligibleHosts(entities, nowMs);
  if (pool.length === 0) return null;
  if (pool.length === 1) return pool[0];

  const withoutCurrent = excludeId ? pool.filter((e) => e.id !== excludeId) : pool;
  const candidates = withoutCurrent.length > 0 ? withoutCurrent : pool;

  const recentSet = new Set(recentIds.slice(0, Math.max(1, pool.length - 1)));
  const unseen = candidates.filter((e) => !recentSet.has(e.id));
  if (unseen.length > 0) {
    // Prefer an active entity first if available among unseen, otherwise rotate through the full cast.
    const activeUnseen = unseen.filter((e) => e.active);
    const bucket = activeUnseen.length > 0 && Math.abs(nowMs) % 2 === 0 ? activeUnseen : unseen;
    return bucket[Math.abs(Math.floor(nowMs / 1000)) % bucket.length];
  }

  // Pick the least recently used host so even large casts cycle evenly.
  const rank = (id: string) => {
    const idx = recentIds.indexOf(id);
    return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
  };
  const sorted = [...candidates].sort((a, b) => rank(b.id) - rank(a.id));
  return sorted[0];
}

export function readRecentLenses(): ArrivalLens[] {
  const list = readStorage<unknown>(LENSES_KEY);
  return Array.isArray(list) ? (list.filter((x): x is ArrivalLens => typeof x === 'string') as ArrivalLens[]) : [];
}

export function rememberLens(lens: ArrivalLens): void {
  const next = [lens, ...readRecentLenses().filter((item) => item !== lens)].slice(0, 4);
  writeStorage(LENSES_KEY, next);
}
