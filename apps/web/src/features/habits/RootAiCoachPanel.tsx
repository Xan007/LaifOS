import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronRight, CornerDownRight, RefreshCw, X } from 'lucide-react';
import {
  askHabitFrictionQuestion,
  buildHabitRootContextPayload,
  proposeHabitRootIdeas,
  type HabitFrictionQuestion,
  type HabitRoot,
  type HabitRootIdeasResponse,
} from '@laifos/core';
import { Button, IconButton, Input } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';
import { formatAiError } from '../vault/useVaultAi';
import type { Habit } from './types';
import type { HabitRootAiContext } from './rootIdeas';

interface Props {
  habit: Pick<Habit, 'label' | 'successDefinition' | 'minimalDefinition' | 'contextNote' | 'positiveLabel'>;
  parent: HabitRoot;
  roots: readonly HabitRoot[];
  ai: HabitRootAiContext;
  onPick: (idea: string) => void;
  onSaveContextNote?: (note: string) => void;
  onWriteOwn?: () => void;
  onClose: () => void;
}

type Phase = 'confirm' | 'asking' | 'question' | 'proposing' | 'ideas';

const pill = 'inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors';

export function RootAiCoachPanel({
  habit,
  parent,
  roots,
  ai,
  onPick,
  onSaveContextNote,
  onWriteOwn,
  onClose,
}: Props) {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<Phase>(ai.fullAuto ? 'asking' : 'confirm');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [question, setQuestion] = useState<HabitFrictionQuestion | null>(null);
  const [askedQuestions, setAskedQuestions] = useState<string[]>([]);
  const [answer, setAnswer] = useState('');
  const [ideasResult, setIdeasResult] = useState<HabitRootIdeasResponse | null>(null);
  const [shownIdeas, setShownIdeas] = useState<string[]>([]);
  const [noteSaved, setNoteSaved] = useState(false);
  const [error, setError] = useState('');
  const controllerRef = useRef<AbortController | null>(null);
  const startedForRef = useRef<string | undefined>(undefined);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const { payload, previewText } = useMemo(
    () =>
      buildHabitRootContextPayload({
        habitName: habit.label,
        fullLeafLabel: habit.successDefinition || habit.positiveLabel,
        minimalLeafLabel: habit.minimalDefinition,
        contextNote: habit.contextNote,
        currentFriction: parent.text,
        previousRoots: roots,
        currentRootId: parent.id,
      }),
    [habit.label, habit.successDefinition, habit.positiveLabel, habit.minimalDefinition, habit.contextNote, parent.id, parent.text, roots],
  );

  async function requestQuestion(avoid: string[]) {
    if (!ai.hasConfiguredModel) return;
    controllerRef.current?.abort();
    const abort = new AbortController();
    controllerRef.current = abort;
    setPhase('asking');
    setError('');
    try {
      const next = await askHabitFrictionQuestion({
        payload,
        runChat: ai.runChat,
        avoidQuestions: avoid,
        abortSignal: abort.signal,
      });
      if (abort.signal.aborted) return;
      setQuestion(next);
      setAskedQuestions((prev) => [...prev, next.question]);
      setAnswer('');
      setPhase('question');
    } catch (err) {
      if (abort.signal.aborted) return;
      setError(formatAiError(err));
      setPhase(question ? 'question' : 'confirm');
    }
  }

  async function requestIdeas(event?: React.FormEvent, avoid: readonly string[] = []) {
    event?.preventDefault();
    const clean = answer.trim();
    if (!clean || !question || !ai.hasConfiguredModel) return;
    controllerRef.current?.abort();
    const abort = new AbortController();
    controllerRef.current = abort;
    setPhase('proposing');
    setError('');
    setNoteSaved(false);
    try {
      const result = await proposeHabitRootIdeas({
        payload,
        questionAsked: question.question,
        userAnswer: clean,
        runChat: ai.runChat,
        avoidIdeas: avoid.length > 0 ? avoid : undefined,
        abortSignal: abort.signal,
      });
      if (abort.signal.aborted) return;
      setIdeasResult(result);
      setShownIdeas((prev) =>
        Array.from(new Set([...prev, ...result.ideas.map((idea) => idea.experimentText)])).slice(-10),
      );
      setPhase('ideas');
    } catch (err) {
      if (abort.signal.aborted) return;
      setError(formatAiError(err));
      setPhase(ideasResult && avoid.length > 0 ? 'ideas' : 'question');
    }
  }

  useEffect(() => {
    if (startedForRef.current === parent.id) return;
    startedForRef.current = parent.id;
    setQuestion(null);
    setAskedQuestions([]);
    setAnswer('');
    setIdeasResult(null);
    setShownIdeas([]);
    setNoteSaved(false);
    setError('');
    if (!ai.hasConfiguredModel) return;
    if (ai.fullAuto) void requestQuestion([]);
    else setPhase('confirm');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parent.id]);

  if (!ai.hasConfiguredModel) {
    return (
      <div className="space-y-2 py-1 text-xs text-[var(--ink-soft)]">
        <div className="flex items-center justify-between gap-2">
          <p>Para pensar ideas con IA, configura tu asistente en Ajustes.</p>
          <IconButton aria-label="Cerrar asistente" onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-full text-[var(--ink-soft)] hover:text-[var(--ink)]">
            <X size={14} aria-hidden="true" />
          </IconButton>
        </div>
        {onWriteOwn && (
          <button
            type="button"
            onClick={onWriteOwn}
            className="inline-flex cursor-pointer items-center text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
          >
            Escribir la mía
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="py-1" aria-live="polite">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--ink-soft)]">
          {phase === 'asking'
            ? 'Pensando una pregunta…'
            : phase === 'proposing'
              ? 'Buscando 2 ideas para tu caso…'
              : phase === 'ideas'
                ? 'Dos ideas para probar'
                : 'Pensar idea con IA'}
        </span>
        <div className="flex items-center gap-1">
          {phase === 'ideas' && (
            <Button
              type="button"
              onClick={() => void requestIdeas(undefined, shownIdeas)}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
            >
              <RefreshCw size={13} className="shrink-0" aria-hidden="true" />
              <span>Otras ideas</span>
            </Button>
          )}
          <IconButton
            aria-label="Cerrar asistente"
            onClick={() => {
              controllerRef.current?.abort();
              onClose();
            }}
            className="grid size-8 shrink-0 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            <X size={14} aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {phase === 'confirm' && (
          <motion.div
            key="coach-confirm"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={timing.quick}
            className="space-y-3"
          >
            <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
              Antes de proponer ideas, la IA te hará 1 pregunta breve para entender tu contexto real.
            </p>
            <div>
              <button
                type="button"
                aria-expanded={previewOpen}
                onClick={() => setPreviewOpen((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--ink-faint)] hover:text-[var(--ink-soft)]"
              >
                <ChevronRight
                  size={13}
                  className={`shrink-0 transition-transform duration-150 ${previewOpen ? 'rotate-90' : ''}`}
                  aria-hidden="true"
                />
                <span>Ver qué se enviará</span>
              </button>
              {previewOpen && (
                <pre className="mt-2 whitespace-pre-wrap break-words border-l border-[var(--line)] pl-3 font-sans text-xs leading-relaxed text-[var(--ink-soft)]">
                  {previewText}
                </pre>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {onWriteOwn ? (
                <button
                  type="button"
                  onClick={() => {
                    controllerRef.current?.abort();
                    onWriteOwn();
                  }}
                  className="cursor-pointer text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
                >
                  Escribir la mía
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <Button type="button" onClick={onClose} className={`${pill} text-[var(--ink-soft)] hover:text-[var(--ink)]`}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={() => void requestQuestion([])}
                  className={`${pill} bg-[var(--accent)] text-[var(--accent-ink)]`}
                >
                  Hacerme una pregunta
                </Button>
              </div>
            </div>
          </motion.div>
        )}

        {(phase === 'asking' || phase === 'proposing') && (
          <motion.p
            key={`coach-loading-${phase}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0.45, 1, 0.45] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
            className="py-2 text-xs text-[var(--ink-soft)]"
          >
            {phase === 'asking' ? 'Leyendo este bloqueo…' : 'Ajustando ideas a tu respuesta…'}
          </motion.p>
        )}

        {phase === 'question' && question && (
          <motion.form
            key="coach-question"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={timing.quick}
            onSubmit={(e) => void requestIdeas(e)}
            className="space-y-3"
          >
            <p className="text-sm font-medium leading-relaxed text-[var(--ink)]">{question.question}</p>

            {question.quickHints && question.quickHints.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {question.quickHints.map((hint) => (
                  <button
                    key={hint}
                    type="button"
                    onClick={() => setAnswer(hint)}
                    className="cursor-pointer rounded-full bg-[var(--bg-inset)] px-3 py-1 text-xs text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
                  >
                    {hint}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <Input
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Tu respuesta en 1 frase..."
                autoFocus
                className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3.5 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />
              <Button
                type="submit"
                disabled={!answer.trim()}
                className={`${pill} shrink-0 bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-45`}
              >
                Ver ideas
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {askedQuestions.length < 2 && (
                <button
                  type="button"
                  onClick={() => void requestQuestion(askedQuestions)}
                  className="cursor-pointer text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
                >
                  Otra pregunta
                </button>
              )}
              {onWriteOwn && (
                <button
                  type="button"
                  onClick={() => {
                    controllerRef.current?.abort();
                    onWriteOwn();
                  }}
                  className="cursor-pointer text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
                >
                  Escribir la mía
                </button>
              )}
            </div>
          </motion.form>
        )}

        {phase === 'ideas' && ideasResult && (
          <motion.div
            key="coach-ideas"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={timing.quick}
            className="space-y-3"
          >
            <div className="divide-y divide-[var(--line)]">
              {ideasResult.ideas.map((idea) => (
                <div key={idea.experimentText} className="space-y-1.5 py-3 first:pt-0">
                  <p className="text-sm font-medium text-[var(--ink)]">{idea.experimentText}</p>
                  <p className="text-xs leading-relaxed text-[var(--ink-faint)]">{idea.whyFitsContext}</p>
                  <div className="pt-1">
                    <Button
                      type="button"
                      onClick={() => onPick(idea.experimentText)}
                      className={`${pill} bg-[var(--bg-inset)] text-[var(--ink)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)]`}
                    >
                      <CornerDownRight size={13} aria-hidden="true" />
                      <span>Probar esta idea</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {ideasResult.suggestedContextNote && onSaveContextNote && (
              <div className="border-t border-[var(--line)] pt-2.5">
                {noteSaved ? (
                  <p className="text-xs text-[var(--accent)]">Guardado en el contexto de este árbol.</p>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onSaveContextNote(ideasResult.suggestedContextNote!);
                      setNoteSaved(true);
                    }}
                    className="cursor-pointer text-left text-xs text-[var(--ink-soft)] transition-colors hover:text-[var(--accent)]"
                  >
                    Recordar para este árbol: «{ideasResult.suggestedContextNote}»
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <button
                type="button"
                onClick={() => setPhase('question')}
                className="cursor-pointer text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
              >
                Ajustar con otra respuesta
              </button>
              {onWriteOwn && (
                <button
                  type="button"
                  onClick={() => {
                    controllerRef.current?.abort();
                    onWriteOwn();
                  }}
                  className="cursor-pointer text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
                >
                  Escribir la mía
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <p role="alert" className="mt-2 text-xs text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
