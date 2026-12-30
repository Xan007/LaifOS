import { useEffect, useState } from 'react';
import { civil } from './calendar';

export function useToday() {
  const [day, setDay] = useState(() => civil());
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      const now = new Date();
      setDay(civil(now));
      const next = new Date(now);
      next.setHours(24, 0, 0, 0);
      timer = window.setTimeout(refresh, Math.min(30_000, next.getTime() - now.getTime()));
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return day;
}
