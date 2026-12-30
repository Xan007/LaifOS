import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { GraduationCap } from 'lucide-react';
import { DrawCheck } from '../../components/ui/Completion';
import { beats, timing as motionTiming } from '../../lib/motion';
import { useEffect, useState } from 'react';
import { Button, Chip, IconButton } from '../../components/ui/Controls';
import type { Timing, TodoItem } from '@laifos/core';
import { TaskSchedule } from '../plans/TaskSchedule';
import { normalizeCourseKey } from '../plans/taskDates';
import { describe } from '../schedule/calendar';
import { subjectHue } from '../university/campusSchedule';

export function QuickTodo({
  write,
  focused = false,
  courses = [],
}: {
  write: (item: TodoItem) => Promise<boolean>;
  focused?: boolean;
  courses?: readonly string[];
}) {
  const [text, setText] = useState<string | undefined>(focused ? '' : undefined);
  const [schedule, setSchedule] = useState<Timing>();
  const [course, setCourse] = useState<string>();
  const [pickingCourse, setPickingCourse] = useState(false);
  const [message, setMessage] = useState('');
  const reduced = useReducedMotion();
  const saved = message === 'Guardado' || message === 'Guardado para hoy';
  useEffect(() => {
    if (!saved) return;
    const id = window.setTimeout(() => setMessage(''), 2400);
    return () => clearTimeout(id);
  }, [saved]);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!text?.trim() || busy) return;
    const now = new Date().toISOString();
    setBusy(true);
    try {
      const ok = await write({
        id: crypto.randomUUID(),
        text: text.trim(),
        course,
        bucket: 'today',
        timing: schedule,
        createdAt: now,
        updatedAt: now,
        done: false,
      });
      if (ok) {
        setText(focused ? '' : undefined);
        setSchedule(undefined);
        setCourse(undefined);
        setPickingCourse(false);
      }
      setMessage(ok ? (schedule ? 'Guardado' : 'Guardado para hoy') : 'No se pudo guardar. Inténtalo otra vez.');
    } catch {
      setMessage('No se pudo guardar. Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  }

  function closeForm() {
    if (busy) return;
    setText(focused ? '' : undefined);
    setSchedule(undefined);
    setCourse(undefined);
    setPickingCourse(false);
  }

  return (
    <div className={text === undefined ? 'text-sm text-[var(--ink-soft)]' : 'w-full text-sm text-[var(--ink-soft)]'}>
      {text === undefined ? (
        <Button variant="quiet" onClick={() => { setText(''); setMessage(''); }} aria-label="Apuntar pendiente">
          + Pendiente
        </Button>
      ) : (
        <motion.form
          initial={reduced ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={motionTiming.quick}
          className="grid gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="flex flex-wrap items-center gap-1">
            <input
              autoFocus
              aria-label="Pendiente de hoy"
              placeholder="¿Qué queda para hoy?"
              maxLength={200}
              className="min-w-0 flex-1 rounded-lg bg-[var(--bg-inset)] px-3 py-2 text-[var(--ink)]"
              value={text}
              disabled={busy}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') closeForm();
              }}
            />
            {courses.length > 0 && (
              <IconButton
                variant="compact"
                aria-label="Ligar a una materia"
                aria-expanded={pickingCourse}
                title={course ? `Materia: ${course}` : 'Ligar a una materia'}
                className={course ? 'text-[var(--accent)]' : 'text-[var(--ink-soft)]'}
                onClick={() => setPickingCourse((v) => !v)}
              >
                <GraduationCap size={16} />
              </IconButton>
            )}
            {!focused && <TaskSchedule label="nuevo pendiente" value={schedule} change={setSchedule} />}
            <Button type="submit" variant="primary" disabled={busy || !text.trim()}>
              Guardar
            </Button>
            {!focused && <Button type="button" variant="quiet" disabled={busy} onClick={closeForm}>
              Cancelar
            </Button>}
          </div>
          {pickingCourse && courses.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 px-0.5 pt-0.5">
              {courses.map((name) => {
                const selected = course != null && normalizeCourseKey(course) === normalizeCourseKey(name);
                return (
                  <Chip
                    key={name}
                    aria-pressed={selected}
                    className="inline-flex !min-h-8 items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
                    onClick={() => setCourse(selected ? undefined : name)}
                  >
                    {!selected && (
                      <span
                        aria-hidden
                        className="size-1.5 rounded-full"
                        style={{ background: `oklch(0.68 0.14 ${subjectHue(name)})` }}
                      />
                    )}
                    <span className="max-w-[160px] truncate">{name}</span>
                  </Chip>
                );
              })}
            </div>
          )}
          {(schedule || course) && (
            <p className="flex flex-wrap items-center gap-2 px-1 text-xs">
              {course && (
                <span className="inline-flex items-center gap-1.5 text-[var(--ink)]">
                  <span
                    aria-hidden
                    className="size-1.5 rounded-full"
                    style={{ background: `oklch(0.68 0.14 ${subjectHue(course)})` }}
                  />
                  {course}
                </span>
              )}
              {schedule && <span className="text-[var(--accent)]">{describe(schedule)}</span>}
            </p>
          )}
        </motion.form>
      )}
      <span role="status">
        <AnimatePresence>
          {message && (
            <motion.span
              key={message}
              className="inline-flex items-center gap-1.5 px-2 text-xs text-[var(--accent)]"
              initial={reduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={beats.slide}
            >
              {saved && <DrawCheck size={14} />}
              {message}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </div>
  );
}
