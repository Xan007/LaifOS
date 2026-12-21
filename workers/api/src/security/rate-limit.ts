import { hashToken } from "./server-crypto.ts";

interface Bucket {
  timestamps: number[];
}

const DEFAULT_WINDOW_MS = 5 * 60 * 1000;
const DEFAULT_MAX_ATTEMPTS = 12;

/**
 * Lightweight sliding-window rate limiter keyed by IP and accountKey.
 * Effective within a Worker isolate to blunt brute-force bursts on login/TOTP.
 */
export class InMemoryRateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private readonly windowMs: number;
  private readonly maxAttempts: number;

  constructor(windowMs = DEFAULT_WINDOW_MS, maxAttempts = DEFAULT_MAX_ATTEMPTS) {
    this.windowMs = windowMs;
    this.maxAttempts = maxAttempts;
  }

  check(key: string, nowMs = Date.now()): { allowed: boolean; retryAfterSec: number } {
    if (this.buckets.size >= 4096) this.buckets.clear();
    const cutoff = nowMs - this.windowMs;
    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

    if (bucket.timestamps.length >= this.maxAttempts) {
      const oldest = bucket.timestamps[0] ?? nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.buckets.set(key, bucket);
      return { allowed: false, retryAfterSec };
    }

    bucket.timestamps.push(nowMs);
    this.buckets.set(key, bucket);
    return { allowed: true, retryAfterSec: 0 };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}

export const authRateLimiter = new InMemoryRateLimiter();

export async function allowAttempt(db: D1Database, key: string, max = 12) {
  const bucket = await hashToken(key);
  if (!authRateLimiter.check(bucket).allowed) return false;
  const now = Date.now();
  const [, result] = await db.batch([
    db
      .prepare(
        "DELETE FROM auth_limits WHERE bucket IN (SELECT bucket FROM auth_limits WHERE until_ms <= ? LIMIT 32)",
      )
      .bind(now),
    db
      .prepare(
        `INSERT INTO auth_limits VALUES (?, ?, 1)
      ON CONFLICT(bucket) DO UPDATE SET attempts = attempts + 1
      WHERE attempts < ? RETURNING attempts`,
      )
      .bind(bucket, now + DEFAULT_WINDOW_MS, max),
  ]);
  return result?.results.length === 1;
}
