import { computeRateLimitBackoffMs, isRateLimitError } from '@laifos/core';

export const SYNC_QUIET_WINDOW_MS = 9_000;
export const SYNC_MAX_WAIT_MS = 60_000;
export const SYNC_COOLDOWN_MS = 25_000;
export const SYNC_VISIBILITY_STALE_MS = 45_000;

export interface SyncSchedulerOptions {
  runSync: () => Promise<void>;
  onRateLimitChange?: (untilMs: number | null) => void;
  quietWindowMs?: number;
  maxWaitMs?: number;
  cooldownMs?: number;
  visibilityStaleMs?: number;
  now?: () => number;
  random?: () => number;
}

/**
 * Decouples local IndexedDB writes from cloud uploads with:
 * - Quiet window (9s default) after the last local write
 * - maxWait (60s default) so long sessions still checkpoint
 * - Minimum cooldown (25s default) between automatic runs
 * - Single-flight mutex (at most 1 sync in flight + 1 pending follow-up)
 * - Exponential backoff with jitter (or Retry-After) on HTTP 429 / 503
 */
export class SyncScheduler {
  private quietTimer: ReturnType<typeof setTimeout> | null = null;
  private maxWaitTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private inFlight: Promise<void> | null = null;
  private followUpPending = false;
  private lastAutoSyncAt = 0;
  private lastCompletedSyncAt = 0;
  private rateLimitAttempt = 0;
  private rateLimitUntil: number | null = null;
  private disposed = false;

  constructor(private readonly options: SyncSchedulerOptions) {}

  private get quietWindowMs(): number {
    return this.options.quietWindowMs ?? SYNC_QUIET_WINDOW_MS;
  }

  private get maxWaitMs(): number {
    return this.options.maxWaitMs ?? SYNC_MAX_WAIT_MS;
  }

  private get cooldownMs(): number {
    return this.options.cooldownMs ?? SYNC_COOLDOWN_MS;
  }

  private get visibilityStaleMs(): number {
    return this.options.visibilityStaleMs ?? SYNC_VISIBILITY_STALE_MS;
  }

  private now(): number {
    return this.options.now ? this.options.now() : Date.now();
  }

  private clearScheduleTimers(): void {
    if (this.quietTimer !== null) {
      clearTimeout(this.quietTimer);
      this.quietTimer = null;
    }
    if (this.maxWaitTimer !== null) {
      clearTimeout(this.maxWaitTimer);
      this.maxWaitTimer = null;
    }
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private setRateLimitUntil(until: number | null): void {
    this.rateLimitUntil = until;
    if (!this.disposed) this.options.onRateLimitChange?.(until);
  }

  getRateLimitUntil(): number | null {
    return this.rateLimitUntil;
  }

  notifyLocalChange(): void {
    if (this.disposed) return;

    if (this.quietTimer !== null) clearTimeout(this.quietTimer);
    this.quietTimer = setTimeout(() => {
      this.clearScheduleTimers();
      void this.triggerAuto();
    }, this.quietWindowMs);

    if (this.maxWaitTimer === null) {
      this.maxWaitTimer = setTimeout(() => {
        this.clearScheduleTimers();
        void this.triggerAuto();
      }, this.maxWaitMs);
    }
  }

  private scheduleRetry(delayMs: number): void {
    if (this.disposed) return;
    this.clearRetryTimer();
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.triggerAuto();
    }, Math.max(0, delayMs));
  }

  private triggerAuto(): Promise<void> {
    if (this.disposed) return Promise.resolve();
    const current = this.now();

    if (this.rateLimitUntil !== null && current < this.rateLimitUntil) {
      this.scheduleRetry(this.rateLimitUntil - current);
      return Promise.resolve();
    }

    const sinceLast = this.lastAutoSyncAt === 0 ? this.cooldownMs : current - this.lastAutoSyncAt;
    if (sinceLast < this.cooldownMs) {
      this.scheduleRetry(this.cooldownMs - sinceLast);
      return Promise.resolve();
    }

    return this.execute(false);
  }

  triggerIfStale(options: { hasPendingChanges?: boolean; staleMs?: number } = {}): Promise<void> {
    if (this.disposed) return Promise.resolve();
    const current = this.now();
    if (this.rateLimitUntil !== null && current < this.rateLimitUntil) {
      this.scheduleRetry(this.rateLimitUntil - current);
      return Promise.resolve();
    }
    if (options.hasPendingChanges) {
      return this.triggerAuto();
    }
    if (this.inFlight) {
      return this.inFlight;
    }
    const staleMs = options.staleMs ?? this.visibilityStaleMs;
    const lastSync = Math.max(this.lastCompletedSyncAt, this.lastAutoSyncAt);
    if (lastSync > 0 && current - lastSync < staleMs) {
      return Promise.resolve();
    }
    this.clearScheduleTimers();
    this.clearRetryTimer();
    return this.execute(false);
  }

  triggerNow(options: { force?: boolean } = {}): Promise<void> {
    if (this.disposed) return Promise.resolve();
    if (!options.force) {
      const current = this.now();
      if (this.rateLimitUntil !== null && current < this.rateLimitUntil) {
        this.scheduleRetry(this.rateLimitUntil - current);
        return Promise.resolve();
      }
    }
    this.clearScheduleTimers();
    this.clearRetryTimer();
    return this.execute(Boolean(options.force));
  }

  private execute(force: boolean): Promise<void> {
    if (this.inFlight) {
      this.followUpPending = true;
      return this.inFlight;
    }

    const run = async (): Promise<void> => {
      if (!force) {
        this.lastAutoSyncAt = this.now();
      } else {
        this.lastAutoSyncAt = this.now();
      }
      try {
        await this.options.runSync();
        const finishedAt = this.now();
        this.lastCompletedSyncAt = finishedAt;
        this.lastAutoSyncAt = finishedAt;
        this.rateLimitAttempt = 0;
        if (this.rateLimitUntil !== null) {
          this.setRateLimitUntil(null);
        }
      } catch (err) {
        if (isRateLimitError(err)) {
          const delayMs = computeRateLimitBackoffMs(
            this.rateLimitAttempt,
            err.retryAfterSeconds,
            this.options.random,
          );
          this.rateLimitAttempt += 1;
          this.setRateLimitUntil(this.now() + delayMs);
          this.scheduleRetry(delayMs);
        }
      } finally {
        this.inFlight = null;
        if (this.followUpPending && !this.disposed) {
          this.followUpPending = false;
          void this.triggerAuto();
        }
      }
    };

    const promise = run();
    this.inFlight = promise;
    return promise;
  }

  dispose(): void {
    this.disposed = true;
    this.clearScheduleTimers();
    this.clearRetryTimer();
    this.followUpPending = false;
  }
}
