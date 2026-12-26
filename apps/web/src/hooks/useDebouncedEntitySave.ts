import { useCallback, useEffect, useMemo, useRef } from 'react';

export const LOCAL_AUTOSAVE_DEBOUNCE_MS = 1000;
export const LOCAL_AUTOSAVE_MAX_WAIT_MS = 5000;

export interface DebouncedEntitySaveOptions<T> {
  save: (id: string, payload: T) => Promise<void>;
  onStateChange?: (state: 'idle' | 'saving' | 'saved') => void;
  onError?: (id: string, error: unknown) => void;
  debounceMs?: number;
  maxWaitMs?: number;
}

interface PendingItem<T> {
  payload: T;
  fingerprint: string;
}

export class DebouncedEntitySaver<T> {
  private readonly debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly maxWaitTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly pending = new Map<string, PendingItem<T>>();
  private readonly inFlight = new Map<string, Promise<void>>();
  private readonly lastSavedFingerprint = new Map<string, string>();
  private readonly dirtyIds = new Set<string>();
  private disposed = false;

  constructor(private readonly options: DebouncedEntitySaveOptions<T>) {}

  private get debounceMs(): number {
    return this.options.debounceMs ?? LOCAL_AUTOSAVE_DEBOUNCE_MS;
  }

  private get maxWaitMs(): number {
    return this.options.maxWaitMs ?? LOCAL_AUTOSAVE_MAX_WAIT_MS;
  }

  private clearTimers(id: string): void {
    const debounce = this.debounceTimers.get(id);
    if (debounce !== undefined) {
      clearTimeout(debounce);
      this.debounceTimers.delete(id);
    }
    const maxWait = this.maxWaitTimers.get(id);
    if (maxWait !== undefined) {
      clearTimeout(maxWait);
      this.maxWaitTimers.delete(id);
    }
  }

  private notifyState(state: 'idle' | 'saving' | 'saved'): void {
    if (!this.disposed) this.options.onStateChange?.(state);
  }

  markSaved(id: string, fingerprint: string): void {
    this.lastSavedFingerprint.set(id, fingerprint);
  }

  isDirty(id: string): boolean {
    return (
      this.dirtyIds.has(id) ||
      this.pending.has(id) ||
      this.inFlight.has(id) ||
      this.debounceTimers.has(id) ||
      this.maxWaitTimers.has(id)
    );
  }

  schedule(id: string, payload: T, fingerprint: string): void {
    if (this.disposed) return;
    if (fingerprint === this.lastSavedFingerprint.get(id) && !this.dirtyIds.has(id)) {
      return;
    }

    this.dirtyIds.add(id);
    this.pending.set(id, { payload, fingerprint });
    this.notifyState('saving');

    const prevDebounce = this.debounceTimers.get(id);
    if (prevDebounce !== undefined) clearTimeout(prevDebounce);
    this.debounceTimers.set(
      id,
      setTimeout(() => {
        this.clearTimers(id);
        void this.startSave(id);
      }, this.debounceMs),
    );

    if (!this.maxWaitTimers.has(id)) {
      this.maxWaitTimers.set(
        id,
        setTimeout(() => {
          this.clearTimers(id);
          void this.startSave(id);
        }, this.maxWaitMs),
      );
    }
  }

  private startSave(id: string): Promise<void> {
    const existing = this.inFlight.get(id);
    if (existing) return existing;

    const item = this.pending.get(id);
    if (!item) {
      this.dirtyIds.delete(id);
      if (!this.hasActiveWork()) this.notifyState('saved');
      return Promise.resolve();
    }

    this.pending.delete(id);

    const run = async (): Promise<void> => {
      try {
        await this.options.save(id, item.payload);
        this.lastSavedFingerprint.set(id, item.fingerprint);
        if (!this.pending.has(id)) {
          this.dirtyIds.delete(id);
        }
      } catch (err) {
        this.options.onError?.(id, err);
      } finally {
        this.inFlight.delete(id);
        if (this.pending.has(id)) {
          await this.startSave(id);
        } else if (!this.hasActiveWork()) {
          this.notifyState('saved');
        }
      }
    };

    const promise = run();
    this.inFlight.set(id, promise);
    return promise;
  }

  private hasActiveWork(): boolean {
    return this.pending.size > 0 || this.inFlight.size > 0 || this.debounceTimers.size > 0;
  }

  async flush(id?: string): Promise<void> {
    if (id !== undefined) {
      this.clearTimers(id);
      await this.startSave(id);
      return;
    }
    const ids = new Set<string>([
      ...this.debounceTimers.keys(),
      ...this.maxWaitTimers.keys(),
      ...this.pending.keys(),
      ...this.inFlight.keys(),
    ]);
    await Promise.all([...ids].map((entityId) => this.flush(entityId)));
  }

  cancel(id: string): void {
    this.clearTimers(id);
    this.pending.delete(id);
    this.dirtyIds.delete(id);
    this.lastSavedFingerprint.delete(id);
  }

  cancelAll(): void {
    for (const timer of this.debounceTimers.values()) clearTimeout(timer);
    for (const timer of this.maxWaitTimers.values()) clearTimeout(timer);
    this.debounceTimers.clear();
    this.maxWaitTimers.clear();
    this.pending.clear();
    this.dirtyIds.clear();
  }

  // StrictMode replays effect setup after cleanup with the same memoized saver.
  activate(): void {
    this.disposed = false;
  }

  dispose(): void {
    this.disposed = true;
    this.cancelAll();
  }
}

export function useDebouncedEntitySave<T>(options: DebouncedEntitySaveOptions<T>) {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const saver = useMemo(
    () =>
      new DebouncedEntitySaver<T>({
        save: (id, payload) => optionsRef.current.save(id, payload),
        onStateChange: (state) => optionsRef.current.onStateChange?.(state),
        onError: (id, err) => optionsRef.current.onError?.(id, err),
        debounceMs: options.debounceMs,
        maxWaitMs: options.maxWaitMs,
      }),
    [options.debounceMs, options.maxWaitMs],
  );

  useEffect(() => {
    saver.activate();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void saver.flush();
    };
    const onPageHide = () => {
      void saver.flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      void saver.flush();
      saver.dispose();
    };
  }, [saver]);

  const schedule = useCallback(
    (id: string, payload: T, fingerprint: string) => saver.schedule(id, payload, fingerprint),
    [saver],
  );
  const flush = useCallback((id?: string) => saver.flush(id), [saver]);
  const cancel = useCallback((id: string) => saver.cancel(id), [saver]);
  const cancelAll = useCallback(() => saver.cancelAll(), [saver]);
  const isDirty = useCallback((id: string) => saver.isDirty(id), [saver]);
  const markSaved = useCallback(
    (id: string, fingerprint: string) => saver.markSaved(id, fingerprint),
    [saver],
  );

  return useMemo(
    () => ({ schedule, flush, cancel, cancelAll, isDirty, markSaved }),
    [schedule, flush, cancel, cancelAll, isDirty, markSaved],
  );
}
