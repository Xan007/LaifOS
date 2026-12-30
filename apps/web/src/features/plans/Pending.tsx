import { Jar } from '../album/Jar';
import { Origami } from '../album/Origami';
import { capacity,papers } from '../album/history';
import { AlbumLink } from '../album/Album';
import { useBackHandler } from '../../lib/navigation-history';
import { TaskSchedule } from './TaskSchedule';
import { describe } from '../schedule/calendar';
import { Fragment, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlignLeft,
  ArrowLeft,
  ArrowUp,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  Cloud,
  Dices,
  GraduationCap,
  Layers,
  Plus,
  Sun,
  X,
} from 'lucide-react';
import { Button, Chip, IconButton, Input } from '../../components/ui/Controls';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { subjectHue } from '../university/campusSchedule';
import { Clock } from './Clock';
import { BucketPicker, PendingRow } from './PendingRow';
import { TaskRaffleSheet } from './TaskRaffleSheet';
import { filters, horizons, type PendingState } from './hooks/usePending';
import { normalizeCourseKey, raffleCandidates } from './taskDates';
import './pending.css';

const filterIcons = {
  today: Sun,
  week: CalendarDays,
  upcoming: CalendarClock,
  tasks: GraduationCap,
  someday: Cloud,
  all: Layers,
  done: CheckCircle2,
} as const;

const empty = {
  upcoming: 'Aquí aparecerán los pendientes con fecha futura.',
  tasks: 'Aquí aparecerán tus tareas ligadas a una clase.',
  all: 'No hay pendientes por ahora.',
  today: 'Hoy está despejado.',
  week: 'No hay nada anotado para esta semana.',
  someday: 'Aquí puedes dejar lo que puede esperar.',
  done: 'Lo que marques como hecho aparecerá aquí.',
};

function Capture({ state }: { state: PendingState }) {
  const [text, title] = useState('');
  const [note, detail] = useState('');
  const [expanded, expand] = useState(false);
  const [pickingCourse, setPickingCourse] = useState(false);
  const [wantCustomCourse, setWantCustomCourse] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [customCourse, setCustomCourse] = useState('');
  const activeCourse = state.captureCourse ?? state.courseFilter;
  const isTasksView = state.view === 'tasks';
  const showCoursePicker =
    pickingCourse || (isTasksView && !activeCourse && (text.trim().length > 0 || state.courses.length === 0));

  return (
    <form
      className="todo-capture"
      aria-busy={saving}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!text.trim() || saving) return;
        const course = activeCourse ?? (isTasksView || wantCustomCourse ? customCourse : undefined);
        if (isTasksView && !course?.trim()) {
          setPickingCourse(true);
        }
        setSaving(true);
        const saved = await state.add(text.trim(), note.trim(), course);
        setSaving(false);
        if (!saved) return;
        setCustomCourse('');
        setWantCustomCourse(false);
        title('');
        detail('');
        expand(false);
        setPickingCourse(false);
        input.current?.focus();
      }}
    >
      <div className="flex items-center">
        <Plus size={18} className={(text.trim() ? 'hidden sm:block ' : '') + 'shrink-0 text-[var(--ink-soft)]'} />
        <Input
          ref={input}
          readOnly={saving}
          placeholder={isTasksView ? (activeCourse ? `Añadir tarea de ${activeCourse}…` : 'Añadir tarea…') : 'Añadir pendiente…'}
          value={text}
          maxLength={280}
          onChange={(event) => title(event.target.value)}
        />
        {text.trim() && (
          <IconButton aria-label="Añadir nota" aria-expanded={expanded} onClick={() => expand(!expanded)}>
            <AlignLeft size={16} />
          </IconButton>
        )}
        {(state.courses.length > 0 || isTasksView) && (
          <IconButton
            aria-label="Ligar a una materia"
            aria-expanded={showCoursePicker}
            title={activeCourse ? `Materia: ${activeCourse}` : 'Ligar a una materia'}
            className={activeCourse ? 'text-[var(--accent)]' : 'text-[var(--ink-soft)]'}
            onClick={() => setPickingCourse((v) => !v)}
          >
            <GraduationCap size={16} />
          </IconButton>
        )}
        <TaskSchedule label="nuevo pendiente" value={state.timing} change={state.schedule} />
        {!state.timing && <BucketPicker value={state.bucket} assign={state.assign} />}
        {text.trim() && (
          <IconButton type="submit" disabled={saving} className="todo-add" aria-label="Añadir pendiente">
            <ArrowUp size={17} />
          </IconButton>
        )}
      </div>

      {activeCourse && !showCoursePicker && (
        <div className="flex items-center border-t border-[var(--line)] py-1.5 pr-1">
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[var(--bg-inset)] py-0.5 pl-2.5 pr-1 text-xs font-medium text-[var(--ink)]">
            <span
              aria-hidden
              className="size-1.5 shrink-0 rounded-full"
              style={{ background: `oklch(0.68 0.14 ${subjectHue(activeCourse)})` }}
            />
            <span className="truncate">{activeCourse}</span>
            <button
              type="button"
              aria-label={`Quitar materia ${activeCourse}`}
              onClick={() => {
                state.setCaptureCourse(undefined);
                if (state.courseFilter) state.setCourseFilter(undefined);
              }}
              className="inline-flex !min-h-6 !min-w-6 size-6 shrink-0 cursor-pointer items-center justify-center rounded-full !p-0 text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
            >
              <X size={12} />
            </button>
          </span>
        </div>
      )}

      {showCoursePicker && (
        <div className="border-t border-[var(--line)] py-2 pr-1">
          {state.courses.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {state.courses.map((course) => {
                const selected =
                  !wantCustomCourse &&
                  activeCourse != null &&
                  normalizeCourseKey(activeCourse) === normalizeCourseKey(course);
                return (
                  <Chip
                    key={course}
                    aria-pressed={selected}
                    className="inline-flex !min-h-8 items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
                    onClick={() => {
                      setCustomCourse('');
                      setWantCustomCourse(false);
                      state.setCaptureCourse(selected ? undefined : course);
                      if (selected && state.courseFilter) state.setCourseFilter(undefined);
                    }}
                  >
                    {!selected && (
                      <span
                        aria-hidden
                        className="size-1.5 rounded-full"
                        style={{ background: `oklch(0.68 0.14 ${subjectHue(course)})` }}
                      />
                    )}
                    <span className="max-w-[180px] truncate">{course}</span>
                  </Chip>
                );
              })}
              <Chip
                aria-pressed={wantCustomCourse}
                className="!min-h-8 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
                onClick={() => {
                  const next = !wantCustomCourse;
                  setWantCustomCourse(next);
                  if (next) state.setCaptureCourse(undefined);
                }}
              >
                Otra…
              </Chip>
            </div>
          )}
          {(state.courses.length === 0 || wantCustomCourse) && (
            <Input
              aria-label="Materia"
              placeholder="Nombre de la materia"
              maxLength={100}
              readOnly={saving}
              className={state.courses.length > 0 ? 'mt-2' : ''}
              value={customCourse}
              onChange={(event) => setCustomCourse(event.target.value)}
            />
          )}
        </div>
      )}

      {state.timing && <p className="pb-2 pl-1 text-xs text-[var(--ink-soft)]">{describe(state.timing)}</p>}
      {expanded && (
        <Input autoFocus readOnly={saving} placeholder="Nota breve" value={note} maxLength={240} onChange={(e) => detail(e.target.value)} />
      )}
    </form>
  );
}

