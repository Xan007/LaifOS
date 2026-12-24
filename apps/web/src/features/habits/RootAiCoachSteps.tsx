import { motion } from 'motion/react';
import { CornerDownRight } from 'lucide-react';
import type { HabitFrictionQuestion, HabitRootIdeasResponse } from '@laifos/core';
import { Button, Input } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';

const pill =
  'inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors';

export function RootAiCoachQuestionStep({
  reduced,
  question,
  answer,
  setAnswer,
  askedCount,
  onSubmit,
  onAnotherQuestion,
  onWriteOwn,
}: {
  reduced: boolean | null;
  question: HabitFrictionQuestion;
  answer: string;
  setAnswer: (next: string) => void;
  askedCount: number;
  onSubmit: (e: React.FormEvent) => void;
  onAnotherQuestion: () => void;
  onWriteOwn?: () => void;
}) {
  return (
    <motion.form
      key="coach-question"
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
      transition={timing.quick}
      onSubmit={onSubmit}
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
        {askedCount < 2 && (
          <button
            type="button"
            onClick={onAnotherQuestion}
            className="cursor-pointer text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
          >
            Otra pregunta
          </button>
        )}
        {onWriteOwn && (
          <button
            type="button"
            onClick={onWriteOwn}
            className="cursor-pointer text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
          >
            Escribir la mía
          </button>
        )}
      </div>
    </motion.form>
  );
}

export function RootAiCoachIdeasStep({
  reduced,
  ideasResult,
  noteSaved,
  onPick,
  onSaveContextNote,
  onBackToQuestion,
  onWriteOwn,
}: {
  reduced: boolean | null;
  ideasResult: HabitRootIdeasResponse;
  noteSaved: boolean;
  onPick: (idea: string) => void;
  onSaveContextNote?: (note: string) => void;
  onBackToQuestion: () => void;
  onWriteOwn?: () => void;
}) {
  return (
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
              onClick={() => onSaveContextNote(ideasResult.suggestedContextNote!)}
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
          onClick={onBackToQuestion}
          className="cursor-pointer text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
        >
          Ajustar con otra respuesta
        </button>
        {onWriteOwn && (
          <button
            type="button"
            onClick={onWriteOwn}
            className="cursor-pointer text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
          >
            Escribir la mía
          </button>
        )}
      </div>
    </motion.div>
  );
}
