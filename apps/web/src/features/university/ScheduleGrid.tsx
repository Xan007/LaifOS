import type { CSSProperties } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Plus } from 'lucide-react';
import type { ClassSlot, TodoItem } from '@laifos/core';
import { IconButton } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';
import { normalizeCourseKey } from '../plans/taskDates';
import { shift } from '../schedule/calendar';
import type { CourseTasksProps } from './CourseTasks';
import { layoutDayOverlaps, subjectHue, WEEKDAYS_FULL, WEEKDAYS_SHORT } from './campusSchedule';
import { scheduleAxis } from './scheduleAxis';

export interface ScheduleDisplay {
  classes: readonly ClassSlot[];
  today: string;
  tasks?: CourseTasksProps;
  tasksByCourse?: ReadonlyMap<string, TodoItem[]>;
  selected: number;
  select: (day: number) => void;
  todayDay: number;
  nowMin: number;
  currentSlotId?: string;
  onEditSlot: (slot: ClassSlot) => void;
  onAddSlot?: (day: number, presetTitle?: string) => void;
}

export function ScheduleGrid({
  classes,
  today,
  tasksByCourse,
  selected,
  select,
  todayDay,
  nowMin,
  currentSlotId,
  onEditSlot,
  onAddSlot,
}: ScheduleDisplay) {
  const reduced = useReducedMotion();
  const days = [...new Set(classes.map((slot) => slot.day))].sort();
  const active = days.includes(selected) ? selected : days.find((d) => d >= todayDay) ?? days[0];
  const { y, yAtMinutes, height, labels } = scheduleAxis(classes);
  if (active == null) return null;

  const nowY = yAtMinutes(nowMin);
  const columns = days.map((day) => ({
    day,
    slots: classes
      .filter((s) => s.day === day)
      .sort((a, b) => a.start.localeCompare(b.start)),
  }));
  const compact = days.length > 5 ? 'uni-wide' : '';

  return (
    <div className={`uni-grid ${compact}`} role="region" aria-label="Horario por horas">
      {[false, true].map((mini) => {
        const scale = mini ? Math.min(0.56, 245 / height) : 1;
        const ticks = labels.filter((_, i) => !mini || i % Math.ceil(0.5 / scale) === 0);
        return (
          <div key={String(mini)} className={mini ? 'uni-mini' : 'uni-large'}>
            <div
              className="relative grid gap-1.5 pb-3"
              style={{ gridTemplateColumns: `39px repeat(${days.length}, minmax(0, 1fr))` }}
            >
              <div className="mt-10" style={{ height: height * scale }}>
                {ticks.map((time) => (
                  <div
                    key={time}
                    className="pointer-events-none absolute inset-x-0 flex items-center gap-2 text-[11px] tabular-nums text-[var(--ink-faint)]"
                    style={{ top: 40 + y(time) * scale, transform: 'translateY(-50%)' }}
                  >
                    <span className="w-[33px] text-right">{time}</span>
                    <span className="flex-1 border-t border-[var(--line)]" />
                  </div>
                ))}
              </div>

              {columns.map(({ day, slots }) => {
                const isToday = day === todayDay;
                const dateNum = Number(shift(today, day - todayDay).slice(-2));
                const heading = mini ? (
                  <span className="flex h-10 flex-col items-center justify-center text-xs font-medium text-[var(--ink-soft)]">
                    <span className={isToday ? 'font-semibold text-[var(--accent)]' : ''}>
                      {WEEKDAYS_SHORT[day]}
                    </span>
                  </span>
                ) : (
                  <div className="group flex h-10 items-center justify-center gap-1.5 text-xs font-medium text-[var(--ink-soft)]">
                    <span className={isToday ? 'font-semibold text-[var(--ink)]' : ''}>
                      {WEEKDAYS_SHORT[day]}
                    </span>
                    <span
                      className="grid size-6 place-items-center rounded-full tabular-nums aria-[current=date]:bg-[var(--accent)] aria-[current=date]:font-semibold aria-[current=date]:text-[var(--accent-ink)]"
                      aria-current={isToday ? 'date' : undefined}
                    >
                      {dateNum}
                    </span>
                    {onAddSlot && (
                      <IconButton
                        variant="compact"
                        aria-label={`Agregar clase el ${WEEKDAYS_FULL[day]!.toLowerCase()}`}
                        className="-mr-1 !min-h-6 !min-w-6 size-6 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                        onClick={() => onAddSlot(day)}
                      >
                        <Plus size={12} />
                      </IconButton>
                    )}
                  </div>
                );

                const blocks = layoutDayOverlaps(slots).map(({ slot, col, cols }) => {
                  const hue = subjectHue(slot.title);
                  const current = currentSlotId === slot.id;
                  const taskCount = tasksByCourse?.get(normalizeCourseKey(slot.title))?.length ?? 0;
                  const blockHeight = Math.max(mini ? 16 : 30, (y(slot.end) - y(slot.start)) * scale - 4);
                  const style = {
                    top: (mini ? 40 : 0) + y(slot.start) * scale + 2,
                    height: blockHeight,
                    left: `calc(${(col * 100) / cols}% + 1px)`,
                    width: `calc(${100 / cols}% - 2px)`,
                    '--uni-hue': hue,
                  } as CSSProperties;

                  if (mini) {
                    return (
                      <span
                        key={slot.id}
                        data-current={current || undefined}
                        className="uni-mini-block absolute flex items-center justify-center overflow-hidden rounded-lg text-[10px] font-semibold"
                        style={style}
                      >
                        <span className="truncate px-0.5">{slot.title.slice(0, 4)}</span>
                      </span>
                    );
                  }

                  const label = [
                    slot.title,
                    `${slot.start}–${slot.end}`,
                    slot.room,
                    slot.teacher,
                    taskCount > 0 ? `${taskCount} ${taskCount === 1 ? 'tarea' : 'tareas'}` : '',
                  ]
                    .filter(Boolean)
                    .join(', ');

                  return (
                    <button
                      key={slot.id}
                      type="button"
                      data-current={current || undefined}
                      onClick={() => onEditSlot(slot)}
                      aria-label={label}
                      title={label}
                      className="uni-block absolute cursor-pointer overflow-hidden rounded-xl px-2.5 py-1.5 text-left text-xs"
                      style={style}
                    >
                      <span className="flex w-full items-start justify-between gap-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            aria-hidden
                            className="size-1.5 shrink-0 rounded-full"
                            style={{ background: `oklch(0.64 0.14 ${hue})` }}
                          />
                          <span className="line-clamp-2 font-semibold leading-snug wrap-anywhere">
                            {slot.title}
                          </span>
                        </span>
                        {taskCount > 0 && (
                          <span className="shrink-0 rounded-full bg-[var(--bg-canvas)]/80 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--ink-soft)]">
                            {taskCount}
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-[11px] tabular-nums text-[var(--ink-soft)]">
                        {slot.start}–{slot.end}
                      </span>
                      {slot.room && blockHeight >= 66 && (
                        <span className="block truncate text-[11px] text-[var(--ink-soft)]">
                          {slot.room}
                        </span>
                      )}
                    </button>
                  );
                });

                const nowMarker = isToday && nowY !== null && (
                  <span
                    aria-hidden
                    className="uni-now-line"
                    style={{ top: (mini ? 40 : 0) + nowY * scale }}
                  />
                );

                return mini ? (
                  <button
                    key={day}
                    type="button"
                    aria-label={`${WEEKDAYS_SHORT[day]}, ${slots.map((s) => s.title).join(', ')}`}
                    aria-pressed={day === active}
                    onClick={() => select(day)}
                    className="relative flex cursor-pointer flex-col items-center rounded-xl transition-colors aria-pressed:bg-[var(--bg-inset)]"
                  >
                    {heading}
                    {blocks}
                    {nowMarker}
                  </button>
                ) : (
                  <div key={day} className="relative">
                    {heading}
                    <div className="relative" style={{ height: height * scale }}>
                      {blocks}
                      {nowMarker}
                    </div>
                  </div>
                );
              })}
            </div>

            {mini && (
              <motion.div
                key={active}
                aria-live="polite"
                initial={reduced ? false : { opacity: 0.6, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={timing.quick}
                className="mt-2 divide-y divide-[var(--line)] border-y border-[var(--line)]"
              >
                {columns
                  .find((c) => c.day === active)
                  ?.slots.map((slot) => {
                    const hue = subjectHue(slot.title);
                    const taskCount = tasksByCourse?.get(normalizeCourseKey(slot.title))?.length ?? 0;
                    const isCurrent = slot.id === currentSlotId;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => onEditSlot(slot)}
                        className="uni-row -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-2.5 px-2 py-3 text-left text-sm"
                      >
                        <span
                          aria-hidden
                          className="size-2 shrink-0 rounded-full"
                          style={{ background: `oklch(0.68 0.14 ${hue})` }}
                        />
                        <span className="shrink-0 text-xs tabular-nums text-[var(--ink-soft)]">
                          {slot.start}–{slot.end}
                        </span>
                        <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                          {slot.title}
                        </span>
                        {taskCount > 0 && (
                          <span className="shrink-0 rounded-full bg-[var(--bg-inset)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--ink-soft)]">
                            {taskCount}
                          </span>
                        )}
                        <span className="shrink-0 text-xs wrap-anywhere text-[var(--ink-soft)]">
                          {isCurrent ? (
                            <span className="font-medium text-[var(--accent)]">Ahora</span>
                          ) : (
                            slot.room
                          )}
                        </span>
                      </button>
                    );
                  })}
              </motion.div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export { SubjectList } from './SubjectList';
