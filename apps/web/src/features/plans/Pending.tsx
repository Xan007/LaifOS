import { useBackHandler } from '../../lib/navigation-history';
import { DrawCheck } from '../../components/ui/Completion';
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
  ChevronDown,
  Cloud,
  Focus,
  Layers,
  Plus,
  Sun,
} from 'lucide-react';
import { Button, Chip, IconButton, Input } from '../../components/ui/Controls';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { FocusWorkspaceLayout, useFocusWorkspace } from '../../components/layout/FocusWorkspaceLayout';
import { SPRING_TACTILE } from '../../lib/motion';
import { Clock } from './Clock';
import { BucketPicker, PendingRow } from './PendingRow';
import { filters, horizons, type PendingState } from './hooks/usePending';
import './pending.css';

const filterIcons = {
  today: Sun,
  week: CalendarDays,
  upcoming: CalendarClock,
  someday: Cloud,
  all: Layers,
  done: CheckCircle2,
} as const;

const empty = {
  upcoming: 'Aquí aparecerán los pendientes con fecha futura.',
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
  const input = useRef<HTMLInputElement>(null);
  return (
    <form
      className="todo-capture"
      onSubmit={event => {
        event.preventDefault();
        if (!text.trim()) return;
        state.add(text.trim(), note.trim());
        title('');
        detail('');
        expand(false);
        input.current?.focus();
      }}
    >
      <div className="flex items-center">
        <Plus size={18} className={(text.trim() ? "hidden sm:block " : "") + "shrink-0 text-[var(--ink-soft)]"} />
        <Input ref={input} placeholder="Añadir pendiente…" value={text} maxLength={280}
          onChange={event => title(event.target.value)} />
        {text.trim() && (
          <IconButton aria-label="Añadir nota" aria-expanded={expanded} onClick={() => expand(!expanded)}>
            <AlignLeft size={16} />
          </IconButton>
        )}
        <TaskSchedule label="nuevo pendiente" value={state.timing} change={state.schedule} />
        {!state.timing && <BucketPicker value={state.bucket} assign={state.assign} />}
        {text.trim() && (
          <IconButton type="submit" className="todo-add" aria-label="Añadir pendiente"><ArrowUp size={17} /></IconButton>
        )}
      </div>
      {state.timing && <p className="pb-2 pl-1 text-xs text-[var(--ink-soft)]">{describe(state.timing)}</p>}
      {expanded && (
        <Input autoFocus placeholder="Nota breve" value={note} maxLength={240} onChange={e => detail(e.target.value)} />
      )}
    </form>
  );
}

function TaskFocus({ state }: { state: PendingState }) {
  const item = state.active;
  if (!item) return null;
  return (
    <section className="pl-focus mx-auto max-w-lg">
      <Button onClick={() => state.focus(undefined)}><ArrowLeft size={15} /> Volver a la lista</Button>
      <div className="pl-task text-center">
        <h1 className="font-semibold tracking-tight">{item.text}</h1>
        {item.note && <p className="text-[var(--ink-soft)]">{item.note}</p>}
        <Clock key={item.id} />
        <div className="mt-5 flex items-center justify-center gap-3">
          {state.candidates.length > 1 && <Button onClick={state.pick}>Otro</Button>}
          <Button className="pl-primary" onClick={() => void state.complete(item)}><Check size={16} /> Hecho</Button>
        </div>
      </div>
    </section>
  );
}

function PendingTitleSwitcher({ label }: { label: string }) {
  const { openMobile } = useFocusWorkspace();
  return (
    <button
      type="button"
      onClick={openMobile}
      aria-haspopup="dialog"
      className="mb-3 inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-xl font-semibold tracking-tight text-[var(--ink)] md:hidden"
    >
      <span>{label}</span>
      <ChevronDown size={18} className="shrink-0 text-[var(--ink-soft)]" />
    </button>
  );
}

export function Pending({ state }: { state: PendingState }) {
  const { view, visible, notice } = state;
  const help = (view === 'today' || view === 'all') && state.candidates.length > 1;
  useBackHandler(Boolean(state.active), () => state.focus(undefined), 'pending-focus');
  return (
    <>
      <FocusWorkspaceLayout
        storageKey="pending"
        panelLabel="Vistas"
        panelAriaLabel="Vistas de pendientes"
        mobilePattern="title-switcher"
        mobileSheetTitle="Vistas"
        panel={({ closeMobile }) => (
          <nav aria-label="Vistas de pendientes" className="todo-filters">
            {filters.map((key) => {
              const active = view === key;
              const Icon = filterIcons[key];
              const count = state.counts(key);
              return (
                <Fragment key={key}>
                  {key === 'done' && <div className="todo-filters-sep" aria-hidden="true" />}
                  <Chip
                    aria-label={horizons[key]}
                    aria-pressed={active}
                    onClick={() => {
                      state.filter(key);
                      closeMobile();
                    }}
                    className={`relative flex min-h-11 w-full items-center justify-between gap-2.5 rounded-xl px-3 text-left text-sm transition-colors ${
                      active
                        ? 'font-medium text-[var(--ink)]'
                        : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="pending-filter-active"
                        transition={SPRING_TACTILE}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-xl bg-[var(--bg-inset)]"
                      />
                    )}
                    <span className="relative z-10 inline-flex min-w-0 items-center gap-2.5">
                      <Icon
                        size={16}
                        className={active ? 'shrink-0 text-[var(--accent)]' : 'shrink-0 text-[var(--ink-faint)]'}
                      />
                      <span className="truncate">{horizons[key]}</span>
                    </span>
                    <span
                      className={`relative z-10 text-xs tabular-nums ${
                        active ? 'text-[var(--ink-soft)]' : 'text-[var(--ink-faint)]'
                      }`}
                    >
                      {count > 0 ? count : ''}
                    </span>
                  </Chip>
                </Fragment>
              );
            })}
          </nav>
        )}
      >
        <div className="min-w-0">
          {state.active ? <TaskFocus state={state} /> : (
            <>
              <PendingTitleSwitcher label={horizons[view]} />
              {view !== 'done' && <Capture state={state} />}
              <ul key={view} aria-label={horizons[view]}>
                <AnimatePresence initial={false} custom={notice?.message === "Pendiente hecho" ? notice.undo?.id : undefined}>
                  {visible.map(item => <PendingRow key={item.id} item={item} state={state} />)}
                </AnimatePresence>
              </ul>
              {!visible.length && <p className="py-12 text-center text-sm text-[var(--ink-soft)]">{empty[view]}</p>}
              {help && (
                <footer className="todo-help">
                  Si no sabes por dónde empezar
                  <Button onClick={state.pick}><Focus size={16} /> Enfocar uno</Button>
                </footer>
              )}
            </>
          )}
        </div>
      </FocusWorkspaceLayout>
      {notice && createPortal(
        <motion.div role="status" className="todo-notice" initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
          {notice.message === 'Pendiente hecho' && <DrawCheck key={notice.undo?.id}/>}
          {notice.message}
          {notice.undo && <Button onClick={state.undo}>Deshacer</Button>}
        </motion.div>, document.body,
      )}
      {state.confirm && (
        <BottomSheet title="¿Limpiar hechos?" close={() => state.ask(false)}>
          <p className="py-4 text-sm">Se limpiará la lista. Los planes y las próximas repeticiones se conservan.</p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => state.ask(false)}>Cancelar</Button>
            <Button className="pl-primary" onClick={state.clear}>Limpiar</Button>
          </div>
        </BottomSheet>
      )}
    </>
  );
}
