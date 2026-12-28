import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/Controls';
import { DEFAULT_VOICE_WORKER_URL } from '../../lib/voice-engine/providers';

export function WorkerCheck({ base = DEFAULT_VOICE_WORKER_URL }: { base?: string }) {
  const [status, setStatus] = useState('');
  const [testing, setTesting] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    setStatus('');
    setTesting(false);
    return () => request.current?.abort();
  }, [base]);

  async function check() {
    const controller = new AbortController();
    request.current = controller;
    setTesting(true);
    setStatus('');
    const start = performance.now();
    try {
      const response = await fetch(base + '/api/v1/health', {
        credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]),
      });
      const data: unknown = response.ok ? await response.json() : null;
      if (!data || typeof data !== 'object' || !('ok' in data) || data.ok !== true ||
          !('service' in data) || data.service !== 'laifos-api') throw new Error();
      if (!controller.signal.aborted) setStatus('Conectado en ' + Math.round(performance.now() - start) + ' ms.');
    } catch {
      if (!controller.signal.aborted) setStatus('Sin conexión al Worker.');
    } finally {
      if (!controller.signal.aborted) setTesting(false);
    }
  }

  return (
    <div className="space-y-1 text-xs text-[var(--ink-soft)]">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <span className="break-all">{base}</span>
        <Button type="button" variant="quiet" disabled={testing} onClick={check} className="min-h-11 text-xs">
          {testing ? 'Comprobando…' : 'Probar Worker'}
        </Button>
      </div>
      <p role="status">{status || 'Sin claves ni consumo de IA.'}</p>
    </div>
  );
}
