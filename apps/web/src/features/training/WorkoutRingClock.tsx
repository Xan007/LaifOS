import { motion, useReducedMotion } from 'motion/react';
import type { TimerPhase } from '@laifos/core';
import { SPRING_TACTILE } from '../../lib/motion';

export function formatTimerClock(ms: number, countUp = false): string {
  const totalSec = countUp ? Math.floor(Math.max(0, ms) / 1000) : Math.ceil(Math.max(0, ms) / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function phaseLabelEs(phase: TimerPhase): string {
  if (phase.kind === 'prep') return 'PREPARACIÓN';
  if (phase.kind === 'rest') return 'DESCANSO';
  if (phase.kind === 'cycle_rest') return 'PAUSA DE CICLO';
  if (phase.kind === 'amrap') return 'AMRAP';
  if (phase.kind === 'stopwatch') return 'CRONÓMETRO';
  return 'TRABAJO';
}

function ringStrokeColor(phase: TimerPhase): string {
  if (phase.kind === 'prep') return 'var(--tr-muscle-recovering)';
  if (phase.kind === 'rest' || phase.kind === 'cycle_rest') return 'var(--ink-soft)';
  return 'var(--accent)';
}

export function WorkoutRingClock({
  phase,
  displayMs,
  progress,
  countdownTick,
  compact = false,
}: {
  phase: TimerPhase;
  displayMs: number;
  progress: number;
  countdownTick: 3 | 2 | 1 | null;
  compact?: boolean;
}) {
  const reduced = useReducedMotion();
  const size = compact ? 148 : 264;
  const stroke = compact ? 7 : 10;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const dashOffset = phase.kind === 'stopwatch' ? 0 : circumference * Math.min(1, Math.max(0, progress));
  const strokeColor = ringStrokeColor(phase);

  return (
    <div className="relative flex flex-col items-center justify-center">
      <div className="relative grid place-items-center" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--bg-inset)"
            strokeWidth={stroke}
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            animate={{ strokeDashoffset: dashOffset }}
            transition={reduced ? { duration: 0 } : { duration: 0.14, ease: 'linear' }}
          />
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-center">
          <span
            className={`font-semibold tracking-[0.14em] ${compact ? 'text-[10px]' : 'text-[11px]'}`}
            style={{ color: strokeColor }}
          >
            {phaseLabelEs(phase)}
          </span>
          <motion.span
            key={countdownTick ?? 'steady'}
            animate={countdownTick && !reduced ? { scale: [1.06, 1] } : { scale: 1 }}
            transition={SPRING_TACTILE}
            className={`font-semibold tabular-nums tracking-tight text-[var(--ink)] ${
              compact ? 'text-4xl' : 'text-6xl sm:text-7xl'
            }`}
          >
            {formatTimerClock(displayMs, phase.kind === 'stopwatch')}
          </motion.span>
          {!compact && phase.kind !== 'stopwatch' && phase.kind !== 'amrap' && (
            <span className="text-xs text-[var(--ink-soft)]">
              Ronda {phase.round} de {phase.totalRounds}
              {phase.totalCycles > 1 ? ` (Ciclo ${phase.cycle} de ${phase.totalCycles})` : ''}
            </span>
          )}
        </div>
      </div>

      {!compact && phase.label && phase.label !== 'Trabajo' && phase.label !== 'Descanso' && phase.kind !== 'prep' && (
        <p className="mt-4 max-w-xs truncate text-center text-lg font-medium text-[var(--ink)]">
          {phase.label}
        </p>
      )}
    </div>
  );
}
