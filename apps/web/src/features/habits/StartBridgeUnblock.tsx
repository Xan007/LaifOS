import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronRight } from 'lucide-react';
import {
  buildHabitStartPayload,
  nudgeHabitStart,
  type HabitStartAction,
  type HabitStartClarify,
} from '@laifos/core';
import { Button, Chip, Input } from '../../components/ui/Controls';
import { Skeleton } from '../../components/ui/Skeleton';
import { timing } from '../../lib/motion';
import { formatAiError } from '../vault/useVaultAi';
import type { Habit } from './types';
import type { HabitRootAiContext } from './rootIdeas';
import { QUICK_BLOCKERS, buildLocalFallbackStart, type StartDuration } from './startBridge';

interface Props {
  habit: Habit;
  ai?: HabitRootAiContext;
  onStartStep: (step: string, duration: StartDuration) => void;
  onSaveAsRoot: (blockerText: string) => void;
  onBack: () => void;
}

export function StartBridgeUnblock({ habit, ai, onStartStep, onSaveAsRoot, onBack }: Props) {
  const reduced = useReducedMotion();
  const [blocker, setBlocker] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [clarify, setClarify] = useState<HabitStartClarify | null>(null);
  const [clarifyAnswer, setClarifyAnswer] = useState('');
  const [actionResult, setActionResult] = useState<HabitStartAction | null>(null);
  const [savedRoot, setSavedRoot] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const { payload, previewText } = useMemo(
    () =>
      buildHabitStartPayload({
        habitName: habit.label,
        fullLeafLabel: habit.successDefinition || habit.positiveLabel,
        minimalLeafLabel: habit.minimalDefinition,
        contextNote: habit.contextNote,
        whyWant: habit.whyWant,
        whyAvoid: habit.whyAvoid,
        roots: habit.roots,
        blockingRightNow: blocker.trim() || 'Me cuesta dar el primer paso ahora mismo',
      }),
    [habit, blocker],
  );

  async function requestNudge(nextBlocker: string, questionAsked?: string, answer?: string) {
    const cleanBlocker = nextBlocker.trim() || 'Me cuesta dar el primer paso ahora mismo';
    if (!ai?.hasConfiguredModel) {
      setActionResult(buildLocalFallbackStart(habit));
      setClarify(null);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError('');
    setSavedRoot(false);

    try {
      const { payload: currentPayload } = buildHabitStartPayload({
        habitName: habit.label,
        fullLeafLabel: habit.successDefinition || habit.positiveLabel,
        minimalLeafLabel: habit.minimalDefinition,
        contextNote: habit.contextNote,
        whyWant: habit.whyWant,
        whyAvoid: habit.whyAvoid,
        roots: habit.roots,
        blockingRightNow: cleanBlocker,
      });
      const response = await nudgeHabitStart({
        payload: currentPayload,
        runChat: ai.runChat,
        questionAsked,
        clarifyAnswer: answer,
        abortSignal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (response.mode === 'clarify') {
        setClarify(response);
        setActionResult(null);
        setClarifyAnswer('');
      } else {
        setActionResult(response);
        setClarify(null);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(formatAiError(err));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void requestNudge(blocker);
  }

  function handleClarifySubmit(event: FormEvent) {
    event.preventDefault();
    if (!clarify || !clarifyAnswer.trim()) return;
    void requestNudge(blocker, clarify.question, clarifyAnswer);
  }

  if (actionResult) {
    return (
      <motion.div
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={timing.quick}
        className="space-y-5"
      >
        <div className="space-y-2 border-y border-[var(--line)] py-4">
          <p className="text-xs font-medium text-[var(--ink-soft)]">Tu arranque ahora</p>
          <p className="text-base font-semibold leading-snug text-[var(--ink)]">
            {actionResult.microStep}
          </p>
          <p className="text-sm leading-relaxed text-[var(--ink-soft)]">{actionResult.anchorLine}</p>
        </div>

        <Button
          type="button"
          variant="primary"
          onClick={() => onStartStep(actionResult.microStep, actionResult.durationMinutes)}
          className="flex min-h-12 w-full items-center justify-center rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)]"
        >
          Empezar este paso ({actionResult.durationMinutes} min)
        </Button>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            disabled={savedRoot}
            onClick={() => {
              onSaveAsRoot(blocker.trim() || actionResult.microStep);
              setSavedRoot(true);
            }}
            className="min-h-9 cursor-pointer text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] disabled:opacity-60"
          >
            {savedRoot ? 'Guardado en Raíces' : 'Guardar como raíz para después'}
          </button>
          <button
            type="button"
            onClick={() => {
              setActionResult(null);
              setError('');
            }}
            className="min-h-9 cursor-pointer text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
          >
            Probar otra idea
          </button>
        </div>
      </motion.div>
    );
  }

  if (clarify) {
    return (
      <motion.form
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={timing.quick}
        onSubmit={handleClarifySubmit}
        className="space-y-4"
      >
        <p className="text-sm font-medium leading-relaxed text-[var(--ink)]">{clarify.question}</p>
        {clarify.quickHints && clarify.quickHints.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {clarify.quickHints.map((hint) => (
              <Chip
                key={hint}
                type="button"
                variant="choice"
                aria-pressed={clarifyAnswer === hint}
                onClick={() => setClarifyAnswer(hint)}
              >
                {hint}
              </Chip>
            ))}
          </div>
        )}
        <Input
          value={clarifyAnswer}
          maxLength={240}
          placeholder="Responde en pocas palabras..."
          onChange={(event) => setClarifyAnswer(event.target.value)}
          className="h-11 w-full rounded-xl bg-[var(--bg-inset)] px-3 text-sm focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        />
        {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
        <div className="flex items-center justify-between gap-2">
          <Button type="button" onClick={() => setClarify(null)} className="min-h-11 px-3 text-xs text-[var(--ink-soft)]">
            Atrás
          </Button>
          <Button
            type="submit"
            disabled={loading || !clarifyAnswer.trim()}
            className="min-h-11 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-ink)] disabled:opacity-40"
          >
            {loading ? 'Pensando...' : 'Darme un arranque'}
          </Button>
        </div>
      </motion.form>
    );
  }

  const localFallback = !ai?.hasConfiguredModel ? buildLocalFallbackStart(habit) : null;
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        <p className="text-sm font-semibold text-[var(--ink)]">¿Qué te está frenando justo ahora?</p>
        {localFallback && (
          <p className="text-xs text-[var(--ink-soft)]">
            Sin IA configurada en Ajustes. Puedes usar un arranque instantáneo con lo que ya tienes en este árbol.
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {QUICK_BLOCKERS.map((chip) => (
          <Chip
            key={chip}
            type="button"
            variant="choice"
            aria-pressed={blocker === chip}
            onClick={() => setBlocker(chip)}
          >
            {chip}
          </Chip>
        ))}
      </div>

      <Input
        aria-label="O escríbelo en pocas palabras"
        value={blocker}
        maxLength={300}
        enterKeyHint="send"
        placeholder="O escríbelo en pocas palabras..."
        onChange={(event) => setBlocker(event.target.value)}
        className="h-11 w-full rounded-xl bg-[var(--bg-inset)] px-3 text-sm focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      />

      {ai?.hasConfiguredModel && (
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
              {previewText || payload.habitName}
            </pre>
          )}
        </div>
      )}

      {loading && <Skeleton kind="ai-thinking" immediate label="Buscando un arranque pequeño…" />}
      {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            abortRef.current?.abort();
            onBack();
          }}
          className="min-h-11 cursor-pointer px-2 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          Volver
        </button>
        <Button
          type="submit"
          disabled={loading}
          className="min-h-11 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-[var(--accent-ink)] disabled:opacity-45"
        >
          {loading ? 'Buscando arranque...' : localFallback ? 'Usar arranque local' : 'Darme un arranque'}
        </Button>
      </div>
    </form>
  );
}
