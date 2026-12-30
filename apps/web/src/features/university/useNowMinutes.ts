import { useEffect, useState } from 'react';

function readNowMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function useNowMinutes(): number {
  const [minutes, setMinutes] = useState(readNowMinutes);

  useEffect(() => {
    let timer: number | undefined;
    function refresh() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      setMinutes(readNowMinutes());
      timer = window.setTimeout(refresh, 60_000 - Date.now() % 60_000);
    }
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return minutes;
}
