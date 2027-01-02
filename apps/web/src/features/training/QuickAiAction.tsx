import { useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import type { CalisthenicsExercise, QuickSessionDraftItem } from '@laifos/core';
import type { TrainingAiContext } from './types';
import { interpretTraining, quickPrompt, type QuickAiTurn } from './quickSessionAi';

type Result = Extract<Awaited<ReturnType<typeof interpretTraining>>, { items: QuickSessionDraftItem[] }>;

export function QuickAiAction({ ai, text, items, catalog, apply, busy, setBusy, onParseLocal }: {
  ai: TrainingAiContext;
  text: string;
  items: QuickSessionDraftItem[];
  catalog: CalisthenicsExercise[];
  apply: (result: Result, save: boolean) => void;
  busy: boolean;
  setBusy: (value: boolean) => void;
  onParseLocal?: () => void;
}) {
  const [thread, setThread] = useState<QuickAiTurn[]>([]);
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const [review, setReview] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const replyRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setThread([]);
    setQuestion('');
    setReply('');
    setError('');
    return () => controller.current?.abort();
  }, [text]);

  useEffect(() => {
    if (question) replyRef.current?.focus();
  }, [question]);

  const clearFollowUp = () => {
    setThread([]);
    setQuestion('');
    setReply('');
    setError('');
  };

  async function submit(message: string, priorHistory: readonly QuickAiTurn[]) {
    const clean = message.trim();
    if (busy || !clean) return;
    const ctrl = new AbortController();
    controller.current = ctrl;
    setBusy(true);
    setError('');
    try {
      const result = await interpretTraining(clean, ai, ctrl.signal, catalog, items, priorHistory);
      if (ctrl.signal.aborted) return;
      if (!result.items) {
        setThread([...priorHistory, { role: 'user', content: clean }, { role: 'assistant', content: result.question }]);
        setQuestion(result.question);
        setReply('');
        setError('');
      } else {
        clearFollowUp();
        apply(result, !review);
      }
    } catch {
      if (!ctrl.signal.aborted) setError('No pude entender la sesión. Reintenta o usa Buscar ejercicio.');
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
    }
  }

  const models = (ai.modelSummary || '')
    .split(/\s*→\s*|,\s*/)
    .map((m) => m.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2.5 text-sm">
      {question ? (
        <div className="space-y-2.5 border-l-2 border-[var(--accent)] pl-3">
          <p role="status" className="text-sm font-medium text-[var(--ink)]">{question}</p>
          <input
            ref={replyRef}
            type="text"
            disabled={busy}
            aria-label="Responder a la IA"
            placeholder="Responde aquí…"
            maxLength={500}
            value={reply}
            onChange={(e) => {
              setReply(e.target.value);
              setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !busy && reply.trim()) {
                e.preventDefault();
                void submit(reply, thread);
              }
            }}
            className="min-h-11 w-full rounded-xl bg-[var(--bg-inset)] px-3 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:text-sm"
          />
          <button
            type="button"
            disabled={!busy && !reply.trim()}
            className="min-h-12 w-full cursor-pointer rounded-full bg-[var(--accent)] font-medium text-[var(--accent-ink)] disabled:opacity-45"
            onClick={() => {
              if (!busy) void submit(reply, thread);
              else {
                controller.current?.abort();
                setBusy(false);
              }
            }}
          >
            {busy ? 'Cancelar' : 'Responder'}
          </button>
          <div className="flex items-center justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={clearFollowUp}
              className="min-h-8 cursor-pointer px-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
            >
              Descartar
            </button>
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            className="min-h-12 w-full cursor-pointer rounded-full bg-[var(--accent)] font-medium text-[var(--accent-ink)]"
            onClick={() => {
              if (!busy) void submit(text, []);
              else {
                controller.current?.abort();
                setBusy(false);
              }
            }}
          >
            {busy ? 'Cancelar' : review ? 'Revisar con IA' : 'Guardar con IA'}
          </button>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[var(--ink-soft)]">
            <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                disabled={busy}
                checked={review}
                onChange={(e) => setReview(e.target.checked)}
              />
              Revisar antes
            </label>
            {onParseLocal && !busy && (
              <button
                type="button"
                onClick={onParseLocal}
                className="min-h-9 cursor-pointer px-1 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                Sin IA
              </button>
            )}
          </div>
        </>
      )}

      <details className="text-xs text-[var(--ink-soft)]">
        <summary
          aria-label="Qué se envía a la IA"
          className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-[var(--ink-faint)] hover:text-[var(--ink-soft)]"
        >
          <Info size={13} aria-hidden="true" />
          <span>Qué se envía</span>
        </summary>
        <div className="mt-1.5 space-y-2 border-t border-[var(--line)] pt-2 text-[11px] leading-relaxed">
          <p className="break-words">
            <span className="font-medium text-[var(--ink-soft)]">Modelos: </span>
            {models.length ? models.join(', ') : 'la IA configurada'}
          </p>
          <div className="space-y-1">
            {thread.map((turn, i) => (
              <p key={i} className="whitespace-pre-wrap break-words">
                <span className="font-medium">{turn.role === 'user' ? 'Tú: ' : 'IA: '}</span>
                {turn.content}
              </p>
            ))}
            <p className="whitespace-pre-wrap break-words">
              <span className="font-medium">Tú: </span>
              {question ? reply : text}
            </p>
          </div>
          <p className="whitespace-pre-wrap break-words opacity-80">{quickPrompt}</p>
        </div>
      </details>

      {error && <p role="alert" className="text-xs text-[var(--tr-muscle-pain)]">{error}</p>}
    </div>
  );
}
