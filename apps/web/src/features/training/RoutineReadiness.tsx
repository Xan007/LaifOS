import { useEffect, useRef } from 'react';
import { motion, useReducedMotion, useSpring, useTransform, useMotionValueEvent } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import {
  buildTodayAdjustedTemplate, findIncompatibleExercises, fresherRoutine, MUSCLE_LABELS_ES,
  routineFamily, routineReadiness, type TodayEquipmentSelection, type WorkoutTemplate,
} from '@laifos/core';
import { SPRING_GENTLE } from '../../lib/motion';
import type { TrainingStore } from './types';

const ticks = Array.from({ length: 41 }, (_, i) => {
  const tone = i < 20
    ? `color-mix(in oklab, var(--tr-muscle-recovering) ${100 - i * 5}%, var(--accent))`
    : `color-mix(in oklab, var(--accent) ${100 - (i - 20) * 5}%, oklch(72% 0.12 167))`;
  return <path key={i} d={i % 5 ? 'M80 7v11' : 'M80 5v16'} transform={`rotate(${i * 4.5 - 90} 80 80)`}
    stroke={tone} strokeWidth={i % 5 ? 3 : 3.5} strokeLinecap="round" />;
});

function ReadinessDial({ score, compact = false }: { score: number | null; compact?: boolean }) {
  const reduced = useReducedMotion();
  const value = useSpring(reduced ? score ?? 0 : 0, SPRING_GENTLE);
  const rotate = useTransform(value, [0, 100], [-90, 90]);
  const count = useRef<HTMLSpanElement>(null);
  useMotionValueEvent(value, 'change', next => {
    if (count.current) count.current.textContent = String(Math.max(0, Math.min(100, Math.round(next))));
  });
  useEffect(() => {
    if (reduced || score === null) value.jump(score ?? 0);
    else value.set(score);
  }, [score, reduced, value]);

  return (
    <div className={`relative shrink-0 text-center ${compact ? 'w-24' : 'w-[36%] max-w-40'}`} aria-hidden="true">
      <svg viewBox="0 0 160 90" className="block w-full">
        <g opacity={score === null ? 0.35 : 1}>{ticks}</g>
        {score !== null && <motion.g style={{ rotate, originX: '80px', originY: '80px', transformBox: 'view-box' }}>
          <path d="M76 80 79 26Q80 22 81 26L84 80Z" fill="var(--ink)" />
          <circle cx="80" cy="80" r="6" fill="var(--ink)" />
          <circle cx="80" cy="80" r="2.5" fill="var(--bg-canvas)" />
        </motion.g>}
      </svg>
      <div className={`font-semibold leading-none tabular-nums text-[var(--ink)] ${compact ? 'text-base' : 'text-xl'}`}>
        {score === null ? '—' : <><span ref={count}>{Math.round(value.get())}</span>
          <span className="text-xs font-normal text-[var(--ink-soft)]"> / 100</span></>}
      </div>
    </div>
  );
}

export function RoutineReadiness({ store, template, overrides, equipment, select, adapt, compact = false }: {
  store: TrainingStore;
  template: WorkoutTemplate;
  overrides: Readonly<Record<number, string>>;
  equipment: TodayEquipmentSelection;
  select?: (id: string) => void;
  adapt: () => void;
  compact?: boolean;
}) {
  const { exercises, muscleMap, sessions, templates } = store;
  const current = buildTodayAdjustedTemplate(template, overrides);
  const fit = routineReadiness(current, exercises, muscleMap);
  if (!fit) return null;
  const today = new Date().toDateString();
  const completed = new Set(sessions.filter(s => !s.deletedAt && s.templateId &&
    new Date(s.finishedAt).toDateString() === today).map(s => s.templateId));
  const families = new Set(templates.filter(t => completed.has(t.id)).map(routineFamily));
  const alternative = fit.rank && select ? fresherRoutine(current, templates.filter(t =>
    !families.has(routineFamily(t)) && !findIncompatibleExercises(t, exercises, equipment).length
  ), exercises, muscleMap) : null;
  const problem = fit.pain.length ? fit.pain : fit.primaryTired.length ? fit.primaryTired : fit.primaryRecovering;
  const muscles = (problem.length ? problem : fit.primary).slice(0, 3).map(m => MUSCLE_LABELS_ES[m]).join(', ');
  const secondary = !problem.length && fit.tired[0];
  const hasHistory = Object.values(muscleMap).some(m => m.lastWorkedAt || m.source === 'feel');
  const score = fit.pain.length || !hasHistory ? null : fit.score;
  const label = fit.pain.length ? 'Molestia registrada' : !hasHistory ? 'Sin registros aún'
    : fit.primaryTired.length ? 'Con carga reciente' : fit.primaryRecovering.length ? 'En recuperación' : 'Poca carga principal';

  return (
    <div className={compact ? 'flex items-center gap-4 border-b border-[var(--line)] pb-3' : 'flex items-center gap-5 border-y border-[var(--line)] py-4 sm:gap-8'}>
      <ReadinessDial score={score} compact={compact} />
      <div className={`min-w-0 ${compact ? 'space-y-0.5 text-xs' : 'space-y-1 text-sm'}`}>
        <p className="text-xs text-[var(--ink-soft)]">Frescura muscular estimada
          {score !== null && <span className="sr-only"> {score} de 100</span>}
        </p>
        <p className="font-semibold text-[var(--ink)]">{label}</p>
        <p className="text-[var(--ink-soft)]">{muscles}</p>
        {secondary && <p className="text-xs text-[var(--ink-soft)]">Carga secundaria en {MUSCLE_LABELS_ES[secondary].toLowerCase()}</p>}
        {alternative ? (
          <button type="button" onClick={() => select?.(alternative.id)}
            className="inline-flex items-center gap-1 rounded-lg text-left font-medium text-[var(--accent)]">
            <span className="break-words">Ver {alternative.name}</span><ArrowRight size={15} className="shrink-0" />
          </button>
        ) : fit.pain.length ? <p>Evita lo que moleste.</p> : fit.primaryTired.length > 0 && (
          <button type="button" onClick={adapt} className="rounded-lg text-[var(--accent)]">Adaptar hoy</button>
        )}
      </div>
    </div>
  );
}
