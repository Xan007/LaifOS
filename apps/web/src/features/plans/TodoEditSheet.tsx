import { useId, useState } from 'react';
import { CalendarDays, ChevronDown, GraduationCap, StickyNote, Trash2 } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Timing, TodoBucket, TodoItem } from '@laifos/core';
import { Button, Chip, IconButton, Input, SegmentedControl } from '../../components/ui/Controls';
import { SPRING_TACTILE, timing as motionTiming } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { describe } from '../schedule/calendar';
import { SchedulePicker } from '../schedule/SchedulePicker';
import { TodaySheet } from '../today/TodaySheet';
import { normalizeCourseKey } from './taskDates';
import { subjectHue } from '../university/campusSchedule';

const BUCKETS: readonly { id: TodoBucket; label: string }[] = [
  { id: 'today', label: 'Hoy' },
  { id: 'week', label: 'Esta semana' },
  { id: 'someday', label: 'Sin prisa' },
];

export function TodoEditSheet({
  item,
  creating = false,
  courses = [],
  onClose,
  onSave,
  onDelete,
  onConvert,
}: {
  creating?: boolean;
  item: TodoItem;
  courses?: readonly string[];
  onClose: () => void;
  onSave: (patch: Partial<TodoItem>) => void | Promise<boolean | void>;
  onDelete?: () => void | Promise<unknown>;
  onConvert?: () => void | Promise<unknown>;
}) {
  const reduced = useReducedMotion();
  const formId = useId();
  const [text, setText] = useState(item.text);
  const [note, setNote] = useState(item.note ?? '');
  const [course, setCourse] = useState(item.course ?? '');
  const [customCourse, setCustomCourse] = useState(false);
  const [bucket, setBucket] = useState<TodoBucket>(item.bucket);
  const [timing, setTiming] = useState<Timing | undefined>(item.timing);
  const [scheduleOpen, setScheduleOpen] = useState(() => Boolean(item.timing));
  const [courseOpen, setCourseOpen] = useState(() => Boolean(item.course));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const scheduleSummary = describe(timing, item.completions) || 'Sin fecha ni repetición';

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError('');
    try {
      const keepDone = item.done && (!item.timing?.repeat || Boolean(timing?.repeat));
      const result = await onSave({
        text: trimmed,
        note: note.trim() || undefined,
        course: course.trim() || undefined,
        bucket,
        timing,
        done: keepDone,
      });
      if (result === false) {
        setError('No se pudo guardar el cambio.');
        return;
      }
      onClose();
    } catch {
      setError('No se pudo guardar el cambio.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <TodaySheet title={creating ? 'Nueva tarea' : 'Editar pendiente'} close={() => { if (!busy) onClose(); }}
      footer={(
        <div className="app-sheet-actions">
          {onDelete && (
            <IconButton
              variant="compact"
              aria-label="Eliminar pendiente"
              title="Eliminar"
              disabled={busy}
              className="text-[var(--ink-soft)] hover:text-[var(--danger)]"
              onClick={async () => {
                setBusy(true);
                try {
                  await onDelete();
                  onClose();
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Trash2 size={16} />
            </IconButton>
          )}
          {onConvert && !item.done && (
            <Button
              variant="quiet"
              disabled={busy}
              className="inline-flex items-center gap-1.5 text-xs"
              onClick={async () => {
                setBusy(true);
                try {
                  await onConvert();
                  onClose();
                } finally {
                  setBusy(false);
                }
              }}
            >
              <StickyNote size={14} />
              Pasar a plan
            </Button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <Button variant="quiet" disabled={busy} onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit" form={formId}
              variant="primary"
              disabled={busy || !text.trim()}
            >
              {busy ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </div>
      )}
    >
      <form id={formId} className="grid min-w-0 gap-4" onSubmit={(e) => void handleSubmit(e)}>
        <div className="grid gap-2">
          <Input
            className="today-field"
            aria-label="Título del pendiente"
            placeholder="¿Qué queda pendiente?"
            maxLength={280}
            value={text}
            disabled={busy}
            onChange={(e) => setText(e.target.value)}
          />
          <Input
            className="today-field !text-sm text-[var(--ink-soft)]"
            aria-label="Nota breve"
            placeholder="Nota breve (opcional)"
            maxLength={240}
            value={note}
            disabled={busy}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <AnimatePresence initial={false}>
          {!timing && (
            <motion.div
              key="horizon-picker"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={motionTiming.quick}
              className="grid gap-1.5"
            >
              <span className="text-xs font-medium text-[var(--ink-soft)]">Horizonte</span>
              <SegmentedControl
                aria-label="Horizonte"
                className="grid grid-cols-3 gap-1 rounded-2xl bg-[var(--bg-inset)] p-1"
              >
                {BUCKETS.map((option) => {
                  const active = bucket === option.id;
                  return (
                    <Chip
                      key={option.id}
                      aria-pressed={active}
                      disabled={busy}
                      className={`relative min-h-9 rounded-xl px-2 text-xs font-medium transition-colors ${
                        active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)]'
                      }`}
                      onClick={() => {
                        if (!active) triggerHaptic('selection');
                        setBucket(option.id);
                      }}
                    >
                      {active && (
                        <motion.span
                          layoutId="todo-edit-bucket-pill"
                          transition={SPRING_TACTILE}
                          aria-hidden
                          className="pointer-events-none absolute inset-0 rounded-xl bg-[var(--bg-elevated)] shadow-[0_1px_2px_oklch(0_0_0/0.08)]"
                        />
                      )}
                      <span className="relative z-10">{option.label}</span>
                    </Chip>
                  );
                })}
              </SegmentedControl>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
          <div className="py-1">
            <button
              type="button"
              aria-expanded={scheduleOpen}
              onClick={() => {
                triggerHaptic('selection');
                setScheduleOpen((v) => !v);
              }}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-1 text-left transition-colors hover:text-[var(--accent)]"
            >
              <CalendarDays size={16} className={timing ? 'shrink-0 text-[var(--accent)]' : 'shrink-0 text-[var(--ink-soft)]'} />
              <span className="text-sm font-medium text-[var(--ink)]">Cuándo y repetir</span>
              <span className={`ml-auto truncate text-xs ${timing ? 'text-[var(--accent)]' : 'text-[var(--ink-soft)]'}`}>
                {scheduleSummary}
              </span>
              <ChevronDown
                size={15}
                className={`shrink-0 text-[var(--ink-soft)] transition-transform duration-200 ${scheduleOpen ? 'rotate-180' : ''}`}
              />
            </button>
            <AnimatePresence initial={false}>
              {scheduleOpen && (
                <motion.div
                  key="schedule-body"
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={motionTiming.quick}
                  className="pb-2"
                >
                  <SchedulePicker
                    expanded
                    value={timing}
                    change={setTiming}
                    history={item.completions}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="py-1">
            <button
              type="button"
              aria-expanded={courseOpen}
              onClick={() => {
                triggerHaptic('selection');
                setCourseOpen((v) => !v);
              }}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-1 text-left transition-colors hover:text-[var(--accent)]"
            >
              <GraduationCap size={16} className={course ? 'shrink-0 text-[var(--accent)]' : 'shrink-0 text-[var(--ink-soft)]'} />
              <span className="text-sm font-medium text-[var(--ink)]">Materia</span>
              <span className={`ml-auto truncate text-xs ${course ? 'text-[var(--accent)]' : 'text-[var(--ink-soft)]'}`}>
                {course || 'Ninguna'}
              </span>
              <ChevronDown
                size={15}
                className={`shrink-0 text-[var(--ink-soft)] transition-transform duration-200 ${courseOpen ? 'rotate-180' : ''}`}
              />
            </button>
            <AnimatePresence initial={false}>
              {courseOpen && (
                <motion.div
                  key="course-body"
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={motionTiming.quick}
                  className="grid gap-2 pb-3 pt-1"
                >
                  <div className="flex flex-wrap gap-1.5">
                    <Chip
                      aria-pressed={!course && !customCourse}
                      disabled={busy}
                      className="!min-h-8 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
                      onClick={() => { setCourse(''); setCustomCourse(false); }}
                    >
                      Ninguna
                    </Chip>
                    {courses.map((name) => {
                      const selected = !customCourse && normalizeCourseKey(course) === normalizeCourseKey(name);
                      return (
                        <Chip
                          key={name}
                          aria-pressed={selected}
                          disabled={busy}
                          className="inline-flex !min-h-8 items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
                          onClick={() => { setCourse(name); setCustomCourse(false); }}
                        >
                          {!selected && (
                            <span
                              aria-hidden
                              className="size-1.5 rounded-full"
                              style={{ background: `oklch(0.68 0.14 ${subjectHue(name)})` }}
                            />
                          )}
                          <span className="max-w-[180px] truncate">{name}</span>
                        </Chip>
                      );
                    })}
                    <Chip
                      aria-pressed={customCourse}
                      disabled={busy}
                      className="!min-h-8 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
                      onClick={() => setCustomCourse((v) => !v)}
                    >
                      Otra…
                    </Chip>
                  </div>
                  {customCourse && (
                    <Input
                      autoFocus
                      className="today-field !text-sm"
                      aria-label="Nombre de la materia"
                      placeholder="Ej. Cálculo, Programación…"
                      maxLength={100}
                      value={course}
                      disabled={busy}
                      onChange={(e) => setCourse(e.target.value)}
                    />
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-[var(--danger)]">
            {error}
          </p>
        )}
      </form>
    </TodaySheet>
  );
}
