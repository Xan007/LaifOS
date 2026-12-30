import '@fontsource/newsreader/latin-500.css';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, Info, RefreshCw } from 'lucide-react';
import type { EmotionGuideEntry, Thought } from '@laifos/core';
import { springs, timing } from '../../../lib/motion';
import { Button } from '../../../components/ui/Controls';
import { getThoughtHeadline } from './thoughtContent';

const EMPTY_PROMPTS: ReadonlyArray<{ label: string; readWhen: string; mode?: Thought['rereadMode'] }> = [
  { label: 'Para cuando me cueste avanzar', readWhen: 'Cuando siento que no avanzo' },
  { label: 'Algo que quiero tener a mano', readWhen: 'Cuando dudo de lo que aprendí de esto', mode: 'untilReady' },
  { label: 'Cuando le doy muchas vueltas', readWhen: 'Cuando sobrepienso demasiado' },
];

export function ThoughtsMomentHero({
  thoughtsCount,
  manual,
  hasNext,
  recommended,
  contextLabel,
  reduced,
  onStartPreset,
  onResetManual,
  onRead,
  onOpenPicker,
  onNextOption,
  onOpenAiPicker,
}: {
  thoughtsCount: number;
  manual?: boolean;
  hasNext?: boolean;
  recommended: { thought: Thought; reason?: string } | null;
  contextLabel: string;
  manualMoments: readonly EmotionGuideEntry[];
  recentSource: string;
  reduced: boolean | null;
  onStartPreset: (prompt: string, mode?: Thought['rereadMode']) => void;
  onResetManual: () => void;
  onRead: (id: string) => void;
  onOpenPicker: () => void;
  onNextOption: () => void;
  onOpenAiPicker: () => void;
}) {
  if (thoughtsCount > 0 && !recommended) return null;

  return (
    <section className="border-b border-[var(--line)] pb-6 pt-1">
      {thoughtsCount === 0 ? (
        <div className="space-y-4">
          <h2 className="font-serif text-2xl text-[var(--ink)]">¿Qué quieres recordar?</h2>
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {EMPTY_PROMPTS.map((item) => (
              <motion.button
                key={item.label}
                type="button"
                whileTap={reduced ? undefined : { scale: 0.99 }}
                transition={springs.snappy}
                onClick={() => onStartPreset(item.readWhen, item.mode)}
                className="calm-row-hover group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-3 text-left text-sm text-[var(--ink)] transition-colors hover:text-[var(--accent)]"
              >
                <span>{item.label}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-faint)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </motion.button>
            ))}
          </div>
        </div>
      ) : recommended ? (
        <div>
          <div className="flex items-center justify-between text-xs text-[var(--ink-soft)]">
            <span>Para releer</span>
            <div className="flex items-center gap-4">
              {manual && <Button onClick={onResetManual} className="min-h-11 cursor-pointer">Volver a hoy</Button>}
              <Button onClick={onOpenPicker} className="min-h-11 cursor-pointer hover:text-[var(--ink)]">Mi momento</Button>
              <Button onClick={onOpenAiPicker} className="min-h-11 cursor-pointer text-[var(--accent)]">Buscar con IA</Button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <AnimatePresence mode="wait" initial={false}>
              <motion.button key={recommended.thought.id} type="button"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                transition={reduced ? { duration: 0 } : timing.quick}
                onClick={() => onRead(recommended.thought.id)}
                className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left hover:text-[var(--accent)]">
                <span className="line-clamp-2 break-words font-serif text-2xl font-medium leading-tight tracking-[-0.02em] sm:text-[28px]">
                  {getThoughtHeadline(recommended.thought)}
                </span>
                <ArrowUpRight size={18} aria-hidden className="shrink-0 text-[var(--accent)]" />
              </motion.button>
            </AnimatePresence>
            {hasNext && (
              <Button onClick={onNextOption} aria-label="Ver otro escrito" title="Ver otro"
                className="grid size-11 shrink-0 cursor-pointer place-items-center text-[var(--ink-soft)] hover:text-[var(--ink)]">
                <RefreshCw size={15} aria-hidden />
              </Button>
            )}
          </div>
          <details key={recommended.thought.id} className="mt-1 text-xs text-[var(--ink-soft)]">
            <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5">
              <Info size={13} aria-hidden /> ¿Por qué este?
            </summary>
            <p className="max-w-[60ch] pb-1 leading-relaxed">{contextLabel}. {recommended.reason}</p>
          </details>
        </div>
      ) : null}
    </section>
  );
}
