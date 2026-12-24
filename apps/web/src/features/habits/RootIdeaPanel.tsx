import { useEffect, useRef, useState } from 'react';
import type { HabitRoot } from '@laifos/core';
import { CornerDownRight, Loader2, RefreshCw, X } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { formatAiError } from '../vault/useVaultAi';
import type { Habit } from './types';
import {
  buildRootIdeaUserMessage,
  parseRootIdeas,
  ROOT_IDEAS_SYSTEM_PROMPT,
  type HabitRootAiContext,
} from './rootIdeas';

interface Props {
  habit: Pick<Habit, 'label' | 'successDefinition' | 'minimalDefinition' | 'positiveLabel'>;
  parent: HabitRoot;
  roots: readonly HabitRoot[];
  ai: HabitRootAiContext;
  onPick: (idea: string) => void;
  onClose: () => void;
}

const pill =
  'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors';

export function RootIdeaPanel({ habit, parent, roots, ai, onPick, onClose }: Props) {
  const [ideas, setIdeas] = useState<string[]>([]);
  const [avoid, setAvoid] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  const startedFor = useRef<string | undefined>(undefined);

  useEffect(() => () => controller.current?.abort(), []);

  async function requestIdeas(nextAvoid: string[]) {
    if (busy || !ai.hasConfiguredModel) return;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setConfirming(false);
    setBusy(true);
    setError('');

    const userMessage = buildRootIdeaUserMessage({
      habit,
      parent,
      existingRoots: roots,
      avoidIdeas: nextAvoid,
    });

    try {
      const response = await ai.runChat({
        systemPrompt: ROOT_IDEAS_SYSTEM_PROMPT,
        messages: [{ role: 'user', content: userMessage }],
        signal: abort.signal,
      });
      if (abort.signal.aborted) return;
      const parsed = parseRootIdeas(response.content, nextAvoid);
      if (parsed.length === 0) {
        setError('No salieron ideas nuevas. Prueba otra vez.');
        return;
      }
      setIdeas(parsed);
      setAvoid((prev) => [...new Set([...prev, ...parsed])]);
    } catch (err) {
      if (!abort.signal.aborted) setError(formatAiError(err));
    } finally {
      if (!abort.signal.aborted) setBusy(false);
    }
  }

  useEffect(() => {
    if (startedFor.current === parent.id) return;
    startedFor.current = parent.id;
    setIdeas([]);
    setAvoid([]);
    setError('');
    if (!ai.hasConfiguredModel) return;
    if (ai.fullAuto) void requestIdeas([]);
    else setConfirming(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parent.id]);

  function handleMore() {
    if (busy) return;
    if (ai.fullAuto) void requestIdeas(avoid);
    else setConfirming(true);
  }

  const previewContext = buildRootIdeaUserMessage({
    habit,
    parent,
    existingRoots: roots,
    avoidIdeas: avoid,
  });

  if (!ai.hasConfiguredModel) {
    return (
      <div className="mb-4 rounded-xl bg-[var(--bg-inset)] px-3.5 py-3 text-xs text-[var(--ink-soft)]">
        <div className="flex items-start justify-between gap-2">
          <p>Para pedir ideas con IA, activa un modelo con llave válida en Ajustes.</p>
          <IconButton
            aria-label="Cerrar ideas"
            onClick={onClose}
            className="grid size-8 shrink-0 place-items-center rounded-full text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            <X size={14} />
          </IconButton>
        </div>
      </div>
    );
  }

  return (
    <div
      className="mb-4 rounded-xl bg-[var(--bg-inset)] px-3.5 py-3"
      aria-live="polite"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--ink-soft)]">
          {busy
            ? 'Buscando 3 ideas…'
            : confirming
              ? 'Enviar esto a tu IA'
              : ideas.length > 0
                ? 'Elige una o pide otras'
                : 'Ideas para probar'}
        </span>
        <div className="flex items-center gap-1">
          {!confirming && ideas.length > 0 && (
            <Button
              disabled={busy}
              onClick={handleMore}
              className={`${pill} text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)] disabled:opacity-50`}
            >
              <RefreshCw size={13} className={busy ? 'animate-spin' : undefined} />
              Otras distintas
            </Button>
          )}
          <IconButton
            aria-label="Cerrar ideas"
            onClick={() => {
              controller.current?.abort();
              onClose();
            }}
            className="grid size-8 shrink-0 place-items-center rounded-full text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            <X size={14} />
          </IconButton>
        </div>
      </div>

      {confirming && (
        <div className="space-y-2.5">
          <pre className="whitespace-pre-wrap break-words rounded-lg border border-[var(--line)] bg-[var(--bg-canvas)]/40 px-3 py-2 font-sans text-xs leading-relaxed text-[var(--ink-soft)]">
            {previewContext}
          </pre>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="truncate text-[11px] text-[var(--ink-faint)]">
              {ai.modelSummary || 'Modelo activo en Ajustes'}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                onClick={onClose}
                className={`${pill} text-[var(--ink-soft)] hover:text-[var(--ink)]`}
              >
                Cancelar
              </Button>
              <Button
                disabled={busy}
                onClick={() => void requestIdeas(avoid)}
                className={`${pill} bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-50`}
              >
                {ideas.length > 0 ? 'Pedir otras 3' : 'Pedir 3 ideas'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {busy && ideas.length === 0 && (
        <div className="flex items-center gap-2 py-2 text-xs text-[var(--ink-soft)]">
          <Loader2 size={14} className="animate-spin" />
          <span>Pensando opciones cortas y reales…</span>
        </div>
      )}

      {ideas.length > 0 && !confirming && (
        <ul className={`divide-y divide-[var(--line)] ${busy ? 'opacity-60' : ''}`}>
          {ideas.map((idea) => (
            <li key={idea}>
              <Button
                disabled={busy}
                onClick={() => onPick(idea)}
                className="flex min-h-11 w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--bg-elevated)] disabled:cursor-default"
              >
                <CornerDownRight
                  size={15}
                  className="mt-0.5 shrink-0 text-[var(--accent)]"
                  aria-hidden
                />
                <span className="min-w-0 flex-1 wrap-anywhere">{idea}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <p role="alert" className="text-[var(--danger)]">
            {error}
          </p>
          <Button
            onClick={() => void requestIdeas(avoid)}
            className={`${pill} text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]`}
          >
            Reintentar
          </Button>
        </div>
      )}
    </div>
  );
}
