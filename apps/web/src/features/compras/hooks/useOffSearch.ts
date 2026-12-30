import { useCallback, useEffect, useRef, useState } from 'react';
import type { OffProduct } from '@laifos/core';
import { searchOff } from '../market';
import type { Vault } from '../types';

export type OffSearchStatus = 'idle' | 'loading' | 'ok' | 'empty' | 'error';

export function useOffSearch(
  vault: Vault | undefined,
  query: string,
  enabled = true,
  options?: { autoSearch?: boolean },
) {
  const autoSearch = options?.autoSearch ?? false;
  const [results, setResults] = useState<OffProduct[]>([]);
  const [status, setStatus] = useState<OffSearchStatus>('idle');
  const [degraded, setDegraded] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);

  const runSearch = useCallback(
    async (q: string) => {
      abortRef.current?.abort();
      const trimmed = q.trim();
      if (!enabled || trimmed.length < 2) {
        setResults([]);
        setStatus('idle');
        setDegraded(false);
        return;
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setStatus('loading');
      try {
        const res = await searchOff(vault, trimmed, { limit: 8, signal: controller.signal });
        if (controller.signal.aborted) return;
        setResults(res.results);
        setDegraded(res.degraded);
        if (res.degraded && res.results.length === 0) setStatus('error');
        else if (res.results.length === 0) setStatus('empty');
        else setStatus('ok');
      } catch {
        // Ignore aborted requests
      }
    },
    [vault, enabled],
  );

  useEffect(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const trimmed = query.trim();
    abortRef.current?.abort();
    setResults([]);
    setStatus('idle');
    setDegraded(false);
    if (!autoSearch || !enabled || trimmed.length < 2) {
      return;
    }
    timerRef.current = window.setTimeout(() => {
      void runSearch(trimmed);
    }, 450);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [query, enabled, autoSearch, runSearch]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const triggerNow = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    void runSearch(query);
  }, [query, runSearch]);

  return { results, status, loading: status === 'loading', degraded, triggerNow, retry: triggerNow };
}
