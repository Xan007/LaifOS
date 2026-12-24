import { SegmentedControl, Chip, IconButton, Button } from '../../components/ui/Controls';
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Timer, Pause, Square, Play } from 'lucide-react';

export function Clock() {
  const [minutes, choose] = useState(0);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [deadline, setDeadline] = useState<number>();
  const duration = minutes * 60_000;
  useEffect(() => {
    if (deadline === undefined) return;
    function tick() {
      if (document.hidden) return;
      const left = Math.max(0, deadline! - Date.now());
      setRemaining(left);
      if (!left) setDeadline(undefined);
    }
    const timer = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [deadline]);

  function toggle() {
    if (deadline !== undefined) {
      setRemaining(Math.max(0, deadline - Date.now()));
      setDeadline(undefined);
    } else {
      const left = remaining || duration;
      setRemaining(left);
      setDeadline(Date.now() + left);
    }
  }

  if (remaining === null)
    return (
      <div className="pl-clock">
        <SegmentedControl aria-label="Duración" className="pl-switch">
          <Timer size={16} />
          {[0, 5, 10, 15].map((n) => (
            <Chip key={n} aria-pressed={minutes === n} onClick={() => choose(n)}>
              {n ? n + ' min' : 'Sin tiempo'}
            </Chip>
          ))}
          {minutes > 0 && (
            <IconButton className="pl-start" onClick={toggle} aria-label="Iniciar">
              <Play size={17} />
            </IconButton>
          )}
        </SegmentedControl>
      </div>
    );

  const seconds = Math.ceil(remaining / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const running = deadline !== undefined;
  return (
    <motion.div
      className="pl-countdown"
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
    >
      <div className="pl-dial">
        <svg aria-hidden="true" viewBox="0 0 200 200" fill="none">
          <circle cx="100" cy="100" r="95" stroke="var(--line)" strokeWidth="5" />
          <circle
            className="pl-arc"
            cx="100"
            cy="100"
            r="95"
            pathLength="100"
            stroke="var(--accent)"
            strokeWidth="5"
            strokeLinecap="round"
            transform="rotate(-90 100 100)"
            strokeDasharray="100"
            strokeDashoffset={100 * (1 - remaining / duration)}
          />
          {Array.from({ length: 60 }, (_, i) => (
            <path
              key={i}
              d={i % 5 ? 'M100 15v2' : 'M100 14v6'}
              transform={'rotate(' + i * 6 + ' 100 100)'}
              stroke="currentColor"
              opacity={i % 5 ? 0.2 : 0.55}
              strokeLinecap="round"
            />
          ))}
        </svg>
        <span role="timer">
          {pad(Math.floor(seconds / 60))}:{pad(seconds % 60)}
        </span>
        <small role="status">{!remaining ? 'Tiempo cumplido' : running ? 'En marcha' : 'En pausa'}</small>
      </div>
      <div className="flex justify-center gap-3">
        <Button onClick={toggle}>
          {running ? <Pause size={15} /> : <Play size={15} />}
          {running ? 'Pausar' : remaining ? 'Reanudar' : 'Repetir'}
        </Button>
        <Button
          onClick={() => {
            setDeadline(undefined);
            setRemaining(null);
          }}
        >
          <Square size={13} />
          {remaining ? 'Detener' : 'Cerrar'}
        </Button>
      </div>
    </motion.div>
  );
}
