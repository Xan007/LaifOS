import { useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { CalendarDays, ChevronDown, Plus, X } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { Sheet } from '../../components/ui/Sheet';
import { SegmentedSubTabs } from '../../components/ui/SegmentedSubTabs';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { civil, local, shift } from '../schedule/calendar';
import { DateGrid } from '../schedule/DateGrid';
import {
  generationOrderLabel,
  growthFor,
  leafFor,
  leafTone,
  partitionLeavesByGeneration,
} from './leaves';
import { species } from './species';
import type { Habit, RecordAction } from './types';

export interface LeafTarget { date?: string; anchor: Element }
interface Props {
  habit: Habit;
  target?: LeafTarget;
  open: (next?: LeafTarget) => void;
  record: (day: string, action: RecordAction) => void;
}

const button = 'inline-flex min-h-10 items-center justify-center gap-1 rounded-xl px-2 hover:bg-[var(--bg-inset)]';
const format = (day: string) => new Date(day).toLocaleDateString('es', {
  day: 'numeric', month: 'short', year: 'numeric',
});

export function LeafRegister(props: Props) {
  const { habit, open, target } = props;
  const { matureDates } = growthFor(habit);
  const { current, archived } = partitionLeavesByGeneration(habit);
  const currentRev = [...current].reverse();
  const archivedRev = [...archived].reverse();

  const renderLeafRow = ({ date, type }: { date: string; type: 'full' | 'minimal' }) => (
    <button key={date} onClick={e => open({ date, anchor: e.currentTarget })}
      className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-[var(--bg-inset)]">
      <span className="shrink-0 text-[var(--ink)]">{format(date)}</span>
      <span className="grow truncate">{habit.leafNotes?.[date]}</span>
      <span className="shrink-0">{matureDates.has(date) ? 'Mínima madura' : type === 'full' ? 'Completa' : 'Mínima'}</span>
    </button>
  );

  return (
    <div data-no-swipe="true" className="mt-3 text-xs text-[var(--ink-soft)]">
      <div className="relative">
        <button className={button + ' absolute top-0 right-0'} onClick={e => open({ anchor: e.currentTarget })}>
          <Plus size={14}/> Registrar otro día
        </button>
        <details className="group">
          <summary className={button + ' cursor-pointer list-none'}>
            <ChevronDown size={14} className="group-open:rotate-180"/> Hojas registradas
          </summary>
          <div className="max-h-72 overflow-y-auto">
            {archivedRev.length > 0 && (
              <p className="px-2 pt-2 pb-1 text-[11px] font-medium text-[var(--ink-faint)]">
                Árbol actual, {currentRev.length} {currentRev.length === 1 ? 'hoja' : 'hojas'}
              </p>
            )}
            {currentRev.map(renderLeafRow)}
            {!currentRev.length && !archivedRev.length && <p className="py-3">Aún no hay hojas.</p>}
            {!currentRev.length && archivedRev.length > 0 && (
              <p className="px-2 py-2 text-[var(--ink-faint)]">Este brote aún no tiene hojas.</p>
            )}
            {archivedRev.map(({ generation, index, leaves: genLeaves }) => (
              <details key={generation.id} className="mt-1 border-t border-[var(--line)] pt-1">
                <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-xl px-2 hover:bg-[var(--bg-inset)]">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ background: leafTone(generation.fullLeafHue) }}
                    aria-hidden="true"
                  />
                  <span className="font-medium text-[var(--ink)]">
                    {generationOrderLabel(index + 1)}, {species[generation.species].name}
                  </span>
                  <span className="ml-auto shrink-0 tabular-nums">
                    {generation.leafCount} {generation.leafCount === 1 ? 'hoja' : 'hojas'}
                  </span>
                </summary>
                {generation.note && (
                  <p className="px-2 py-1 text-xs italic text-[var(--ink-soft)]">«{generation.note}»</p>
                )}
                {[...genLeaves].reverse().map(renderLeafRow)}
              </details>
            ))}
          </div>
        </details>
      </div>
      {target && <LeafEditPopover key={target.date ?? 'new'} {...props} target={target} />}
    </div>
  );
}

function LeafEditPopover({ habit, target, open, record }: Props & { target: LeafTarget }) {
  const { isDesktop } = useWorkspaceShell();
  const original = target.date;
  const today = civil();
  const yesterday = shift(today, -1);
  const [date, setDate] = useState(original ? civil(new Date(original)) : yesterday);
  const [leafType, setType] = useState(original ? leafFor(habit.log[original]) ?? 'full' : 'full');
  const [note, setNote] = useState(original ? habit.leafNotes?.[original] ?? '' : '');
  const [calendar, showCalendar] = useState(false);
  const [deleting, confirmDelete] = useState(false);
  const day = local(date).toDateString();
  const conflict = day !== original && !!leafFor(habit.log[day]);
  const close = () => open();
  const pick = (value: string) => {
    if (value <= today) setDate(value);
    showCalendar(false);
  };
  const tree = target.anchor.closest('svg');
  const left = tree && target.anchor.getBoundingClientRect().left < tree.getBoundingClientRect().left + tree.clientWidth / 2;
  const title = original ? 'Editar hoja' : 'Registrar otro día';
  const content = (
    <div data-no-swipe="true" className="space-y-3 text-sm text-[var(--ink)]">
      {isDesktop && <div className="flex items-center justify-between">
        <h3 className="font-semibold">{title}</h3>
        <button className={button} aria-label="Cerrar" onClick={close}><X size={16}/></button>
      </div>}
      {original && growthFor(habit).matureDates.has(original) &&
        <p className="text-xs text-[var(--ink-soft)]">Maduró tu hoja mínima del {format(original)}.</p>}
      <div className="flex flex-wrap items-center justify-between text-xs">
        <button className={button} onClick={() => showCalendar(!calendar)}>
          <CalendarDays size={15}/>{format(day)}
        </button>
        <button className={button} onClick={() => pick(today)}>Hoy</button>
        <button className={button} onClick={() => pick(yesterday)}>Ayer</button>
      </div>
      {calendar && <DateGrid value={date} max={today} pick={pick}/>}
      {conflict && <p role="alert" className="text-xs">Ese día ya tiene una hoja.</p>}
      <SegmentedSubTabs items={[{ id: 'full', label: 'Hoja completa' }, { id: 'minimal', label: 'Hoja mínima' }] as const}
        active={leafType} onChange={setType} layoutId="leaf-kind" ariaLabel="Tipo de hoja"/>
      <input aria-label="Nota breve" placeholder="Nota breve (opcional)" maxLength={240} value={note}
        onChange={e => setNote(e.target.value)} className="min-h-11 w-full rounded-xl bg-[var(--bg-inset)] px-3"/>
      {deleting && <p role="alert">¿Borrar esta hoja y su nota?</p>}
    </div>
  );
  const actions = (
    <div className="app-sheet-actions">
      {original && (
        <Button
          type="button"
          variant={deleting ? 'danger' : 'quiet'}
          className="app-sheet-actions-start"
          onClick={() => {
            if (!deleting) return confirmDelete(true);
            record(original, { editLeaf: null });
            close();
          }}
        >
          {deleting ? 'Sí, borrar' : 'Borrar hoja'}
        </Button>
      )}
      {deleting ? (
        <Button type="button" variant="quiet" onClick={() => confirmDelete(false)}>
          Cancelar
        </Button>
      ) : (
        <Button
          type="button"
          variant="primary"
          disabled={conflict || date > today}
          className="disabled:opacity-40"
          onClick={() => {
            if (original) record(original, { editLeaf: { date, leafType, note: note.trim() } });
            else record(day, { leaf: leafType, note: note.trim() });
            close();
          }}
        >
          Guardar
        </Button>
      )}
    </div>
  );
  if (!isDesktop) return <Sheet elevated open label={title} onClose={close} footer={actions}>{content}</Sheet>;
  return (
    <Popover.Root open onOpenChange={next => { if (!next) close(); }}>
      <Popover.Portal>
        <Popover.Positioner anchor={target.anchor} side={left ? 'left' : 'right'} sideOffset={10} className="z-[90]">
          <Popover.Popup aria-label={title} className="max-h-[calc(100dvh-2rem)] w-84 overflow-auto rounded-3xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
            {content}
            <div className="mt-3 border-t border-[var(--line)] pt-3">{actions}</div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
