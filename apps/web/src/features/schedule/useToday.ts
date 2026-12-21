import { useEffect, useState } from 'react';
import { civil } from './calendar';

export function useToday() {
  const [day, setDay] = useState(() => civil());
  useEffect(() => {
    const refresh = () => setDay(civil());
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return day;
}
