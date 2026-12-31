/**
 * In-memory API key rotation for AI providers. Spreads requests across every
 * configured key (round-robin) and parks keys that recently failed, so users
 * with many keys of the same provider use all of them. Keys are never logged.
 */

const cursors = new Map<string, number>();
const cooldowns = new Map<string, { until: number; strikes: number }>();

const MAX_BACKOFF_FACTOR = 8;

/** Cooldown base (ms) by HTTP status; 0 means the key is not at fault. */
export function aiKeyCooldownMs(status?: number): number {
  if (status === 401 || status === 402 || status === 403) return 10 * 60_000;
  if (status === 429) return 60_000;
  if (status === undefined || status >= 500 || status === 408) return 10_000;
  return 0;
}

/** Returns `keys` rotated to a fresh starting point, with cooling keys last. */
export function orderAiKeys(scope: string, keys: readonly string[]): string[] {
  const unique = [...new Set(keys)];
  if (unique.length <= 1) return unique;
  const start = (cursors.get(scope) ?? 0) % unique.length;
  cursors.set(scope, (start + 1) % unique.length);
  const rotated = unique.map((_key, i) => unique[(start + i) % unique.length]!);
  const now = Date.now();
  const until = (key: string) => cooldowns.get(`${scope}\u0000${key}`)?.until ?? 0;
  const ready = rotated.filter((key) => until(key) <= now);
  const cooling = rotated.filter((key) => until(key) > now).sort((a, b) => until(a) - until(b));
  return [...ready, ...cooling];
}

export function markAiKeyFailure(scope: string, key: string | undefined, baseCooldownMs: number): void {
  if (!key || baseCooldownMs <= 0) return;
  const id = `${scope}\u0000${key}`;
  const strikes = (cooldowns.get(id)?.strikes ?? 0) + 1;
  cooldowns.set(id, {
    until: Date.now() + baseCooldownMs * Math.min(MAX_BACKOFF_FACTOR, 2 ** (strikes - 1)),
    strikes,
  });
}

export function markAiKeySuccess(scope: string, key: string | undefined): void {
  if (key) cooldowns.delete(`${scope}\u0000${key}`);
}

export function resetAiKeyRotation(): void {
  cursors.clear();
  cooldowns.clear();
}
