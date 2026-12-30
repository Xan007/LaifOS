import { useId, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { MapPin, Plus, User } from 'lucide-react';
import type { ClassSlot } from '@laifos/core';
import { SegmentedSubTabs } from '../../components/ui/SegmentedSubTabs';
import { Button } from '../../components/ui/Controls';
import { SPRING_TACTILE } from '../../lib/motion';
import { activeCourseTasks, normalizeCourseKey } from '../plans/taskDates';
import { shift } from '../schedule/calendar';
import { subjectHue, WEEKDAYS_FULL, WEEKDAYS_SHORT, toMinutes } from './campusSchedule';
import type { CourseTasksProps } from './CourseTasks';
import { ScheduleGrid } from './ScheduleGrid';
import { SubjectList } from './SubjectList';
import { WeekOverview } from './WeekOverview';

const views = ['Horas', 'Día', 'Semana', 'Materias'] as const;
export type TimetableMode = (typeof views)[number];
const viewTabs = views.map((id) => ({ id, label: id }));

export interface WeeklyTimetableProps {
  today: string;
  tasks?: CourseTasksProps;
  classes: readonly ClassSlot[];
  todayDay: number;
  nowMin: number;
  currentSlotId?: string;
  mode?: TimetableMode;
  onModeChange?: (mode: TimetableMode) => void;
  onEditSlot: (slot: ClassSlot) => void;
  onAddSlot: (day: number, presetTitle?: string) => void;
}

export function WeeklyTimetable({
  classes,
  today,
  tasks,
  todayDay,
  nowMin,
  currentSlotId,
  mode: controlledMode,
  onModeChange,
  onEditSlot,
  onAddSlot,
}: WeeklyTimetableProps) {
  const reduced = useReducedMotion();
  const pillId = useId();

  const visibleDays = useMemo(() => {
    const hasSat = classes.some((c) => c.day === 5);
    const hasSun = classes.some((c) => c.day === 6);
    if (hasSun) return [0, 1, 2, 3, 4, 5, 6];
    if (hasSat) return [0, 1, 2, 3, 4, 5];
    return [0, 1, 2, 3, 4];
  }, [classes]);

  const [internalMode, setInternalMode] = useState<TimetableMode>('Horas');
  const mode = controlledMode ?? internalMode;
  const setMode = (next: TimetableMode) => {
    if (onModeChange) onModeChange(next);
    else setInternalMode(next);
  };

  const [tab, setTab] = useState(() => {
    const days = classes.map((slot) => slot.day).sort();
    return days.find((day) => day >= todayDay) ?? days[0] ?? todayDay;
  });

  const tasksByCourse = useMemo(
    () => activeCourseTasks(tasks?.list ?? [], today),
    [tasks?.list, today],
  );

  const display = {
    classes,
    today,
    tasks,
    tasksByCourse,
    selected: tab,
    select: setTab,
    todayDay,
    nowMin,
    currentSlotId,
    onEditSlot,
    onAddSlot,
  };

  const classesByDay = useMemo(() => {
    const map = new Map<number, ClassSlot[]>();
    for (let d = 0; d < 7; d += 1) map.set(d, []);
    for (const slot of classes) {
      map.get(slot.day)?.push(slot);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.start.localeCompare(b.start));
    }
    return map;
  }, [classes]);

  const tabs = WEEKDAYS_SHORT.map((label, value) => ({
    label,
    value,
    isToday: value === todayDay,
    slots: classesByDay.get(value) ?? [],
  }));
  const activeDay = tab;
  const activeDaySlots = classesByDay.get(activeDay) ?? [];

  if (!classes.length) return <SubjectList {...display} />;

  return (
    <section aria-label="Horario" className="uni-timetable space-y-4">
      <SegmentedSubTabs
        items={viewTabs}
        active={mode}
        onChange={setMode}
        layoutId={pillId + '-view'}
        ariaLabel="Ver horario por"
      />
      <motion.div
        key={mode}
        initial={reduced ? false : { opacity: 0.65, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="space-y-4"
      >
        {mode === 'Horas' ? (
          <ScheduleGrid {...display} />
        ) : mode === 'Materias' ? (
          <SubjectList {...display} />
        ) : mode === 'Semana' ? (
          <WeekOverview
            {...display}
            visibleDays={visibleDays}
            classesByDay={classesByDay}
            onSelectDay={(day) => {
              setTab(day);
              setMode('Día');
            }}
          />
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Días de la semana"
                className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                onKeyDown={(event) => {
                  const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                  if (!step) return;
                  event.preventDefault();
                  const buttons = Array.from(
                    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
                  );
                  const next =
                    buttons[
                      (buttons.indexOf(event.target as HTMLButtonElement) + step + buttons.length) %
                        buttons.length
                    ];
                  next?.focus({ preventScroll: true });
                  next?.click();
                }}
              >
                {tabs.map((item) => {
                  const active = tab === item.value;
                  const dotHues = [...new Set(item.slots.map((s) => subjectHue(s.title)))].slice(0, 3);
                  return (
                    <button
                      key={String(item.value)}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      tabIndex={active ? 0 : -1}
                      onClick={() => setTab(item.value)}
                      className={`uni-tab relative isolate inline-flex min-h-[70px] flex-1 cursor-pointer flex-col items-center justify-center gap-1 whitespace-nowrap rounded-2xl px-0.5 text-xs font-medium transition-colors sm:text-sm ${
                        active
                          ? 'text-[var(--ink)]'
                          : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={reduced ? undefined : pillId}
                          transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                          className="absolute inset-0 -z-10 rounded-2xl bg-[var(--bg-inset)]"
                        />
                      )}
                      <span className="text-xs">{item.label}</span>
                      <span
                        aria-current={item.isToday ? 'date' : undefined}
                        className="grid size-7 place-items-center rounded-full font-semibold tabular-nums aria-[current=date]:bg-[var(--accent)] aria-[current=date]:text-[var(--accent-ink)]"
                      >
                        {Number(shift(today, item.value - todayDay).slice(-2))}
                      </span>
                      <span className="flex h-1.5 items-center justify-center gap-0.5" aria-hidden>
                        {dotHues.map((hue) => (
                          <span
                            key={hue}
                            className="size-1 rounded-full"
                            style={{ background: `oklch(0.68 0.14 ${hue})` }}
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
              <Button
                variant="quiet"
                className="hidden shrink-0 items-center gap-1.5 text-xs md:inline-flex"
                onClick={() => onAddSlot(activeDay ?? todayDay)}
              >
                <Plus size={14} /> Clase
              </Button>
            </div>

            {activeDaySlots.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[var(--line)] py-5 text-sm text-[var(--ink-soft)]">
                <span>Sin clases el {WEEKDAYS_FULL[activeDay]!.toLowerCase()}.</span>
                <Button
                  variant="quiet"
                  className="inline-flex items-center gap-1.5"
                  onClick={() => onAddSlot(activeDay)}
                >
                  <Plus size={14} /> Agregar clase
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
                {activeDaySlots.map((slot) => {
                  const isCurrent = slot.id === currentSlotId;
                  const isPast = activeDay === todayDay && toMinutes(slot.end) <= nowMin;
                  const hue = subjectHue(slot.title);
                  const taskCount = tasksByCourse.get(normalizeCourseKey(slot.title))?.length ?? 0;
                  return (
                    <li key={slot.id} className={isPast ? 'opacity-55' : ''}>
                      <button
                        type="button"
                        onClick={() => onEditSlot(slot)}
                        className="uni-row group -mx-2 flex min-h-14 w-[calc(100%+1rem)] cursor-pointer items-baseline justify-between gap-4 px-2 py-3 text-left"
                      >
                        <div className="flex min-w-0 items-baseline gap-2.5">
                          <span
                            aria-hidden
                            className="size-2.5 shrink-0 translate-y-[-1px] rounded-full"
                            style={{ background: `oklch(0.68 0.14 ${hue})` }}
                          />
                          <div className="min-w-0 space-y-0.5">
                            <span className="block break-words text-base font-medium text-[var(--ink)] group-hover:text-[var(--accent)]">
                              {slot.title}
                            </span>
                            {(slot.room || slot.teacher || taskCount > 0) && (
                              <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--ink-soft)]">
                                {slot.room && (
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin size={12} className="shrink-0" />
                                    {slot.room}
                                  </span>
                                )}
                                {slot.teacher && (
                                  <span className="inline-flex items-center gap-1">
                                    <User size={12} className="shrink-0" />
                                    {slot.teacher}
                                  </span>
                                )}
                                {taskCount > 0 && (
                                  <span className="tabular-nums font-medium text-[var(--accent)]">
                                    {taskCount} {taskCount === 1 ? 'tarea' : 'tareas'}
                                  </span>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="shrink-0 text-right tabular-nums">
                          <span className="block text-sm font-medium text-[var(--ink-soft)]">
                            {slot.start}–{slot.end}
                          </span>
                          {isCurrent && (
                            <span className="block text-xs font-medium text-[var(--accent)]">
                              Ahora
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </motion.div>
    </section>
  );
}
