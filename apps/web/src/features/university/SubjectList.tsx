import { MapPin, Plus, User } from 'lucide-react';
import type { ClassSlot, TodoItem } from '@laifos/core';
import { IconButton } from '../../components/ui/Controls';
import { activeCourseTasks, normalizeCourseKey, uniqueCourses } from '../plans/taskDates';
import { subjectHue, WEEKDAYS_SHORT } from './campusSchedule';
import { CourseTasks, type CourseTasksProps } from './CourseTasks';

export interface SubjectListProps {
  classes: readonly ClassSlot[];
  today: string;
  todayDay: number;
  tasks?: CourseTasksProps;
  tasksByCourse?: ReadonlyMap<string, TodoItem[]>;
  currentSlotId?: string;
  onEditSlot: (slot: ClassSlot) => void;
  onAddSlot?: (day: number, presetTitle?: string) => void;
}

export function SubjectList({
  classes,
  today,
  todayDay,
  tasks,
  tasksByCourse,
  currentSlotId,
  onEditSlot,
  onAddSlot,
}: SubjectListProps) {
  const groups = new Map<string, ClassSlot[]>();
  for (const slot of classes) {
    const key = normalizeCourseKey(slot.title);
    const list = groups.get(key) ?? [];
    list.push(slot);
    groups.set(key, list);
  }
  const courses = uniqueCourses(classes, tasks?.list);
  const byCourse = tasksByCourse ?? activeCourseTasks(tasks?.list ?? [], today);

  return (
    <div className="space-y-7">
      {courses.map((course) => {
        const key = normalizeCourseKey(course);
        const slots = groups.get(key) ?? [];
        const items = byCourse.get(key) ?? [];
        if (!slots.length && !items.length) return null;
        const hue = subjectHue(course);

        return (
          <section key={key} aria-label={course}>
            <div className="flex items-center justify-between gap-2 pb-2">
              <h3 className="flex min-w-0 items-center gap-2.5 text-base font-semibold tracking-[-0.015em] wrap-anywhere">
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ background: `oklch(0.68 0.14 ${hue})` }}
                />
                <span>{course}</span>
                {items.length > 0 && (
                  <span className="shrink-0 text-xs font-medium tabular-nums text-[var(--ink-soft)]">
                    {items.length} {items.length === 1 ? 'tarea' : 'tareas'}
                  </span>
                )}
              </h3>
              {onAddSlot && (
                <IconButton
                  variant="compact"
                  aria-label={'Agregar horario de ' + course}
                  title={'Agregar horario de ' + course}
                  onClick={() => onAddSlot(todayDay, course)}
                >
                  <Plus size={15} />
                </IconButton>
              )}
            </div>

            {slots.length > 0 && (
              <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                {slots.map((slot) => {
                  const isCurrent = slot.id === currentSlotId;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => onEditSlot(slot)}
                      className="uni-row -mx-2 flex min-h-12 w-[calc(100%+1rem)] cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-2 py-2.5 text-left text-sm hover:text-[var(--accent)]"
                    >
                      <span className="w-8 font-medium text-[var(--ink)]">{WEEKDAYS_SHORT[slot.day]}</span>
                      <span className="tabular-nums text-[var(--ink-soft)]">
                        {slot.start}–{slot.end}
                      </span>
                      {slot.room && (
                        <span className="inline-flex items-center gap-1 text-xs wrap-anywhere text-[var(--ink-soft)]">
                          <MapPin size={12} className="shrink-0" />
                          {slot.room}
                        </span>
                      )}
                      <span className="ml-auto inline-flex items-center gap-1 text-xs wrap-anywhere text-[var(--ink-soft)]">
                        {isCurrent ? (
                          <span className="font-medium text-[var(--accent)]">Ahora</span>
                        ) : slot.teacher ? (
                          <>
                            <User size={12} className="shrink-0" />
                            {slot.teacher}
                          </>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {tasks && (
              <CourseTasks
                write={tasks.write}
                list={items}
                today={today}
                courses={courses}
                course={course}
              />
            )}
          </section>
        );
      })}
    </div>
  );
}
