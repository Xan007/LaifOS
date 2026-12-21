import { useEffect, useRef, useState } from 'react';
import { formatJournalAiError } from '../journalAi';

export function useJournalAnalysis<T>() {
  const current = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<T | null>(null);

  useEffect(() => () => {
    current.current?.abort();
    current.current = null;
  }, []);

  function stop() {
    current.current?.abort();
    current.current = null;
    setLoading(false);
  }

  async function run(request: (signal: AbortSignal) => Promise<T>) {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setLoading(true);
    setError(null);
    try {
      const response = await request(controller.signal);
      if (current.current === controller) setResult(response);
    } catch (err) {
      if (current.current === controller) setError(formatJournalAiError(err));
    } finally {
      if (current.current === controller) {
        current.current = null;
        setLoading(false);
      }
    }
  }

  return { loading, error, result, stop, run, setError, setResult };
}
