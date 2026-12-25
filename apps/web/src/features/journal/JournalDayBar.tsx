import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { Button, Chip, IconButton } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';
import type { JournalEntry } from './types';
import { EntryDateEditor } from './EntryDateModal';
import { formatEntryDateLong, formatEntryDateShort } from './format';
import { journalDays } from './journalOrder';

type Props = {
  entries: JournalEntry[];
  current: JournalEntry;
  select: (id: string) => void;
  onSaveDate: (date: string, createdAt: string) => void;
  sidebar: boolean;
  toggleSidebar: () => void;
  back: () => void;
  notice: string | null;
};

const arrow = 'grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-[var(--ink)] hover:bg-[var(--bg-inset)] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent';

export function JournalDayBar({ entries, current, select, onSaveDate, sidebar, toggleSidebar, back, notice }: Props) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'jump' | 'edit'>('jump');
  const { days, sameDay, position, previous, next } = journalDays(entries, current);
  const openModal = () => {
    setMode('jump');
    setOpen(true);
  };
  const go = (entry: JournalEntry) => {
    setOpen(false);
    if (entry.id !== current.id) select(entry.id);
  };
  const saveDate = (date: string, createdAt: string) => {
    onSaveDate(date, createdAt);
    setOpen(false);
  };
  return (
    <div className="relative mx-auto mb-3 flex min-h-11 w-full max-w-2xl items-center justify-between gap-1">
      <IconButton aria-label="Abrir historial" onClick={back}
        className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-full px-2 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] md:hidden">
        <PanelLeftOpen size={16} /><span className="hidden min-[370px]:inline">Historial</span>
      </IconButton>
      <IconButton onClick={toggleSidebar} aria-label={sidebar ? 'Ocultar historial' : 'Mostrar historial'}
        className="hidden min-h-11 cursor-pointer items-center gap-2 rounded-full px-2.5 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] md:inline-flex">
        {sidebar ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
        {sidebar ? 'Enfoque' : 'Historial'}
      </IconButton>
      <nav aria-label="Días del diario" className="flex min-w-0 items-center gap-1">
        <IconButton className={arrow} disabled={!previous} aria-label="Día anterior con entradas"
          title={previous ? formatEntryDateLong(previous.date) : 'Primer día registrado'}
          onClick={() => previous && go(previous)}><ChevronLeft size={18} /></IconButton>
        <Button aria-haspopup="dialog" aria-expanded={open} aria-label="Ir a otra entrada o cambiar fecha" onClick={openModal}
          className="flex min-h-11 cursor-pointer items-center gap-1 rounded-xl px-1 text-sm font-medium hover:bg-[var(--bg-inset)]">
          <span aria-live="polite">
            <time dateTime={current.date}>
              <span className="sm:hidden">{formatEntryDateShort(current.date)} {current.date.slice(0, 4)}</span>
              <span className="hidden sm:inline">{formatEntryDateLong(current.date)}</span>
            </time>
            {sameDay.length > 1 && <span className="block text-xs text-[var(--ink-soft)]">{position} de {sameDay.length}</span>}
          </span>
          <ChevronDown size={14} className="shrink-0 text-[var(--ink-soft)]" />
        </Button>
        <IconButton className={arrow} disabled={!next} aria-label="Día siguiente con entradas"
          title={next ? formatEntryDateLong(next.date) : 'Último día registrado'}
          onClick={() => next && go(next)}><ChevronRight size={18} /></IconButton>
      </nav>
      <span role="status" className="hidden w-24 text-right text-xs text-[var(--ink-soft)] sm:block">{notice}</span>
      {notice && <span role="status" className="pointer-events-none absolute right-0 top-full z-10 rounded-full bg-[var(--bg-canvas)] px-2 py-1 text-xs text-[var(--ink-soft)] sm:hidden">{notice}</span>}
      <Modal label={mode === 'edit' ? 'Cambiar fecha de la entrada' : 'Elegir fecha o entrada'} open={open} onClose={() => setOpen(false)} size="sm">
        <div data-sheet-grip className="workspace-header">
          <h2 className="workspace-title">{mode === 'edit' ? 'Cambiar fecha' : 'Fecha y entradas'}</h2>
          <IconButton aria-label="Cerrar" variant="close" onClick={() => setOpen(false)}><X size={16} /></IconButton>
        </div>
        <div className="mb-4 flex gap-1.5" role="tablist" aria-label="Modo de fecha">
          <Chip
            type="button"
            role="tab"
            aria-selected={mode === 'jump'}
            aria-pressed={mode === 'jump'}
            onClick={() => setMode('jump')}
            className="h-9 flex-1 cursor-pointer rounded-xl text-xs font-medium transition-colors hover:bg-[var(--bg-inset)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--accent)]"
          >
            Ir a entrada
          </Chip>
          <Chip
            type="button"
            role="tab"
            aria-selected={mode === 'edit'}
            aria-pressed={mode === 'edit'}
            onClick={() => setMode('edit')}
            className="h-9 flex-1 cursor-pointer rounded-xl text-xs font-medium transition-colors hover:bg-[var(--bg-inset)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--accent)]"
          >
            Cambiar fecha
          </Chip>
        </div>
        {mode === 'edit' ? (
          <EntryDateEditor
            key={`${current.id}-${current.date}-${current.createdAt ?? ''}`}
            date={current.date}
            createdAt={current.createdAt}
            onSave={saveDate}
            onCancel={() => setOpen(false)}
          />
        ) : (
          <div className="max-h-[54svh] space-y-4 overflow-y-auto">
            {days.map((items) => (
              <section key={items[0].date}>
                <h3 className="mb-1 text-xs font-medium text-[var(--ink-soft)]">{formatEntryDateLong(items[0].date)}</h3>
                {items.map((entry) => (
                  <Button key={entry.id} onClick={() => go(entry)} aria-current={entry.id === current.id ? 'true' : undefined}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 text-left text-sm hover:bg-[var(--bg-inset)] aria-current:bg-[var(--bg-inset)] aria-current:text-[var(--accent)]">
                    <span className="truncate">{entry.title.trim() || 'Sin título'}</span>
                    {entry.createdAt && <span className="text-xs tabular-nums">{new Date(entry.createdAt).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</span>}
                  </Button>
                ))}
              </section>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