function TaskFocus({ state }: { state: PendingState }) {
  const item = state.active;
  if (!item) return null;
  return (
    <section className="pl-focus mx-auto max-w-lg">
      <Button onClick={() => state.focus(undefined)}>
        <ArrowLeft size={15} /> Volver a la lista
      </Button>
      <div className="pl-task text-center">
        {item.course && (
          <p className="mb-2 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[var(--ink-soft)]">
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{ background: `oklch(0.68 0.14 ${subjectHue(item.course)})` }}
            />
            {item.course}
          </p>
        )}
        <h1 className="font-semibold tracking-tight">{item.text}</h1>
        {item.note && <p className="text-[var(--ink-soft)]">{item.note}</p>}
        <Clock key={item.id} />
        <div className="mt-5 flex items-center justify-center gap-3">
          {state.candidates.length > 1 && <Button onClick={state.pick}>Otro</Button>}
          <Button className="pl-primary" onClick={() => void state.complete(item)}>
            <Check size={16} /> Hecho
          </Button>
        </div>
      </div>
    </section>
  );
}

export function Pending({ state }: { state: PendingState }) {
  const { view, visible, notice } = state;
  const count=papers(state.allTodos).length;
  const full=count>0&&count%capacity===0;
  const [raffleOpen, setRaffleOpen] = useState(false);
  const canRaffle = view !== 'done' && raffleCandidates(state.allTodos, state.today).length >= 2;
  useBackHandler(Boolean(state.active), () => state.focus(undefined), 'pending-focus');

  return (
    <>
      <div className="mx-auto w-full min-w-0 max-w-3xl">
        {state.active ? (
          <TaskFocus state={state} />
        ) : (
          <>
            <nav
              aria-label="Vistas de pendientes"
              data-no-swipe="true"
              className="todo-filters mb-4 flex items-center gap-1 overflow-x-auto pb-1"
            >
              {filters.map((key) => {
                const active = view === key;
                const Icon = filterIcons[key];
                const count = state.counts(key);
                return (
                  <Fragment key={key}>
                    {key === 'done' && <span className="todo-filters-sep" aria-hidden="true" />}
                    <Chip
                      aria-label={horizons[key]}
                      aria-pressed={active}
                      onClick={() => {
                        if (!active) triggerHaptic('selection');
                        state.filter(key);
                      }}
                      className={`relative inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs transition-colors ${
                        active
                          ? 'font-medium text-[var(--ink)]'
                          : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="pending-filter-active"
                          transition={SPRING_TACTILE}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-full bg-[var(--bg-inset)]"
                        />
                      )}
                      <Icon
                        size={14}
                        className={`relative z-10 shrink-0 ${active ? 'text-[var(--accent)]' : 'text-[var(--ink-faint)]'}`}
                      />
                      <span className="relative z-10">{horizons[key]}</span>
                      {count > 0 && (
                        <span
                          className={`relative z-10 text-[11px] tabular-nums ${
                            active ? 'text-[var(--ink-soft)]' : 'text-[var(--ink-faint)]'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </Chip>
                  </Fragment>
                );
              })}
            </nav>

            {view !== 'done' && <Capture state={state} />}
            {view === 'tasks' && state.courses.length > 1 && (
              <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por materia">
                <Chip
                  aria-pressed={!state.courseFilter}
                  className="!min-h-8 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
                  onClick={() => state.setCourseFilter(undefined)}
                >
                  Todas
                </Chip>
                {state.courses.map((course) => {
                  const key = normalizeCourseKey(course);
                  const active =
                    state.courseFilter != null && normalizeCourseKey(state.courseFilter) === key;
                  const count = state.courseCounts.get(key) ?? 0;
                  return (
                    <Chip
                      key={course}
                      aria-pressed={active}
                      className="inline-flex !min-h-8 items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--accent-ink)]"
                      onClick={() => state.setCourseFilter(active ? undefined : course)}
                    >
                      {!active && (
                        <span
                          aria-hidden
                          className="size-1.5 rounded-full"
                          style={{ background: `oklch(0.68 0.14 ${subjectHue(course)})` }}
                        />
                      )}
                      <span className="max-w-[180px] truncate">{course}</span>
                      {count > 0 && (
                        <span className="text-[11px] tabular-nums opacity-75">{count}</span>
                      )}
                    </Chip>
                  );
                })}
              </div>
            )}
            <ul key={view} aria-label={horizons[view]}>
              <AnimatePresence initial={false} custom={notice?.message === 'Pendiente hecho' ? notice.undo?.id : undefined}>
                {visible.map((item) => (
                  <PendingRow key={item.id} item={item} state={state} />
                ))}
              </AnimatePresence>
            </ul>
            {!visible.length && <p className="py-12 text-center text-sm text-[var(--ink-soft)]">{empty[view]}</p>}
            <div className="text-center">
              <AlbumLink page="jar"><Jar drop count={count}/>{full?'Ver figura':'Frasco '+(count%capacity)+' de '+capacity}</AlbumLink>
            </div>
            {canRaffle && (
              <footer className="todo-help">
                ¿No sabes por cuál empezar?
                <Button onClick={() => setRaffleOpen(true)}>
                  <Dices size={15} /> Sorteo
                </Button>
              </footer>
            )}
          </>
        )}
      </div>
      {notice &&
        createPortal(
          <motion.div role="status" className="todo-notice" initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
            {notice.message === 'Pendiente hecho' && <span className="paper-catch" key={notice.undo?.id}> {full?<Origami play index={count/capacity-1}/>:<Jar count={count} drop/>}</span>}
            {full&&notice.message==='Pendiente hecho'?<AlbumLink page="jar">Ver figura de papel</AlbumLink>:notice.message}
            {notice.undo && <Button onClick={state.undo}>Deshacer</Button>}
          </motion.div>,
          document.body,
        )}
      {state.confirm && (
        <BottomSheet title="¿Limpiar hechos?" close={() => state.ask(false)}
          footer={(
            <div className="app-sheet-actions">
              <Button variant="quiet" onClick={() => state.ask(false)}>Cancelar</Button>
              <Button variant="primary" onClick={state.clear}>
                Limpiar
              </Button>
            </div>
          )}
        >
          <p className="py-4 text-sm">Los pendientes sin repetición también se quitarán del frasco. Se conservan los planes y las próximas repeticiones.</p>
        </BottomSheet>
      )}
      {raffleOpen && (
        <TaskRaffleSheet
          todos={state.allTodos}
          today={state.today}
          onClose={() => setRaffleOpen(false)}
          onFocus={(item) => {
            if (state.view !== 'all' && !visible.some((v) => v.id === item.id)) {
              state.filter('all');
            }
            state.focus(item.id);
          }}
          onComplete={(item) => state.complete(item)}
        />
      )}
    </>
  );
}
