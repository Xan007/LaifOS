import { useEffect, useRef, useState } from 'react';
import NumberFlow, { NumberFlowGroup } from '@number-flow/react';
import { motion, useReducedMotion } from 'motion/react';
import { Pause, Play } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { TactileCheck } from '../../components/ui/TactileCheck';
import { timing } from '../../lib/motion';
import { formatCountdown, type StartDuration } from './startBridge';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

interface Props {
  stepText: string;
  durationMinutes: StartDuration;
  onFinish: (outcome: 'full' | 'minimal' | 'root') => void;
}

export function StartBridgeTimer({ stepText, durationMinutes, onFinish }: Props) {
  const reduced = useReducedMotion();
  const totalSeconds = durationMinutes * 60;
  const [remaining, setRemaining] = useState(totalSeconds);
  const [running, setRunning] = useState(true);
  const [done, setDone] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    setRemaining(totalSeconds);
    setRunning(true);
    setDone(false);
  }, [totalSeconds, stepText]);

  useEffect(() => {
    if (!running || done) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setDone(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, done]);

  useEffect(() => {
    const nav = typeof navigator !== 'undefined' ? (navigator as unknown as NavigatorWithWakeLock) : undefined;
    const wakeLock = nav?.wakeLock;
    let active = true;

    async function acquire() {
      if (!wakeLock || !running || done || document.visibilityState !== 'visible') return;
      try {
        const sentinel = await wakeLock.request('screen');
        if (!active) {
          await sentinel.release();
          return;
        }
        sentinelRef.current = sentinel;
      } catch {
        // Wake Lock is optional and may be denied on some browsers.
      }
    }

    function release() {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current) void current.release().catch(() => undefined);
    }

    function handleVisibility() {
      if (document.visibilityState === 'visible') void acquire();
      else release();
    }

    if (running && !done) void acquire();
    else release();

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      release();
    };
  }, [running, done]);

  const progress = totalSeconds > 0 ? Math.min(1, Math.max(0, (totalSeconds - remaining) / totalSeconds)) : 1;

  if (done) {
    return (
      <motion.div
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={timing.quick}
        className="space-y-5 text-center"
      >
        <div className="flex flex-col items-center gap-3 pt-2">
          <div className="grid size-12 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
            <TactileCheck checked={true} size={24} />
          </div>
          <p className="text-base font-semibold text-[var(--ink)]">Rompiste la barrera de inicio.</p>
          <p className="max-w-xs text-xs leading-relaxed text-[var(--ink-soft)]">
            Elige cómo quieres cerrar este momento, sin culpa.
          </p>
        </div>

        <div className="space-y-2">
          <Button
            type="button"
            variant="primary"
            onClick={() => onFinish('full')}
            className="flex min-h-12 w-full items-center justify-center rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)]"
          >
            Seguir y marcar Hoja completa
          </Button>
          <Button
            type="button"
            onClick={() => onFinish('minimal')}
            className="flex min-h-11 w-full items-center justify-center rounded-full bg-[var(--bg-inset)] px-5 text-sm font-medium text-[var(--ink)]"
          >
            Cerrar con Hoja mínima
          </Button>
          <button
            type="button"
            onClick={() => onFinish('root')}
            className="min-h-10 w-full cursor-pointer rounded-full px-4 text-xs text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
          >
            Hoy no pude, guardar en Raíces
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={timing.quick}
      className="space-y-6 text-center"
    >
      <p className="text-sm font-medium leading-relaxed text-[var(--ink)]">{stepText}</p>

      <div className="space-y-4">
        <div
          aria-label={`Tiempo restante ${formatCountdown(remaining)}`}
          className="inline-flex items-baseline justify-center text-5xl font-semibold tracking-tight text-[var(--ink)] tabular-nums"
        >
          <NumberFlowGroup>
            <NumberFlow value={Math.floor(remaining / 60)} format={{ minimumIntegerDigits: 2 }} />
            <span>:</span>
            <NumberFlow value={remaining % 60} format={{ minimumIntegerDigits: 2 }} />
          </NumberFlowGroup>
        </div>
        <div
          role="progressbar"
          aria-label="Progreso del arranque"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]"
        >
          <motion.div
            className="h-full w-full origin-left rounded-full bg-[var(--accent)]"
            initial={false}
            animate={{ scaleX: progress }}
            transition={reduced ? { duration: 0 } : { duration: 0.45, ease: 'easeOut' }}
          />
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 pt-1">
        <Button
          type="button"
          onClick={() => setRunning((prev) => !prev)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-4 text-xs font-medium text-[var(--ink)]"
        >
          {running ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
          <span>{running ? 'Pausar' : 'Reanudar'}</span>
        </Button>
        <Button
          type="button"
          variant="primary"
          onClick={() => {
            setRunning(false);
            setDone(true);
          }}
          className="min-h-11 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-ink)]"
        >
          Ya entré en ritmo
        </Button>
      </div>
    </motion.div>
  );
}
