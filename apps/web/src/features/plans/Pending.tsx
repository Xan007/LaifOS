import { useBackHandler } from '../../lib/navigation-history';
import { DrawCheck } from '../../components/ui/Completion';
import { TaskSchedule } from './TaskSchedule';
import { describe } from '../schedule/calendar';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowUp, Check, Focus, Plus, AlignLeft } from 'lucide-react';
import { Button, Chip, IconButton, Input } from '../../components/ui/Controls';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Clock } from './Clock';
import { BucketPicker, PendingRow } from './PendingRow';
import { filters, horizons, type PendingState } from './hooks/usePending';
import './pending.css';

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

export function Pending({ state }: { state: PendingState }) {
  const { view, visible, notice } = state;
  const help = (view === 'today' || view === 'all') && state.candidates.length > 1;
  useBackHandler(Boolean(state.active), () => state.focus(undefined), 'pending-focus');
  return (
    <>
      <nav aria-label="Vistas de pendientes" className="todo-filters">
        {filters.map(key => (
          <Chip key={key} aria-label={horizons[key]} aria-pressed={view === key} onClick={() => state.filter(key)}>
            {horizons[key]} <span>{state.counts(key)}</span>
          </Chip>
        ))}
      </nav>
      <div className="min-w-0">
        {state.active ? <TaskFocus state={state} /> : (
          <>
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
