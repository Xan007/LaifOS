import { useContext, useState, type ReactNode } from 'react';
import type { CalisthenicsExercise, QuickSessionDraftItem } from '@laifos/core';
import { TrainingTree } from '../habits/TrainingTree';
import { QuickLeafNote } from '../habits/QuickLeafNote';
import { dayKey } from '../habits/habits';
import { parseQuickText } from './quickSessionText';

export function QuickEntry({
  busy,
  aiAction,
  text,
  setText,
  day,
  items,
  setItems,
  catalog,
  query,
  setQuery,
  unmatched = false,
  onClearUnmatched,
  onParseLocal,
  children,
}: {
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
  unmatched?: boolean;
  onClearUnmatched?: () => void;
  onParseLocal?: () => void;
  children: ReactNode;
}) {
  const tree = useContext(TrainingTree);
  const [writing, setWriting] = useState(true);
  const [localUnmatched, setLocalUnmatched] = useState(false);
  const showUnmatched = unmatched || localUnmatched;
  const today = dayKey();
  const canNote = tree && day === 'today' && !items.length && !text && !query &&
    (!tree.habit.leafNotes?.[today] || tree.habit.pendingReviews?.[today]);

  const handleLocalParse = () => {
    if (onParseLocal) {
      onParseLocal();
      return;
    }
    const result = parseQuickText(text, catalog, items);
    setItems(result.items);
    setText(result.pending);
    setLocalUnmatched(Boolean(result.pending));
    if (!result.pending) setQuery('');
  };

  return (
    <div className="space-y-2.5">
      {(items.length < 40 || !!text) && <>
        <div className="flex gap-1 rounded-2xl bg-[var(--bg-inset)] p-1">
          {['En mis palabras', 'Buscar ejercicio'].map((label, index) => (
            <button type="button" disabled={busy} key={label} aria-pressed={writing === (index === 0)}
              className="min-h-10 flex-1 cursor-pointer rounded-xl text-sm text-[var(--ink-soft)] aria-pressed:bg-[var(--bg-elevated)] aria-pressed:font-medium aria-pressed:text-[var(--ink)]"
              onClick={() => setWriting(index === 0)}>{label}</button>
          ))}
        </div>
        {writing ? <>
          <textarea disabled={busy} aria-label="Qué hice" maxLength={1000} rows={2}
            className="block w-full resize-y rounded-xl bg-[var(--bg-inset)] p-3 text-base placeholder:text-[var(--ink-faint)] sm:text-sm"
            placeholder="Ej: 3x10 flexiones y 30 s de plancha"
            value={text} onChange={event => { setText(event.target.value); setLocalUnmatched(false); onClearUnmatched?.(); }} />
          {showUnmatched && <p role="status" className="text-xs text-[var(--ink-soft)]">
            Falta esta parte. Prueba «10 flexiones» o busca el ejercicio.
          </p>}
          {text.trim() && (aiAction || <p className="text-xs text-[var(--ink-soft)]">Sin IA. Puedes activarla en Ajustes.</p>)}
          {text.trim() && !busy && !aiAction && <button type="button"
            className="min-h-11 w-full cursor-pointer rounded-full bg-[var(--bg-inset)] font-medium text-[var(--accent)]"
            onClick={handleLocalParse}>Añadir a la sesión</button>}
        </> : items.length < 40 && children}
      </>}
      {!writing && text.trim() && <button type="button" className="cursor-pointer text-sm underline" onClick={() => setWriting(true)}>
        Revisar texto pendiente
      </button>}
      {items.length >= 40 && <p role="status">Sesión llena. Quita un ejercicio para añadir otro.</p>}
      {canNote && <details>
        <summary
          aria-label="Solo dejar una nota en el árbol"
          className="inline-flex min-h-9 cursor-pointer list-none items-center text-xs text-[var(--ink-faint)] hover:text-[var(--ink-soft)]"
        >
          Solo dejar una nota en el árbol
        </summary>
        <QuickLeafNote habit={tree.habit} record={tree.record} />
      </details>}
    </div>
  );
}
