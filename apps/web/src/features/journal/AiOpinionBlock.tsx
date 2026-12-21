import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';
import { type JournalEntry } from './journal';

function formatSavedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export function AiOpinionBlock({
  selectedEntry,
  handleContinueInChat,
  onRemove,
}: {
  selectedEntry: JournalEntry;
  handleContinueInChat: (initialDraft?: string) => void;
  onRemove: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setExpanded(false);
  }, [selectedEntry.id]);

  const reflection =
    selectedEntry.aiReflection ??
    (selectedEntry.aiOpinion
      ? {
          text: selectedEntry.aiOpinion.summary,
          questions: selectedEntry.aiOpinion.questions,
          createdAt: selectedEntry.aiOpinion.generatedAt,
        }
      : null);

  if (!reflection) return null;

  const savedDate = formatSavedDate(reflection.createdAt);
  const questions = reflection.questions?.filter(Boolean).slice(0, 2) ?? [];

  return (
    <section
      aria-label="Opinión guardada"
      className="mt-10 border-t border-[var(--line)] pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg pr-2 text-left transition-colors hover:text-[var(--ink)]"
        >
          <ChevronRight
            className={`h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)] transition-transform duration-150 ${
              expanded ? 'rotate-90 text-[var(--ink-soft)]' : ''
            }`}
          />
          <span className="text-xs font-medium text-[var(--ink)]">Opinión guardada</span>
          {savedDate && (
            <time dateTime={reflection.createdAt} className="text-[11px] text-[var(--ink-faint)]">
              {savedDate}
            </time>
          )}
        </button>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="quiet"
            onClick={() => handleContinueInChat()}
            className="inline-flex min-h-9 items-center gap-1 px-3 py-1.5 text-xs"
          >
            <span>Seguir en el chat</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="quiet"
            onClick={onRemove}
            className="min-h-9 px-3 py-1.5 text-xs text-[var(--ink-faint)] hover:text-[var(--ink)]"
          >
            Quitar
          </Button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={timing.quick}
            className="overflow-hidden"
          >
            <div className="space-y-4 pt-4">
              <p className="max-w-[65ch] whitespace-pre-wrap text-[14.5px] leading-relaxed text-[var(--ink)]">
                {reflection.text}
              </p>

              {questions.length > 0 && (
                <div className="space-y-1.5 border-l-2 border-[var(--accent)]/60 pl-3.5">
                  {questions.map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => handleContinueInChat(question)}
                      className="group flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg py-0.5 text-left text-[13.5px] leading-relaxed text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
                    >
                      <span>{question}</span>
                      <ArrowUpRight className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)] group-hover:text-[var(--accent)]" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
