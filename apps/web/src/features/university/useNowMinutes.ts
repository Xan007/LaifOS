import { useEffect, useState } from 'react';

function readNowMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function useNowMinutes(): number {
  const [minutes, setMinutes] = useState(readNowMinutes);

  useEffect(() => {
    const refresh = () => setMinutes(readNowMinutes());
    const id = window.setInterval(refresh, 30_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return minutes;
}
