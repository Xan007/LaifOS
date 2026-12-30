import { useEffect, useRef, useState } from 'react';
import { Dices, Minus, Plus } from 'lucide-react';
import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { Bloom } from '../../components/ui/Completion';
import { Button, Chip, IconButton, Input } from '../../components/ui/Controls';
import { SPRING_TACTILE } from '../../lib/motion';
import { playWheelLand, playWheelTick, triggerHaptic } from '../../lib/sound-haptics';
import {
  MAX_RANDOM_BLOCK_MINUTES,
  MIN_RANDOM_BLOCK_MINUTES,
  buildSlotStrip,
  clampBlockMax,
  pickSlotFinish,
  randomBlockMinutes,
  rollVerdict,
} from './blockTasks';

const QUICK_MAX = [10, 20, 30, 45] as const;
const ROW_HEIGHT = 38;
const TRAVEL_SLOTS = 38;
const SPIN_EASE = [0.06, 0.92, 0.14, 1] as const;

type ReelValue = number | null;

export function BlockRandomizer({
  maxFree,
  minutes,
  onChangeMax,
  onSelectMinutes,
  onRollStateChange,
}: {
  maxFree: number;
  minutes: number;
  onChangeMax: (next: number) => void;
  onSelectMinutes: (next: number) => void;
  onRollStateChange?: (state: { hasRolled: boolean; spinning: boolean }) => void;
}) {
  const reduced = useReducedMotion();
  const reelY = useMotionValue(0);
  const controlsRef = useRef<ReturnType<typeof animate> | null>(null);
  const hangTimerRef = useRef<number | null>(null);
  const lastTickIdxRef = useRef(1);
  const mountedRef = useRef(true);

  const [strip, setStrip] = useState<ReelValue[]>(() => [Math.min(maxFree, 12), null, 2]);
  const [settledMinutes, setSettledMinutes] = useState(minutes);
  const [hasRolled, setHasRolled] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [landId, setLandId] = useState(0);
  const [spinCount, setSpinCount] = useState(0);

  function stopSpin() {
    controlsRef.current?.stop();
    controlsRef.current = null;
    if (hangTimerRef.current !== null) {
      window.clearTimeout(hangTimerRef.current);
      hangTimerRef.current = null;
    }
  }

  function finishLand(target: number, maxCap: number, seed: number) {
    if (!mountedRef.current) return;
    setSettledMinutes(target);
    setHasRolled(true);
    setSpinning(false);
    setLandId((id) => id + 1);
    onSelectMinutes(target);
    onRollStateChange?.({ hasRolled: true, spinning: false });
    const verdict = rollVerdict(target, maxCap, seed);
    playWheelLand(verdict.lucky);
    triggerHaptic('medium');
  }

  function startSpin(targetMax: number, avoidPrevious?: number) {
    stopSpin();
    const clampedMax = clampBlockMax(targetMax);
    const finalTarget = randomBlockMinutes(clampedMax, hasRolled ? avoidPrevious : undefined);
    const finish = pickSlotFinish();
    const nextSeed = spinCount + 1;
    setSpinCount(nextSeed);

    if (reduced || clampedMax <= MIN_RANDOM_BLOCK_MINUTES) {
      setStrip([clampedMax, finalTarget, MIN_RANDOM_BLOCK_MINUTES]);
      reelY.set(0);
      finishLand(finalTarget, clampedMax, nextSeed);
      return;
    }

    const startVal = hasRolled ? settledMinutes : Math.min(clampedMax, 5);
    const nextStrip = buildSlotStrip(clampedMax, startVal, finalTarget, TRAVEL_SLOTS);
    const endY = -(nextStrip.length - 3) * ROW_HEIGHT;
    const totalTicks = nextStrip.length - 3;
    const teaseY =
      finish.style === 'overshoot'
        ? endY - ROW_HEIGHT * finish.offsetFraction
        : finish.style === 'undershoot'
          ? endY + ROW_HEIGHT * finish.offsetFraction
          : endY;

    setStrip(nextStrip);
    reelY.set(0);
    lastTickIdxRef.current = 1;
    setSpinning(true);
    onRollStateChange?.({ hasRolled, spinning: true });

    controlsRef.current = animate(reelY, teaseY, {
      duration: finish.duration,
      ease: SPIN_EASE,
      onUpdate: (latest) => {
        const idx = Math.round(-latest / ROW_HEIGHT) + 1;
        if (idx > lastTickIdxRef.current && idx <= nextStrip.length - 1) {
          lastTickIdxRef.current = idx;
          const progress = Math.min(1, Math.max(0, (idx - 1) / totalTicks));
          playWheelTick(progress);
          triggerHaptic('selection');
        }
      },
      onComplete: () => {
        if (!mountedRef.current) return;
        if (finish.style === 'clean') {
          controlsRef.current = null;
          finishLand(finalTarget, clampedMax, nextSeed);
          return;
        }
        // Suspenseful pause slightly past/short of the line, then tactile snap into place.
        hangTimerRef.current = window.setTimeout(() => {
          hangTimerRef.current = null;
          if (!mountedRef.current) return;
          playWheelTick(1);
          triggerHaptic('selection');
          controlsRef.current = animate(reelY, endY, {
            type: 'spring',
            stiffness: 300,
            damping: 18,
            mass: 0.9,
            restDelta: 0.5,
            restSpeed: 2,
            onComplete: () => {
              controlsRef.current = null;
              finishLand(finalTarget, clampedMax, nextSeed);
            },
          });
        }, finish.hangMs);
      },
    });
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopSpin();
    };
  }, []);

  function handleMaxChange(raw: number) {
    const next = clampBlockMax(raw);
    stopSpin();
    onChangeMax(next);
    setHasRolled(false);
    setSpinning(false);
    setLandId(0);
    setStrip([Math.min(next, 12), null, 2]);
    reelY.set(0);
    onRollStateChange?.({ hasRolled: false, spinning: false });
  }

  const verdict = rollVerdict(settledMinutes, maxFree, spinCount);
  const landed = !spinning && hasRolled && landId > 0;

  return (
    <div className="grid min-w-0 gap-2.5 border-t border-[var(--line)] pt-2.5">
      {/* Single compact row: max stepper + 4 slim quick chips */}
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="text-xs font-medium text-[var(--ink-soft)]">Máx.</span>
          <div className="flex w-28 min-w-0 shrink-0 items-center gap-0.5 overflow-hidden rounded-full bg-[var(--bg-inset)] px-0.5 py-0.5">
            <IconButton
              variant="compact"
              className="!min-h-8 !min-w-8 shrink-0"
              aria-label="Restar 5 minutos"
              disabled={maxFree <= MIN_RANDOM_BLOCK_MINUTES}
              onClick={() => handleMaxChange(maxFree - 5)}
            >
              <Minus size={12} />
            </IconButton>
            <Input
              aria-label="Minutos máximos disponibles"
              inputMode="numeric"
              maxLength={2}
              className="w-0 min-w-0 flex-1 bg-transparent text-center text-xs font-semibold tabular-nums text-[var(--ink)]"
              value={String(maxFree)}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '');
                if (!digits) return;
                handleMaxChange(Math.min(MAX_RANDOM_BLOCK_MINUTES, Number(digits)));
              }}
            />
            <IconButton
              variant="compact"
              className="!min-h-8 !min-w-8 shrink-0"
              aria-label="Sumar 5 minutos"
              disabled={maxFree >= MAX_RANDOM_BLOCK_MINUTES}
              onClick={() => handleMaxChange(maxFree + 5)}
            >
              <Plus size={12} />
            </IconButton>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Máximo rápido">
          {QUICK_MAX.map((preset) => (
            <Chip
              key={preset}
              aria-pressed={maxFree === preset}
              className="!min-h-8 !min-w-8 rounded-full bg-[var(--bg-inset)] px-2 text-[11px] font-medium tabular-nums text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
              onClick={() => handleMaxChange(preset)}
            >
              {preset}
            </Chip>
          ))}
        </div>
      </div>

      {/* Compact horizontal roulette stage */}
      <div className="flex min-w-0 items-center justify-between gap-3 rounded-2xl bg-[var(--bg-inset)] px-3 py-2.5">
        <div
          role="button"
          tabIndex={0}
          aria-label="Girar el rodillo de tiempo"
          onClick={() => startSpin(maxFree, minutes)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              startSpin(maxFree, minutes);
            }
          }}
          className="relative w-40 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg-canvas)] select-none"
          style={{ height: ROW_HEIGHT * 3 }}
        >
          <div
            aria-hidden
            className={`pointer-events-none absolute inset-x-1.5 top-1/2 z-10 -translate-y-1/2 rounded-lg border transition-colors duration-200 ${
              landed
                ? 'border-[var(--accent)] bg-[color-mix(in_oklch,var(--accent)_9%,transparent)]'
                : 'border-[var(--line)] bg-[color-mix(in_oklch,var(--bg-inset)_42%,transparent)]'
            }`}
            style={{ height: ROW_HEIGHT - 4 }}
          />
          <svg
            aria-hidden
            viewBox="0 0 10 12"
            className="pointer-events-none absolute top-1/2 left-0.5 z-20 h-2.5 w-2 -translate-y-1/2 text-[var(--accent)]"
          >
            <path d="M0 0 L10 6 L0 12 Z" fill="currentColor" />
          </svg>
          <svg
            aria-hidden
            viewBox="0 0 10 12"
            className="pointer-events-none absolute top-1/2 right-0.5 z-20 h-2.5 w-2 -translate-y-1/2 text-[var(--accent)]"
          >
            <path d="M10 0 L0 6 L10 12 Z" fill="currentColor" />
          </svg>

          {landed && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
              <div className="relative size-12">
                <Bloom key={landId} color="var(--accent)" finish={verdict.lucky} />
              </div>
            </div>
          )}

          <div className="h-full w-full [mask-image:linear-gradient(to_bottom,transparent,black_28%,black_72%,transparent)]">
            <motion.div style={{ y: reelY }} className="will-change-transform">
              {strip.map((val, idx) => (
                <div
                  key={`${spinCount}-${idx}`}
                  className="flex items-baseline justify-center gap-1"
                  style={{ height: ROW_HEIGHT, lineHeight: `${ROW_HEIGHT}px` }}
                >
                  {val === null ? (
                    <span className="text-2xl font-semibold text-[var(--ink-soft)]">?</span>
                  ) : (
                    <>
                      <span className="text-2xl font-semibold tracking-tight tabular-nums text-[var(--ink)]">
                        {val}
                      </span>
                      <span className="text-xs font-medium text-[var(--ink-soft)]">min</span>
                    </>
                  )}
                </div>
              ))}
            </motion.div>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
          <div aria-live="polite" className="min-w-0">
            {spinning ? (
              <p className="text-xs font-medium text-[var(--ink-soft)]">Girando…</p>
            ) : landed ? (
              <motion.p
                key={`verdict-${landId}`}
                initial={reduced ? { opacity: 0.7 } : { y: 3, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={reduced ? { duration: 0.12 } : SPRING_TACTILE}
                className={`text-sm font-semibold ${verdict.lucky ? 'text-[var(--accent)]' : 'text-[var(--ink)]'}`}
              >
                {verdict.label}
              </motion.p>
            ) : (
              <p className="text-sm font-semibold text-[var(--ink)]">Listo</p>
            )}
            <p className="text-[11px] text-[var(--ink-soft)]">De 2 a {maxFree} min</p>
          </div>

          <Button
            variant={landed || spinning ? 'quiet' : 'primary'}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium ${
              landed || spinning ? 'bg-[var(--bg-canvas)] text-[var(--ink)]' : ''
            }`}
            onClick={() => startSpin(maxFree, minutes)}
          >
            <motion.span
              className="inline-flex"
              initial={false}
              animate={reduced ? undefined : { rotate: spinCount * 180 }}
              transition={SPRING_TACTILE}
            >
              <Dices size={14} />
            </motion.span>
            {spinning ? 'Girando' : landed ? 'Girar otra vez' : 'Girar'}
          </Button>
        </div>
      </div>
    </div>
  );
}
