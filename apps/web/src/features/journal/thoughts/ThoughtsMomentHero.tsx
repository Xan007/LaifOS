import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import type { EmotionGuideEntry, Thought } from '@laifos/core';
import { springs, timing } from '../../../lib/motion';
import { Button } from '../../../components/ui/Controls';
import { getThoughtExcerpt, getThoughtHeadline } from './thoughtContent';

const EMPTY_PROMPTS = [
  'Una idea que no quiero olvidar',
  'Algo que aprendí esta semana',
  'Algo que me gustaría recordar',
];

export function ThoughtsMomentHero({
  thoughtsCount,
  recommended,
  contextLabel,
  manualMoments,
  recentSource,
  reduced,
  onStartPreset,
  onResetManual,
  onRead,
  onOpenPicker,
  onNextOption,
  onOpenAiPicker,
}: {
  thoughtsCount: number;
  recommended: { thought: Thought } | null;
  contextLabel: string;
  manualMoments: readonly EmotionGuideEntry[];
  recentSource: string;
  reduced: boolean | null;
  onStartPreset: (prompt: string) => void;
  onResetManual: () => void;
  onRead: (id: string) => void;
  onOpenPicker: () => void;
  onNextOption: () => void;
  onOpenAiPicker: () => void;
}) {
  if (thoughtsCount > 0 && !recommended) return null;

  return (
    <section className="rounded-3xl bg-[var(--bg-elevated)] p-4 sm:p-6">
      {thoughtsCount === 0 ? (
        <div className="space-y-4">
          <p className="text-xs font-medium text-[var(--ink-faint)]">Para este momento</p>
          <p className="text-sm text-[var(--ink-soft)]">
            Aún no tienes escritos. Empieza con uno para dejarte algo claro cuando lo necesites:
          </p>
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {EMPTY_PROMPTS.map((prompt) => (
              <motion.button
                key={prompt}
                type="button"
                whileHover={reduced ? undefined : { x: 2 }}
                whileTap={reduced ? undefined : { scale: 0.99 }}
                transition={springs.snappy}
                onClick={() => onStartPreset(prompt)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-left text-sm text-[var(--ink)] transition-colors hover:text-[var(--accent)]"
              >
                <span>{prompt}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-faint)]" aria-hidden="true" />
              </motion.button>
            ))}
          </div>
        </div>
      ) : recommended ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[var(--ink-faint)]">{contextLabel}</p>
            {manualMoments.length > 0 && (
              <button
                type="button"
                onClick={onResetManual}
                className="cursor-pointer text-xs text-[var(--ink-faint)] hover:text-[var(--ink-soft)]"
              >
                Automático
              </button>
            )}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.button
              key={recommended.thought.id}
              type="button"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={timing.quick}
              onClick={() => onRead(recommended.thought.id)}
              className="group block w-full cursor-pointer space-y-1.5 text-left"
            >
              <h2 className="text-xl font-semibold tracking-[-0.025em] text-[var(--ink)] transition-colors group-hover:text-[var(--accent)] sm:text-[22px]">
                {getThoughtHeadline(recommended.thought)}
              </h2>
              <p className="line-clamp-2 text-sm leading-relaxed text-[var(--ink-soft)]">
                {getThoughtExcerpt(recommended.thought) || recommended.thought.readWhen}
              </p>
            </motion.button>
          </AnimatePresence>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button
              type="button"
              variant="primary"
              onClick={onOpenPicker}
              className="inline-flex min-h-11 items-center whitespace-nowrap sm:min-h-9"
            >
              {manualMoments.length > 0 || recentSource !== 'none' ? 'Me siento distinto ahora' : 'Cómo estoy ahora'}
            </Button>
            {thoughtsCount >= 2 && (
              <button
                type="button"
                onClick={onNextOption}
                className="inline-flex min-h-11 cursor-pointer items-center whitespace-nowrap px-2 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] sm:min-h-9"
              >
                Otra opción
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAiPicker}
              className="inline-flex min-h-11 cursor-pointer items-center whitespace-nowrap px-2 text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)] sm:min-h-9"
            >
              Pedirle a la IA
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
