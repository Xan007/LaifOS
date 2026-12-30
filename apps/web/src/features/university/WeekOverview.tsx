import type { ClassSlot, TodoItem } from '@laifos/core';
import { MapPin, Plus } from 'lucide-react';
import { IconButton } from '../../components/ui/Controls';
import { normalizeCourseKey } from '../plans/taskDates';
import { shift } from '../schedule/calendar';
import { subjectHue, WEEKDAYS_FULL, WEEKDAYS_SHORT, toMinutes } from './campusSchedule';
import type { WeeklyTimetableProps } from './WeeklyTimetable';

export function WeekOverview({
  visibleDays,
  classesByDay,
  tasksByCourse,
  today,
  todayDay,
  nowMin,
  currentSlotId,
  onSelectDay,
  onAddSlot,
  onEditSlot,
}: WeeklyTimetableProps & {
  visibleDays: number[];
  classesByDay: Map<number, ClassSlot[]>;
  tasksByCourse?: ReadonlyMap<string, TodoItem[]>;
  onSelectDay?: (day: number) => void;
}) {
  return (
    <>
      {/* Desktop calm multi-column overview */}
      <div
        className="hidden gap-4 md:grid"
        style={{ gridTemplateColumns: `repeat(${visibleDays.length}, minmax(0, 1fr))` }}
      >
        {visibleDays.map((day) => {
          const slots = classesByDay.get(day) ?? [];
          const isToday = day === todayDay;
          const dateNum = Number(shift(today, day - todayDay).slice(-2));
          return (
            <div key={day} className="min-w-0">
              <div className="group flex items-center justify-between border-b border-[var(--line)] pb-2">
                <button
                  type="button"
                  onClick={() => onSelectDay?.(day)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md text-left text-sm transition-colors hover:text-[var(--accent)]"
                >
                  <span className={isToday ? 'font-semibold text-[var(--ink)]' : 'font-medium text-[var(--ink-soft)]'}>
                    {WEEKDAYS_SHORT[day]}
                  </span>
                  <span
                    aria-current={isToday ? 'date' : undefined}
                    className="grid size-6 place-items-center rounded-full text-xs tabular-nums text-[var(--ink-soft)] aria-[current=date]:bg-[var(--accent)] aria-[current=date]:font-semibold aria-[current=date]:text-[var(--accent-ink)]"
                  >
                    {dateNum}
                  </span>
                </button>
                <IconButton
                  variant="compact"
                  aria-label={`Agregar clase el ${WEEKDAYS_FULL[day]!.toLowerCase()}`}
                  className="!min-h-6 !min-w-6 size-6 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                  onClick={() => onAddSlot(day)}
                >
                  <Plus size={13} />
                </IconButton>
              </div>
              {slots.length === 0 ? (
                <p className="py-3 text-xs text-[var(--ink-faint)]">Libre</p>
              ) : (
                <ul className="divide-y divide-[var(--line)]">
                  {slots.map((slot) => {
                    const isCurrent = slot.id === currentSlotId;
                    const isPast = isToday && toMinutes(slot.end) <= nowMin;
                    const hue = subjectHue(slot.title);
                    const taskCount = tasksByCourse?.get(normalizeCourseKey(slot.title))?.length ?? 0;
                    return (
                      <li key={slot.id} className={isPast ? 'opacity-55' : ''}>
                        <button
                          type="button"
                          onClick={() => onEditSlot(slot)}
                          className="uni-row group/row -mx-1.5 my-1 block w-[calc(100%+0.75rem)] cursor-pointer px-1.5 py-2.5 text-left"
                        >
                          <span className="flex items-center justify-between gap-1 text-[11px] tabular-nums text-[var(--ink-soft)]">
                            <span className="inline-flex min-w-0 items-center gap-1 whitespace-nowrap">
                              <span
                                aria-hidden
                                className="size-1.5 shrink-0 rounded-full"
                                style={{ background: `oklch(0.68 0.14 ${hue})` }}
                              />
                              {slot.start}–{slot.end}
                            </span>
                            {isCurrent ? (
                              <span className="shrink-0 font-medium text-[var(--accent)]">Ahora</span>
                            ) : taskCount > 0 ? (
                              <span className="shrink-0 rounded-full bg-[var(--bg-inset)] px-1.5 text-[10px] font-medium text-[var(--ink-soft)]">
                                {taskCount}
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-1 block wrap-anywhere text-sm font-medium text-[var(--ink)] group-hover/row:text-[var(--accent)]">
                            {slot.title}
                          </span>
                          {slot.room && (
                            <span className="mt-0.5 flex items-center gap-1 text-xs text-[var(--ink-soft)]">
                              <MapPin size={11} className="shrink-0" />
                              <span className="truncate">{slot.room}</span>
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {/* Mobile vertical week list */}
      <div className="space-y-5 md:hidden">
        {WEEKDAYS_FULL.map((label, day) => {
          const slots = classesByDay.get(day) ?? [];
          if (slots.length === 0) return null;
          const isToday = day === todayDay;
          const dateNum = Number(shift(today, day - todayDay).slice(-2));
          return (
            <div key={label}>
              <div className="flex items-center justify-between border-b border-[var(--line)] pb-1.5">
                <h3 className={`flex items-center gap-2 text-sm font-semibold ${isToday ? 'text-[var(--accent)]' : 'text-[var(--ink)]'}`}>
                  <span>{label}</span>
                  <span className="text-xs font-medium tabular-nums text-[var(--ink-soft)]">
                    {dateNum}{isToday ? ' (hoy)' : ''}
                  </span>
                </h3>
                <IconButton
                  variant="compact"
                  aria-label={`Agregar clase el ${label.toLowerCase()}`}
                  onClick={() => onAddSlot(day)}
                >
                  <Plus size={15} />
                </IconButton>
              </div>
              <ul className="divide-y divide-[var(--line)]">
                {slots.map((slot) => {
                  const isCurrent = slot.id === currentSlotId;
                  const isPast = isToday && toMinutes(slot.end) <= nowMin;
                  const hue = subjectHue(slot.title);
                  const taskCount = tasksByCourse?.get(normalizeCourseKey(slot.title))?.length ?? 0;
                  return (
                    <li key={slot.id} className={isPast ? 'opacity-55' : ''}>
                      <button
                        type="button"
                        onClick={() => onEditSlot(slot)}
                        className="uni-row -mx-2 flex min-h-12 w-[calc(100%+1rem)] cursor-pointer items-baseline justify-between gap-3 px-2 py-2.5 text-left"
                      >
                        <div className="flex min-w-0 items-baseline gap-2.5">
                          <span
                            aria-hidden
                            className="size-2 shrink-0 translate-y-[-1px] rounded-full"
                            style={{ background: `oklch(0.68 0.14 ${hue})` }}
                          />
                          <div className="min-w-0">
                            <span className="block truncate text-sm font-medium text-[var(--ink)]">
                              {slot.title}
                            </span>
                            {(slot.room || taskCount > 0) && (
                              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[var(--ink-soft)]">
                                {slot.room && (
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin size={11} className="shrink-0" />
                                    {slot.room}
                                  </span>
                                )}
                                {taskCount > 0 && (
                                  <span className="tabular-nums">
                                    {taskCount} {taskCount === 1 ? 'tarea' : 'tareas'}
                                  </span>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="shrink-0 text-right text-xs tabular-nums text-[var(--ink-soft)]">
                          {slot.start}–{slot.end}
                          {isCurrent && (
                            <span className="block font-medium text-[var(--accent)]">Ahora</span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </>
  );
}
