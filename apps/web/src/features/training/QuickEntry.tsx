import { useContext, useState, type ReactNode } from 'react';
import type { CalisthenicsExercise, QuickSessionDraftItem } from '@laifos/core';
import { Leaf } from 'lucide-react';
import { TrainingTree } from '../habits/TrainingTree';
import { QuickLeafNote } from '../habits/QuickLeafNote';
import { dayKey } from '../habits/habits';
import { parseQuickText } from './quickSessionText';

export function QuickEntry({ busy, aiAction, text, setText, day, items, setItems, catalog, query, setQuery, children }: {
  busy: boolean;
  aiAction: ReactNode;
  text: string;
  setText: (value: string) => void;
  day: 'today' | 'yesterday';
  items: QuickSessionDraftItem[];
  setItems: (items: QuickSessionDraftItem[]) => void;
  catalog: CalisthenicsExercise[];
  query: string;
  setQuery: (value: string) => void;
  children: ReactNode;
}) {
  const tree = useContext(TrainingTree);
  const [writing, setWriting] = useState(true);
  const [unmatched, setUnmatched] = useState(false);
  const today = dayKey();
  const canNote = tree && day === 'today' && !items.length && !text && !query &&
    (!tree.habit.leafNotes?.[today] || tree.habit.pendingReviews?.[today]);

  return (
    <div className="space-y-2">
      {(items.length < 40 || !!text) && <>
        <div className="flex gap-1 rounded-2xl bg-[var(--bg-inset)] p-1">
          {['En mis palabras', 'Buscar ejercicio'].map((label, index) => (
            <button type="button" disabled={busy} key={label} aria-pressed={writing === (index === 0)}
              className="min-h-10 flex-1 rounded-xl text-sm text-[var(--ink-soft)] aria-pressed:bg-[var(--bg-elevated)] aria-pressed:font-medium aria-pressed:text-[var(--ink)]"
              onClick={() => setWriting(index === 0)}>{label}</button>
          ))}
        </div>
        {writing ? <>
          <textarea disabled={busy} aria-label="Qué hice" maxLength={1000} rows={2}
            className="block w-full resize-y rounded-xl bg-[var(--bg-inset)] p-3 text-base placeholder:text-[var(--ink-soft)]"
            placeholder="Hice 3x10 flexiones y 30 segundos de plancha"
            value={text} onChange={event => { setText(event.target.value); setUnmatched(false); }} />
          {unmatched && <p role="status" className="text-sm text-[var(--ink-soft)]">
            Falta esta parte. Prueba «10 flexiones» o busca el ejercicio.
          </p>}
          {text.trim() && (aiAction || <p className="text-xs text-[var(--ink-soft)]">Sin IA. Puedes activarla en Ajustes.</p>)}
          {text.trim() && !busy && <button type="button"
            className="min-h-11 w-full rounded-xl bg-[var(--bg-inset)] font-medium text-[var(--accent)]"
            onClick={() => {
              const result = parseQuickText(text, catalog, items);
              setItems(result.items);
              setText(result.pending);
              setUnmatched(Boolean(result.pending));
              if (!result.pending) setQuery('');
            }}>{aiAction ? 'Añadir sin IA' : 'Añadir a la sesión'}</button>}
        </> : items.length < 40 && children}
      </>}
      {!writing && text.trim() && <button type="button" className="text-sm underline" onClick={() => setWriting(true)}>
        Revisar texto pendiente
      </button>}
      {items.length >= 40 && <p role="status">Sesión llena. Quita un ejercicio para añadir otro.</p>}
      {tree && <p className="flex items-center gap-1.5 text-xs text-[var(--ink-soft)]">
        <Leaf size={14} /> Árbol vinculado: {tree.habit.label}
      </p>}
      {canNote && <details>
        <summary className="cursor-pointer py-2 text-sm text-[var(--ink-soft)]">Solo dejar una nota en el árbol</summary>
        <QuickLeafNote habit={tree.habit} record={tree.record} />
      </details>}
    </div>
  );
}
