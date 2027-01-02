import { useEffect, useRef, useState } from 'react';
import type { CalisthenicsExercise, QuickSessionDraftItem } from '@laifos/core';
import type { TrainingAiContext } from './types';
import { interpretTraining, quickPrompt } from './quickSessionAi';

type Result = Extract<Awaited<ReturnType<typeof interpretTraining>>, { items: QuickSessionDraftItem[] }>;

export function QuickAiAction({ ai, text, items, catalog, apply, busy, setBusy }: {
  ai: TrainingAiContext;
  text: string;
  items: QuickSessionDraftItem[];
  catalog: CalisthenicsExercise[];
  apply: (result: Result, save: boolean) => void;
  busy: boolean;
  setBusy: (value: boolean) => void;
}) {
  const [error, setError] = useState('');
  const [review, setReview] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    setError('');
    return () => controller.current?.abort();
  }, [text]);

  async function submit() {
    if (busy || !text.trim()) return;
    const ctrl = new AbortController();
    controller.current = ctrl;
    setBusy(true);
    setError('');
    try {
      const result = await interpretTraining(text, ai, ctrl.signal, catalog, items);
      if (ctrl.signal.aborted) return;
      if (!result.items) setError(result.question);
      else apply(result, !review);
    } catch {
      if (!ctrl.signal.aborted) setError('No pude completar la sesión. Reintenta o usa la búsqueda.');
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="space-y-2 text-sm">
      <details className="text-xs text-[var(--ink-soft)]">
        <summary className="cursor-pointer py-1">Solo se envía tu texto a {ai.modelSummary || 'la IA'}</summary>
        <p className="my-2 whitespace-pre-wrap break-words">{text}</p>
        <p className="whitespace-pre-wrap break-words">{quickPrompt}</p>
      </details>
      <label className="flex min-h-9 items-center gap-2">
        <input type="checkbox" disabled={busy} checked={review} onChange={e => setReview(e.target.checked)} />
        Revisar antes de guardar
      </label>
      <button type="button" className="min-h-12 w-full rounded-full bg-[var(--accent)] font-medium text-[var(--accent-ink)]"
        onClick={() => {
          if (!busy) void submit();
          else { controller.current?.abort(); setBusy(false); }
        }}>
        {busy ? 'Cancelar análisis' : review ? 'Enviar a IA y revisar' : 'Enviar a IA y guardar'}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
