import { useEffect, useState } from 'react';
import { Circle, Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { TodoItem } from '@laifos/core';
import { DrawCheck } from '../../components/ui/Completion';
import { Button, IconButton } from '../../components/ui/Controls';
import { beats, springs, timing } from '../../lib/motion';
import { playCheckSoft, triggerHaptic } from '../../lib/sound-haptics';
import { TodoEditSheet } from '../plans/TodoEditSheet';
import { completionChange } from '../plans/taskDates';
import { describe } from '../schedule/calendar';

export interface CourseTasksProps {
  list: readonly TodoItem[];
  write: (item: TodoItem) => Promise<boolean>;
}

export function CourseTasks({
  list,
  write,
  today,
  course,
  courses,
}: CourseTasksProps & {
  today: string;
  course: string;
  courses: string[];
}) {
  const reduced = useReducedMotion();
  const [editing, edit] = useState<TodoItem>();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [undo, setUndo] = useState<TodoItem>();
  const [failed, report] = useState(false);

  useEffect(() => {
    if (!undo) return;
    const id = window.setTimeout(() => setUndo(undefined), 5500);
    return () => window.clearTimeout(id);
  }, [undo]);

  async function toggle(item: TodoItem, restore = false) {
    if (busyId) return;
    const now = new Date().toISOString();
    setBusyId(item.id);
    report(false);
    try {
      const next = restore
        ? { ...item, updatedAt: now }
        : { ...item, ...completionChange(item, today, now), updatedAt: now };
      const ok = await write(next);
      if (ok) {
        if (!restore) {
          playCheckSoft();
          triggerHaptic('light');
        }
        setUndo(restore ? undefined : item);
      } else {
        report(true);
      }
    } catch {
      report(true);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="border-t border-[var(--line)] pt-1">
      <AnimatePresence initial={false} mode="popLayout">
        {list.map((item) => {
          const overdue = !item.timing?.repeat && Boolean(item.timing?.until && item.timing.until < today);
          const timingLabel =
            describe(item.timing, item.completions, today) ||
            ({ today: 'Hoy', week: 'Esta semana', someday: 'Sin prisa' })[item.bucket];
          return (
            <motion.div
              key={item.id}
              layout={reduced ? false : 'position'}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: reduced ? 0 : 8, transition: timing.leave }}
              transition={{ ...timing.quick, layout: springs.gentle }}
              className="uni-row -mx-2 flex items-center gap-1 px-1"
            >
              <IconButton
                variant="compact"
                disabled={busyId !== null}
                aria-label={'Completar ' + item.text}
                whileTap={reduced ? undefined : { scale: 0.88 }}
                className="!min-h-10 !min-w-10 shrink-0 text-[var(--ink-soft)] hover:text-[var(--accent)]"
                onClick={() => void toggle(item)}
              >
                <Circle size={17} strokeWidth={1.65} />
              </IconButton>
              <Button
                onClick={() => edit(item)}
                disabled={busyId !== null}
                className="flex min-h-11 flex-1 cursor-pointer flex-wrap items-baseline justify-between gap-x-3 rounded-lg py-2 pr-1 text-left text-sm wrap-anywhere hover:text-[var(--accent)]"
              >
                <span className="min-w-0 flex-1">
                  <span className="block">{item.text}</span>
                  {item.note && (
                    <span className="block truncate text-xs text-[var(--ink-soft)]">{item.note}</span>
                  )}
                </span>
                <span className={`shrink-0 text-xs ${overdue ? 'font-medium text-[var(--accent)]' : 'text-[var(--ink-soft)]'}`}>
                  {timingLabel}
                </span>
              </Button>
            </motion.div>
          );
        })}

        {undo && (
          <motion.div
            key={'done-' + undo.id}
            className="flex min-h-11 items-center gap-2.5 text-sm text-[var(--ink-soft)]"
            initial={reduced ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={beats.slide}
          >
            <span className="grid size-[18px] shrink-0 place-items-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)]">
              <DrawCheck size={13} />
            </span>
            <span role="status" className="truncate">
              <span className="sr-only">Completada </span>
              {undo.text}
            </span>
            <Button
              variant="quiet"
              disabled={busyId !== null}
              aria-label={'Deshacer «' + undo.text + '»'}
              className="ml-auto shrink-0 text-[var(--accent)]"
              onClick={() => void toggle(undo, true)}
            >
              Deshacer
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {failed && (
        <p role="alert" className="py-1 text-xs text-[var(--danger)]">
          No se pudo actualizar la tarea. Inténtalo de nuevo.
        </p>
      )}

      <div className="pt-1">
        <Button
          variant="quiet"
          aria-label={'Añadir tarea de ' + course}
          className="-ml-3 inline-flex items-center gap-1.5 text-xs"
          onClick={() => {
            const now = new Date().toISOString();
            edit({
              id: crypto.randomUUID(),
              text: '',
              course,
              bucket: 'today',
              createdAt: now,
              updatedAt: now,
              done: false,
            });
          }}
        >
          <Plus size={14} />
          Tarea
        </Button>
      </div>

      {editing && (
        <TodoEditSheet
          item={editing}
          creating={!editing.text}
          courses={courses}
          onClose={() => edit(undefined)}
          onSave={(patch) => write({ ...editing, ...patch, updatedAt: new Date().toISOString() })}
          onDelete={
            editing.text
              ? () => write({ ...editing, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
              : undefined
          }
        />
      )}
    </div>
  );
}
