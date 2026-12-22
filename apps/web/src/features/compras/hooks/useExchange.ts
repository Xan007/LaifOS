import { useEffect, useState, useCallback } from 'react';
import { codes, exchange, readRates, type Currency } from '../currency';
const key = 'shopping-public-rates-v1';
function cached() {
  try {
    return readRates(JSON.parse(localStorage.getItem(key) ?? '[]'));
  } catch {
    return {};
  }
}
export function useExchange(preferred: Currency = 'COP', visible = false) {
  const [rates, set] = useState(cached);
  const [status, note] = useState('');
  const [attempt, retry] = useState(0);
  const request = useCallback(() => retry((i) => i + 1), []);
  const enabled = preferred !== 'COP' || visible || attempt > 0;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function refresh() {
      note('Actualizando tasa…');
      try {
        const host = 'api.frankfurter.dev';
        const url = new URL('/v2/rates', `https://${host}`);
        url.searchParams.set('base', 'USD');
        url.searchParams.set('quotes', codes.filter((c) => c !== 'USD').join(','));
        const response = await fetch(url, {
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          redirect: 'error',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]),
        });
        if (!response.ok) throw Error();
        const raw: unknown = await response.json();
        const next = readRates(raw);
        if (!next.COP || codes.some((code) => !next[code])) throw Error();
        if (controller.signal.aborted) return;
        set(next);
        note('');
        try {
          localStorage.setItem(
            key,
            JSON.stringify(
              codes.filter((c) => c !== 'USD' && next[c]).map((quote) => ({ base: 'USD', quote, ...next[quote] })),
            ),
          );
        } catch {
          /* Storage unavailable */
        }
      } catch {
        if (!controller.signal.aborted) note('No se pudo actualizar la tasa.');
      }
    }
    void refresh();
    const timer = setInterval(refresh, 6 * 3600000);
    window.addEventListener('online', refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener('online', refresh);
    };
  }, [enabled, attempt]);
  const fx = exchange(preferred, rates);
  return { ...(fx.available ? fx : exchange('COP', rates)), rates, status, request };
}
