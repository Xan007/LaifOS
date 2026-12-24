import { useEffect, useRef, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { HabitRoot } from '@laifos/core';
import { Lightbulb, X } from 'lucide-react';
import { Button, IconButton, Input } from '../../components/ui/Controls';
import { SPRING_GENTLE, timing } from '../../lib/motion';
import { RootAiCoachPanel } from './RootAiCoachPanel';
import type { HabitRootAiContext } from './rootIdeas';
import type { Habit } from './types';

interface Props {
  habit: Pick<Habit, 'label' | 'successDefinition' | 'minimalDefinition' | 'contextNote' | 'positiveLabel'>;
  parent: HabitRoot;
  parentDepth: number;
  roots: readonly HabitRoot[];
  ai?: HabitRootAiContext;
  draft: string;
  onDraftChange: (value: string) => void;
  showIdeas: boolean;
  onToggleIdeas: (open: boolean) => void;
  onCommit: (text: string) => void;
  onSaveContextNote?: (note: string) => void;
  onClose: () => void;
}

export function RootInlineComposer({
  habit,
  parent,
  parentDepth,
  roots,
  ai,
  draft,
  onDraftChange,
  showIdeas,
  onToggleIdeas,
  onCommit,
  onSaveContextNote,
  onClose,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!showIdeas) {
      const frame = requestAnimationFrame(() => {
        inputRef.current?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
  }, [parent.id, showIdeas]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onCommit(cleaned);
  }

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
      transition={reduced ? timing.quick : SPRING_GENTLE}
      style={{ marginLeft: `${parentDepth * 14 + 6}px` }}
      className="border-l border-[var(--line)] pl-3.5"
    >
      <div className="py-1.5">
        <AnimatePresence mode="wait" initial={false}>
          {showIdeas && ai ? (
            <motion.div
              key="inline-ai"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={timing.quick}
            >
              <RootAiCoachPanel
                habit={habit}
                parent={parent}
                roots={roots}
                ai={ai}
                onPick={onCommit}
                onSaveContextNote={onSaveContextNote}
                onWriteOwn={() => onToggleIdeas(false)}
                onClose={onClose}
              />
            </motion.div>
          ) : (
            <motion.form
              key="inline-write"
              onSubmit={handleSubmit}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={timing.quick}
              className="space-y-1.5"
            >
              <div className="flex items-center gap-2">
                <Input
                  ref={inputRef}
                  value={draft}
                  maxLength={1000}
                  enterKeyHint="send"
                  aria-label="¿Qué idea quieres probar?"
                  placeholder="¿Qué idea quieres probar?"
                  onChange={(event) => onDraftChange(event.target.value)}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 text-base text-[var(--ink)] placeholder:text-[var(--ink-soft)] sm:text-sm"
                />
                <Button
                  type="submit"
                  disabled={!draft.trim()}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] px-3.5 text-xs font-medium text-[var(--accent-ink)] transition-opacity disabled:opacity-40"
                >
                  Guardar
                </Button>
                <IconButton
                  aria-label="Cerrar"
                  title="Cerrar"
                  onClick={onClose}
                  className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                >
                  <X size={15} aria-hidden="true" />
                </IconButton>
              </div>

              {ai && (
                <div className="flex items-center pt-0.5">
                  <button
                    type="button"
                    onClick={() => onToggleIdeas(true)}
                    className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full px-1 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
                  >
                    <Lightbulb size={14} className="shrink-0" aria-hidden="true" />
                    <span>¿No se te ocurre? Pensar idea con IA</span>
                  </button>
                </div>
              )}
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
