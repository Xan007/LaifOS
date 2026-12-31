/**
 * In-memory API key pool for voice providers (never logs or exposes keys).
 *
 * Keys are load-balanced: each call picks the healthy key with the fewest
 * in-flight requests, breaking ties by least recently used. Failures put a key
 * on an exponential cooldown, so many keys (ideally from different projects)
 * spread both traffic and quota instead of burning one key at a time.
 */

import { VoiceProviderError } from './providers';

export type KeyPoolProvider = 'fish' | 'gemini';

interface KeyHealth {
  cooldownUntil: number;
  /** Consecutive failures, drives exponential backoff. */
  strikes: number;
  inflight: number;
  lastUsed: number;
}

const keyHealth = new Map<string, KeyHealth>();

const AUTH_COOLDOWN_MS = 10 * 60_000;
const RATE_LIMIT_COOLDOWN_MS = 60_000;
const TRANSIENT_COOLDOWN_MS = 10_000;
const MAX_BACKOFF_FACTOR = 8;

let useClock = 0;

function healthId(provider: KeyPoolProvider, key: string): string {
  return `${provider}:${key}`;
}

function stats(provider: KeyPoolProvider, key: string): KeyHealth {
  const id = healthId(provider, key);
  let s = keyHealth.get(id);
  if (!s) {
    s = { cooldownUntil: 0, strikes: 0, inflight: 0, lastUsed: 0 };
    keyHealth.set(id, s);
  }
  return s;
}

const KEY_MESSAGE_RE = /api[_\s-]?key|quota|rate[\s_-]?limit|resource[_\s-]?exhausted|exceeded|billing|credit|balance|insufficient/i;

export function classifyVoiceKeyError(err: unknown): { rotate: boolean; cooldownMs: number } {
  if (err instanceof VoiceProviderError) {
    if (err.status === 401 || err.status === 402 || err.status === 403) {
      return { rotate: true, cooldownMs: AUTH_COOLDOWN_MS };
    }
    if (err.status === 429) {
      return { rotate: true, cooldownMs: RATE_LIMIT_COOLDOWN_MS };
    }
    if (err.status >= 500 || err.status === 408) {
      return { rotate: true, cooldownMs: TRANSIENT_COOLDOWN_MS };
    }
    if (KEY_MESSAGE_RE.test(err.message) || KEY_MESSAGE_RE.test(err.code)) {
      return { rotate: true, cooldownMs: AUTH_COOLDOWN_MS };
    }
    // 400 / 404 / 422 are request or voice-id errors, not key failures.
    return { rotate: false, cooldownMs: 0 };
  }
  return { rotate: true, cooldownMs: TRANSIENT_COOLDOWN_MS };
}

export function isProviderPoolCoolingDown(provider: KeyPoolProvider, keys: readonly string[]): boolean {
  if (keys.length === 0) return true;
  const now = Date.now();
  return keys.every((key) => (keyHealth.get(healthId(provider, key))?.cooldownUntil ?? 0) > now);
}

/** Number of keys currently usable, for UI and diagnostics. */
export function countReadyVoiceKeys(provider: KeyPoolProvider, keys: readonly string[]): number {
  const now = Date.now();
  return keys.filter((key) => (keyHealth.get(healthId(provider, key))?.cooldownUntil ?? 0) <= now).length;
}

export function markVoiceKeyFailure(provider: KeyPoolProvider, key: string, cooldownMs: number): void {
  if (cooldownMs <= 0) return;
  const s = stats(provider, key);
  s.strikes += 1;
  const factor = Math.min(MAX_BACKOFF_FACTOR, 2 ** (s.strikes - 1));
  s.cooldownUntil = Date.now() + cooldownMs * factor;
}

export function clearVoiceKeyPool(): void {
  keyHealth.clear();
  useClock = 0;
}

/**
 * Runs `task` on the least busy healthy key, rotating automatically to the next
 * one on auth, quota, rate-limit, or transient upstream errors.
 */
export async function runWithVoiceKeyRotation<T>(
  provider: KeyPoolProvider,
  keys: readonly string[],
  task: (apiKey: string) => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  const unique = [...new Set(keys)];
  if (unique.length === 0) {
    throw new VoiceProviderError('No hay claves configuradas para este proveedor.', 401, 'NO_KEYS');
  }

  const now = Date.now();
  const entries = unique.map((key, idx) => ({ key, idx, s: stats(provider, key) }));
  const byLoad = (a: (typeof entries)[number], b: (typeof entries)[number]) =>
    a.s.inflight - b.s.inflight || a.s.lastUsed - b.s.lastUsed || a.idx - b.idx;
  const ready = entries.filter((e) => e.s.cooldownUntil <= now).sort(byLoad);
  const candidates = ready.length > 0
    ? ready
    : [...entries].sort((a, b) => a.s.cooldownUntil - b.s.cooldownUntil).slice(0, 2);

  let lastError: unknown;
  for (const candidate of candidates) {
    if (signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
    const s = candidate.s;
    s.inflight += 1;
    s.lastUsed = ++useClock;
    try {
      const result = await task(candidate.key);
      s.cooldownUntil = 0;
      s.strikes = 0;
      return result;
    } catch (err) {
      if (signal?.aborted) throw err;
      lastError = err;
      const { rotate, cooldownMs } = classifyVoiceKeyError(err);
      if (cooldownMs > 0) markVoiceKeyFailure(provider, candidate.key, cooldownMs);
      if (!rotate) throw err;
    } finally {
      s.inflight = Math.max(0, s.inflight - 1);
    }
  }

  throw lastError;
}
