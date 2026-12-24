import { AnimatePresence, motion } from 'motion/react';
import { Plus } from 'lucide-react';
import { Input } from '../../../components/ui/Controls';
import { timing } from '../../../lib/motion';
import { ThoughtAiSuggestPanel } from './ThoughtAiSuggestPanel';
import type { ThoughtRunChat, ThoughtSuggestionResult } from './thoughtAi';

export function ThoughtContextChips({
  title,
  body,
  readWhen,
  setReadWhen,
  readWhenOpen,
  setReadWhenOpen,
  tinyStep,
  setTinyStep,
  tinyStepOpen,
  setTinyStepOpen,
  linkedEmotions,
  onOpenEmotions,
  aiOpen,
  setAiOpen,
  availableEmotions,
  runChat,
  hasConfiguredModel,
  demo,
  onOpenSettings,
  onUpdateDraft,
  onApplySuggestion,
}: {
  title: string;
  body: string;
  readWhen: string;
  setReadWhen: (v: string) => void;
  readWhenOpen: boolean;
  setReadWhenOpen: (updater: (prev: boolean) => boolean) => void;
  tinyStep: string;
  setTinyStep: (v: string) => void;
  tinyStepOpen: boolean;
  setTinyStepOpen: (updater: (prev: boolean) => boolean) => void;
  linkedEmotions: string[];
  onOpenEmotions: () => void;
  aiOpen: boolean;
  setAiOpen: (next: boolean | ((prev: boolean) => boolean)) => void;
  availableEmotions: string[];
  runChat?: ThoughtRunChat;
  hasConfiguredModel: boolean;
  demo: boolean;
  onOpenSettings?: () => void;
  onUpdateDraft: (patch: { readWhen?: string; tinyStep?: string }) => void;
  onApplySuggestion: (suggestion: ThoughtSuggestionResult) => void;
}) {
  return (
    <section className="mt-4 border-t border-[var(--line)] pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setReadWhenOpen((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
        >
          {!readWhen && <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          <span className="max-w-[200px] truncate">{readWhen || 'Para cuando...'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenEmotions}
          className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
        >
          {linkedEmotions.length === 0 && <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          <span>{linkedEmotions.length > 0 ? linkedEmotions.slice(0, 3).join(', ') : 'Emociones'}</span>
        </button>

        <button
          type="button"
          onClick={() => setTinyStepOpen((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
        >
          {!tinyStep && <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          <span className="max-w-[200px] truncate">{tinyStep || 'Paso pequeño'}</span>
        </button>

        <button
          type="button"
          onClick={() => setAiOpen((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium text-[var(--accent)] transition-colors hover:bg-[var(--bg-elevated)]"
        >
          <span>Categorizar con IA</span>
        </button>
      </div>

      <AnimatePresence initial={false}>
        {readWhenOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={timing.quick}
            className="overflow-hidden"
          >
            <Input
              value={readWhen}
              onChange={(event) => {
                const next = event.target.value;
                setReadWhen(next);
                onUpdateDraft({ readWhen: next });
              }}
              placeholder="Ej. Cuando siento que no avanzo"
              autoFocus
              className="mt-3 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:py-2 sm:text-sm"
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {tinyStepOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={timing.quick}
            className="overflow-hidden"
          >
            <Input
              value={tinyStep}
              onChange={(event) => {
                const next = event.target.value;
                setTinyStep(next);
                onUpdateDraft({ tinyStep: next });
              }}
              placeholder="Ej. Toma un vaso de agua y escribe 1 línea"
              autoFocus
              className="mt-3 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:py-2 sm:text-sm"
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {aiOpen && (
          <ThoughtAiSuggestPanel
            title={title}
            body={body}
            availableEmotions={availableEmotions}
            runChat={runChat}
            hasConfiguredModel={hasConfiguredModel}
            demo={demo}
            onOpenSettings={onOpenSettings}
            onApply={onApplySuggestion}
            onClose={() => setAiOpen(false)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
