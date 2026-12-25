import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { RefreshCw, X } from 'lucide-react';
import {
  askHabitFrictionQuestion,
  buildHabitRootContextPayload,
  proposeHabitRootIdeas,
  type HabitFrictionQuestion,
  type HabitRoot,
  type HabitRootIdeasResponse,
} from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { Skeleton } from '../../components/ui/Skeleton';
import { formatAiError } from '../vault/useVaultAi';
import type { Habit } from './types';
import type { HabitRootAiContext } from './rootIdeas';
import { RootAiCoachConfirmStep } from './RootAiCoachConfirmStep';
import { RootAiCoachIdeasStep, RootAiCoachQuestionStep } from './RootAiCoachSteps';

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

      <AnimatePresence mode="popLayout" initial={false}>
        {phase === 'confirm' && (
          <RootAiCoachConfirmStep
            reduced={reduced}
            previewOpen={previewOpen}
            setPreviewOpen={setPreviewOpen}
            previewText={previewText}
            onWriteOwn={
              onWriteOwn
                ? () => {
                    controllerRef.current?.abort();
                    onWriteOwn();
                  }
                : undefined
            }
            onClose={onClose}
            onStart={() => void requestQuestion([])}
          />
        )}

        {(phase === 'asking' || phase === 'proposing') && (
          <motion.div
            key={`coach-loading-${phase}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Skeleton
              kind="ai-thinking"
              immediate
              label={phase === 'asking' ? 'Leyendo este bloqueo…' : 'Ajustando ideas a tu respuesta…'}
            />
          </motion.div>
        )}

        {phase === 'question' && question && (
          <RootAiCoachQuestionStep
            reduced={reduced}
            question={question}
            answer={answer}
            setAnswer={setAnswer}
            askedCount={askedQuestions.length}
            onSubmit={(e) => void requestIdeas(e)}
            onAnotherQuestion={() => void requestQuestion(askedQuestions)}
            onWriteOwn={
              onWriteOwn
                ? () => {
                    controllerRef.current?.abort();
                    onWriteOwn();
                  }
                : undefined
            }
          />
        )}

        {phase === 'ideas' && ideasResult && (
          <RootAiCoachIdeasStep
            reduced={reduced}
            ideasResult={ideasResult}
            noteSaved={noteSaved}
            onPick={onPick}
            onSaveContextNote={
              onSaveContextNote
                ? (note) => {
                    onSaveContextNote(note);
                    setNoteSaved(true);
                  }
                : undefined
            }
            onBackToQuestion={() => setPhase('question')}
            onWriteOwn={
              onWriteOwn
                ? () => {
                    controllerRef.current?.abort();
                    onWriteOwn();
                  }
                : undefined
            }
          />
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
