import { useState } from 'react';
import { ArrowUp, Check } from 'lucide-react';
import { IconButton } from '../../components/ui/Controls';
import { civil } from '../schedule/calendar';
import { dayKey, type Habit, type RecordAction } from './habits';
import { leafFor } from './leaves';

export function QuickLeafNote({ habit, record, kind, done }: {
  habit: Habit;
  record: (action: RecordAction) => void;
  kind?: 'full' | 'minimal';
  done?: () => void;
}) {
  const today = dayKey();
  const leaf = leafFor(habit.log[today]);
  const pending = habit.pendingReviews?.[today];
  const [text, setText] = useState(habit.leafNotes?.[today] ?? '');
  const note = text.trim();
  if (leaf && !pending && habit.leafNotes?.[today]) return null;
  return (
    <form className="mx-auto my-2 max-w-md" onSubmit={event => {
      event.preventDefault();
      if (!note) return;
      if (leaf && pending) record({ editLeaf: { date: civil(), leafType: leaf, note } });
      else record({ leaf: leaf ?? kind ?? 'full', note, pendingReview: true });
      done?.();
    }}>
      <div className="flex items-center gap-1 rounded-2xl bg-[var(--bg-inset)] pl-3">
        <input className="min-h-11 min-w-0 flex-1 bg-transparent text-base md:text-sm"
          aria-label="Qué hice hoy" placeholder="Escribe lo que hiciste hoy…" maxLength={240}
          value={text} onChange={event => setText(event.target.value)} />
        <IconButton type="submit" disabled={!note} className="grid size-11 shrink-0 place-items-center rounded-2xl text-[var(--accent)] disabled:opacity-50"
          aria-label={pending ? 'Verificar y guardar' : 'Guardar para verificar'}>
          {pending ? <Check size={18} /> : <ArrowUp size={18} />}
        </IconButton>
      </div>
      <p className="mt-1 px-2 text-xs text-[var(--ink-soft)]" role="status">
        {pending ? 'Por verificar. Revisa la nota y confirma con el botón.' :
          leaf ? 'La nota queda por verificar.' :
          `Guarda una hoja ${kind === 'minimal' ? 'mínima' : 'completa'} para verificar después.`}
      </p>
    </form>
  );
}
