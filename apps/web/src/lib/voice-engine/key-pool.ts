/** In-memory API key rotation and cooldown pool for voice providers (never logs or exposes keys). */

import { VoiceProviderError } from './providers';

export type KeyPoolProvider = 'fish' | 'gemini';

interface KeyHealth {
  cooldownUntil: number;
}

const keyHealth = new Map<string, KeyHealth>();
const activeIndex = new Map<KeyPoolProvider, number>();

const AUTH_COOLDOWN_MS = 10 * 60_000;
const RATE_LIMIT_COOLDOWN_MS = 60_000;
const TRANSIENT_COOLDOWN_MS = 10_000;

function healthId(provider: KeyPoolProvider, key: string): string {
  return `${provider}:${key}`;
}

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
    // 400 / 404 / 422 are request or voice-id errors, not key failures.
    return { rotate: false, cooldownMs: 0 };
  }
  if (err instanceof Error && /TimeoutError|AbortError/.test(err.name)) {
    return { rotate: true, cooldownMs: TRANSIENT_COOLDOWN_MS };
  }
  return { rotate: true, cooldownMs: TRANSIENT_COOLDOWN_MS };
}

export function isProviderPoolCoolingDown(provider: KeyPoolProvider, keys: readonly string[]): boolean {
  if (keys.length === 0) return true;
  const now = Date.now();
  return keys.every((key) => (keyHealth.get(healthId(provider, key))?.cooldownUntil ?? 0) > now);
}

export function markVoiceKeyFailure(provider: KeyPoolProvider, key: string, cooldownMs: number): void {
  if (cooldownMs <= 0) return;
  keyHealth.set(healthId(provider, key), { cooldownUntil: Date.now() + cooldownMs });
}

export function clearVoiceKeyPool(): void {
  keyHealth.clear();
  activeIndex.clear();
}

/**
 * Runs `task` across `keys`, starting from the last healthy key and rotating
 * automatically on auth, quota, rate-limit, or transient upstream errors.
 */
export async function runWithVoiceKeyRotation<T>(
  provider: KeyPoolProvider,
  keys: readonly string[],
  task: (apiKey: string) => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (keys.length === 0) {
    throw new VoiceProviderError('No hay claves configuradas para este proveedor.', 401, 'NO_KEYS');
  }

  const now = Date.now();
  const start = (activeIndex.get(provider) ?? 0) % keys.length;
  const ordered: Array<{ key: string; idx: number; cooldownUntil: number }> = [];
  for (let offset = 0; offset < keys.length; offset += 1) {
    const idx = (start + offset) % keys.length;
    const key = keys[idx]!;
    const cooldownUntil = keyHealth.get(healthId(provider, key))?.cooldownUntil ?? 0;
    ordered.push({ key, idx, cooldownUntil });
  }

  const ready = ordered.filter((entry) => entry.cooldownUntil <= now);
  const candidates =
    ready.length > 0
      ? ready
      : [...ordered].sort((a, b) => a.cooldownUntil - b.cooldownUntil).slice(0, 1);

  let lastError: unknown;
  for (const candidate of candidates) {
    if (signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    try {
      const result = await task(candidate.key);
      keyHealth.delete(healthId(provider, candidate.key));
      activeIndex.set(provider, candidate.idx);
      return result;
    } catch (err) {
      if (signal?.aborted) throw err;
      lastError = err;
      const { rotate, cooldownMs } = classifyVoiceKeyError(err);
      if (cooldownMs > 0) markVoiceKeyFailure(provider, candidate.key, cooldownMs);
      if (!rotate) throw err;
      activeIndex.set(provider, (candidate.idx + 1) % keys.length);
    }
  }

  throw lastError;
}
