import { ArrowUpRight, Clock3, GraduationCap, MapPin, Plus, User } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { ClassSlot } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { vaultEase } from '../../lib/motion';
import { formatDurationUntil, formatRemaining, subjectHue, type LiveSchedule } from './campusSchedule';

export function NextClass({
  live,
  ready,
  taskCount = 0,
  onOpenSubjects,
  edit,
  add,
  example,
}: {
  live: LiveSchedule;
  ready: boolean;
  taskCount?: number;
  onOpenSubjects?: () => void;
  example: () => void;
  edit: (slot: ClassSlot) => void;
  add: () => void;
}) {
  const reduced = useReducedMotion();
  const { current, nextToday, nextUpcoming } = live;
  const slot = (current ?? nextToday ?? nextUpcoming)?.slot;

  if (!slot) {
    if (live.status === 'done-today') {
      return (
        <section className="border-b border-[var(--line)] pb-5">
          <h2 className="text-xl font-semibold tracking-[-0.02em]">Sin más clases este semestre</h2>
        </section>
      );
    }
    return (
      <section className="py-8 text-center">
        <svg
          viewBox="0 0 112 76"
          aria-hidden
          className="mx-auto mb-5 w-28"
          fill="var(--bg-canvas)"
          stroke="var(--ink)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <g transform="rotate(5 56 55)">
            <path d="M93 48H25Q10 56 25 65H93Q87 57 93 48Z" />
            <path d="M94 47H25Q10 56 25 66H94" fill="none" stroke="var(--accent)" strokeWidth="4" />
            <path d="M31 56H83" opacity=".25" />
          </g>
          <g transform="rotate(-9 56 37)">
            <rect x="16" y="29" width="78" height="18" rx="5" fill="var(--accent)" />
            <path d="M25 30V46M30 30V46M83 30V46" stroke="var(--accent-ink)" />
            <path d="M22 12H87Q99 21 87 29H22Q27 21 22 12Z" />
            <path d="M30 20H82" opacity=".25" />
            <path d="M44 21V37L49 33L54 37V21Z" fill="oklch(82% .13 75)" />
          </g>
        </svg>
        <h2 className="text-2xl font-semibold tracking-[-0.025em]">Tu horario semanal</h2>
        <p className="mx-auto mt-2 mb-6 max-w-xs text-sm text-[var(--ink-soft)]">
          Agrega una clase para ver dónde te toca y organizar las tareas de esa materia.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button variant="primary" disabled={!ready} className="inline-flex items-center gap-1.5" onClick={add}>
            <Plus size={15} />
            Agregar primera clase
          </Button>
          <Button variant="quiet" onClick={example}>
            Ver ejemplo
          </Button>
        </div>
      </section>
    );
  }

  const hue = subjectHue(slot.title);
  const tone = `oklch(0.68 0.14 ${hue})`;
  const when = current
    ? 'En clase ahora'
    : nextToday
      ? 'Siguiente clase'
      : nextUpcoming?.dayOffset === 7
        ? 'Próximo ' + nextUpcoming.dayLabel.toLowerCase()
        : nextUpcoming?.dayLabel;
  const countdown = current
    ? formatRemaining(current.remainingMinutes)
    : nextToday
      ? formatDurationUntil(nextToday.startsInMinutes)
      : '';

  return (
    <section aria-label="Siguiente clase" className="border-b border-[var(--line)] pb-5">
      <Button
        onClick={() => edit(slot)}
        className="uni-row group -mx-2 block w-[calc(100%+1rem)] cursor-pointer px-2 py-2 text-left"
      >
        <span className="flex items-center gap-2 text-sm font-medium text-[var(--ink-soft)]">
          <span className="relative inline-flex size-2.5 shrink-0">
            {current && <span className="uni-live-ring" style={{ background: tone }} />}
            <span className="size-2.5 rounded-full" style={{ background: tone }} />
          </span>
          <span>{when}</span>
          {countdown && (
            <span className="ml-auto font-semibold tabular-nums text-[var(--accent)]">
              {countdown}
            </span>
          )}
        </span>
        <span className="my-1.5 block text-2xl font-semibold tracking-[-0.025em] wrap-anywhere group-hover:text-[var(--accent)] sm:text-[1.75rem]">
          {slot.title}
        </span>
        <span className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-[var(--ink-soft)]">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock3 size={15} />
            {slot.start}–{slot.end}
          </span>
          {slot.room && (
            <span className="inline-flex items-center gap-1 font-medium wrap-anywhere text-[var(--ink)]">
              <MapPin size={15} className="shrink-0" />
              {slot.room}
            </span>
          )}
          {slot.teacher && (
            <span className="inline-flex items-center gap-1 wrap-anywhere">
              <User size={15} className="shrink-0" />
              {slot.teacher}
            </span>
          )}
        </span>
      </Button>

      {current && (
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-[var(--bg-inset)]">
          <motion.div
            className="h-full rounded-full"
            style={{ background: tone }}
            initial={reduced ? false : { width: 0 }}
            animate={{ width: `${current.progress}%` }}
            transition={reduced ? { duration: 0 } : { duration: 0.5, ease: vaultEase }}
          />
        </div>
      )}

      {(taskCount > 0 || (current && nextToday)) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-soft)]">
          {current && nextToday && (
            <p className="wrap-anywhere">
              Después a las <span className="tabular-nums font-medium text-[var(--ink)]">{nextToday.slot.start}</span>,{' '}
              {nextToday.slot.title}
              {nextToday.slot.room && ` en ${nextToday.slot.room}`}
            </p>
          )}
          {taskCount > 0 && onOpenSubjects && (
            <Button
              variant="quiet"
              className="-ml-2 inline-flex min-h-8 items-center gap-1.5 px-2.5 py-1 text-xs text-[var(--accent)]"
              onClick={onOpenSubjects}
            >
              <GraduationCap size={14} />
              {taskCount} {taskCount === 1 ? 'tarea pendiente' : 'tareas pendientes'}
              <ArrowUpRight size={13} />
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
