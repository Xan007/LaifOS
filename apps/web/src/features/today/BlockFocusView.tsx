import { FocusScope } from '../../components/ui/FocusScope';
import { useBodyScrollLock } from '../../components/ui/hooks/useBodyScrollLock';
import { useEffect, useState } from 'react';
import { Check, ChevronDown, MessageCircle, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Bloom } from '../../components/ui/Completion';
import { Button } from '../../components/ui/Controls';
import { useImmersiveMode } from '../../lib/immersive-mode';
import { useBackHandler } from '../../lib/navigation-history';
import { SPRING_TACTILE, timing } from '../../lib/motion';
import { unlockWorkoutAudio } from '../../lib/voice-engine/pcm-player';
import { useSmartWakeLock } from '../training/hooks/useSmartWakeLock';
import { useBlockVoiceCoach } from './useBlockVoiceCoach';
import type { ShortBlock } from './useShortBlock';

const RING_SIZE = 248;
const RING_STROKE = 9;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function BlockFocusView({ timer }: { timer: ShortBlock }) {
  const reduced = useReducedMotion();
  const [now, setNow] = useState(Date.now);
  const { block, task, done, busy, error, toggle, stop, complete, dismiss, minimize } = timer;

  useImmersiveMode(true, 'short-block-focus');
  useBodyScrollLock(true);
  useBackHandler(true, minimize, 'short-block-focus');

  useEffect(() => {
    if (!block?.end || block.paused !== undefined || done) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 300);
    return () => window.clearInterval(id);
  }, [block, done]);

  const totalSec = (block?.minutes ?? 5) * 60;
  const remainingMs = done
    ? 0
    : Math.max(0, block?.paused ?? (block?.end ?? now) - now);
  const leftSec = Math.min(totalSec, Math.ceil(remainingMs / 1000));
  const elapsedSec = Math.max(0, totalSec - remainingMs / 1000);
  const progress = Math.min(1, Math.max(0, elapsedSec / Math.max(1, totalSec)));
  const dashOffset = RING_CIRCUMFERENCE * progress;
  const paused = block?.paused !== undefined;

  useSmartWakeLock({
    autoWake: Boolean(block && !done && !paused),
    manualLock: false,
    backgroundAlertAtMs: block && !done && !paused && remainingMs > 1500 ? block.end : null,
    alertTitle: 'Bloque corto',
    alertBody: 'Tiempo cumplido. Ya puedes parar.',
  });

  const title = task?.text || block?.title || 'Bloque de enfoque';
  const coach = useBlockVoiceCoach({
    active: Boolean(block),
    paused,
    done,
    title: task?.text || block?.title || '',
    minutes: block?.minutes ?? 5,
    elapsedSec,
    totalSec,
    voiceMode: block?.voiceMode ?? 'ai',
    startedAt: block?.startedAt,
  });

  if (!block) return null;

  const minsText = String(Math.floor(leftSec / 60)).padStart(2, '0');
  const secsText = String(leftSec % 60).padStart(2, '0');

  return (
    <FocusScope onClose={minimize}>
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Modo enfoque"
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: timing.leave }}
      transition={timing.reveal}
      className="fixed inset-0 z-[65] overflow-y-auto overscroll-contain flex flex-col justify-between bg-[var(--bg-canvas)] px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]"
    >
      {/* Top minimal bar */}
      <header className="sticky top-0 z-10 mx-auto flex w-full max-w-2xl items-center justify-between gap-3 bg-[var(--bg-canvas)]">
        <Button
          variant="quiet"
          className="-ml-3 inline-flex min-h-10 items-center gap-1.5 text-sm"
          onClick={minimize}
        >
          <ChevronDown size={18} />
          Minimizar
        </Button>

        {block.voiceMode !== 'off' && <Button
          variant="quiet"
          title={coach.engineLabel}
          className="-mr-3 inline-flex min-h-10 items-center gap-1.5 text-sm"
          onClick={() => {
            unlockWorkoutAudio();
            coach.toggleMute();
          }}
        >
          {coach.muted ? (
            <>
              <VolumeX size={17} />
              Silencio
            </>
          ) : (
            <>
              <Volume2 size={17} className="text-[var(--accent)]" />
              Voz
            </>
          )}
        </Button>}
      </header>

      {/* Center focus stage */}
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 py-4">
        <h1 className="max-w-[20ch] text-center text-2xl font-semibold tracking-[-0.025em] text-balance text-[var(--ink)] sm:text-3xl">
          {title}
        </h1>

        <button
          type="button"
          disabled={done}
          onClick={() => {
            unlockWorkoutAudio();
            toggle();
          }}
          aria-label={done ? 'Bloque completado' : paused ? 'Reanudar bloque' : 'Pausar bloque'}
          className="relative grid cursor-pointer place-items-center rounded-full disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus-ring)]"
          style={{ width: RING_SIZE, height: RING_SIZE }}
        >
          {done && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <div className="relative size-24">
                <Bloom color="var(--accent)" finish />
              </div>
            </div>
          )}

          <svg viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`} width={RING_SIZE} height={RING_SIZE} className="-rotate-90">
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke="var(--bg-inset)"
              strokeWidth={RING_STROKE}
            />
            <motion.circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              animate={{ strokeDashoffset: done ? RING_CIRCUMFERENCE : dashOffset }}
              transition={reduced ? { duration: 0 } : { duration: 0.25, ease: 'linear' }}
            />
          </svg>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-center">
            <span role="timer" className="text-[3.5rem] leading-none font-semibold tracking-tight tabular-nums text-[var(--ink)]">
              {minsText}:{secsText}
            </span>
            <span className="text-xs font-medium text-[var(--ink-soft)]">
              {done ? 'Tiempo cumplido' : paused ? 'Toca para seguir' : 'Toca para pausar'}
            </span>
          </div>
        </button>

        {/* AI Coach live caption */}
        <div className="flex min-h-[3.5rem] max-w-sm flex-col items-center justify-center gap-2 text-center" aria-live="polite">
          <AnimatePresence mode="wait">
            {coach.caption && (
              <motion.p
                key={coach.caption}
                initial={reduced ? { opacity: 0.7 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={timing.quick}
                className="text-sm leading-relaxed text-[var(--ink-soft)]"
              >
                {coach.caption}
              </motion.p>
            )}
          </AnimatePresence>
          {coach.speaking && !coach.muted && (
            <div className="flex h-3 items-end gap-1" aria-hidden>
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="w-1 rounded-full bg-[var(--accent)]"
                  animate={reduced ? { height: 6 } : { height: [4, 12, 5] }}
                  transition={{
                    duration: 0.7,
                    repeat: Infinity,
                    delay: i * 0.14,
                    ease: 'easeInOut',
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Bottom controls */}
      <footer className="mx-auto flex w-full max-w-sm flex-col items-center gap-3">
        {error && <p role="alert" className="text-xs font-medium text-[var(--danger)]">{error}</p>}
        {done ? (
          <div className="flex w-full flex-wrap items-center justify-center gap-2.5">
            {task ? (
              <>
                <Button
                  variant="primary"
                  disabled={busy}
                  className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 text-sm"
                  onClick={() => { coach.stop(); void complete(); }}
                >
                  <Check size={16} />
                  Sí, terminé
                </Button>
                <Button
                  variant="quiet"
                  disabled={busy}
                  className="min-h-12 bg-[var(--bg-inset)] px-5 text-sm text-[var(--ink)]"
                  onClick={() => { coach.stop(); dismiss(); }}
                >
                  Queda algo
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                disabled={busy}
                className="min-h-12 px-8 text-sm"
                onClick={() => { coach.stop(); dismiss(); }}
              >
                Listo, parar
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Button
              variant="primary"
              className="inline-flex min-h-12 items-center gap-2 px-6 text-sm"
              onClick={() => {
                unlockWorkoutAudio();
                toggle();
              }}
            >
              {paused ? <Play size={16} fill="currentColor" /> : <Pause size={16} />}
              {paused ? 'Seguir' : 'Pausar'}
            </Button>
            {block.voiceMode !== 'off' && <Button
              variant="quiet"
              className="inline-flex min-h-12 items-center gap-1.5 bg-[var(--bg-inset)] px-4 text-sm text-[var(--ink)]"
              onClick={() => {
                unlockWorkoutAudio();
                coach.speakNudge();
              }}
            >
              <motion.span whileTap={reduced ? undefined : { scale: 0.9 }} transition={SPRING_TACTILE} className="inline-flex">
                <MessageCircle size={15} className="text-[var(--accent)]" />
              </motion.span>
              Háblame
            </Button>}
            <Button
              variant="quiet"
              className="min-h-12 px-4 text-sm"
              onClick={() => { coach.stop(); stop(); }}
            >
              Terminar
            </Button>
          </div>
        )}
      </footer>
    </motion.div>
    </FocusScope>
  );
}
