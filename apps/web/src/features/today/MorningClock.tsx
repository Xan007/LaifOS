import { useEffect, useState } from 'react';
import { FREE_MORNING_MS } from '@laifos/core';

export function MorningClock({ until, large = false }: { until: string; large?: boolean }) {
  const end = Date.parse(until);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const current = Date.now();
      setNow(current);
      const left = end - current;
      if (left > 0) timer = window.setTimeout(refresh, left % 1000 || 1000);
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [end]);
  const remaining = Math.max(0, Math.min(FREE_MORNING_MS, end - now));
  const seconds = Math.ceil(remaining / 1000);
  return (
    <span role="timer" aria-label="Tiempo libre restante" className={`inline-flex items-center tabular-nums ${large ? 'gap-4 text-5xl font-medium tracking-tight' : 'gap-2'}`}>
      <svg aria-hidden="true" viewBox="0 0 32 32" className={large ? 'size-8' : 'size-5'} fill="none" strokeWidth="2.5">
        <circle cx="16" cy="16" r="13" stroke="var(--line)" />
        <circle cx="16" cy="16" r="13" stroke="var(--accent)" strokeLinecap="round"
          transform="rotate(-90 16 16)" pathLength="1" strokeDasharray="1"
          strokeDashoffset={1 - remaining / FREE_MORNING_MS}
          className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-700 motion-safe:ease-linear" />
      </svg>
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </span>
  );
}
