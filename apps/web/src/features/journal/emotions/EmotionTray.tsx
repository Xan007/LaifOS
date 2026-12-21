import { useLayoutEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { timing } from '../../../lib/motion';
import type { useEmotionExplorer } from '../hooks/useEmotionExplorer';
import { EmotionVisual } from './EmotionVisual';

type Selection = Pick<ReturnType<typeof useEmotionExplorer>, 'draft' | 'setVerifying' | 'remove' | 'displayLabel'>;

export function EmotionTray({ draft, setVerifying, remove, displayLabel }: Selection) {
  const rail = useRef<HTMLDivElement>(null);
  const previous = useRef(draft.length);
  useLayoutEffect(() => {
    const el = rail.current;
    if (el && previous.current < draft.length) el.scrollLeft = el.scrollWidth;
    previous.current = draft.length;
  }, [draft.length]);

  return (
    <section aria-label="Emociones elegidas" className="border-t border-[var(--line)] pt-2">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span role="status" className="font-medium text-[var(--ink)]">
          {draft.length ? 'Lo que siento' : '¿Qué encaja contigo?'}
          {draft.length > 0 && <span className="sr-only">{draft.map((item) => displayLabel(item.label)).join(', ')}</span>}
        </span>
        {draft.length > 0 && <span className="text-[var(--ink-soft)]">Toca para ajustar</span>}
      </div>
      <div ref={rail} className="flex h-[82px] gap-1 overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none]">
        {draft.length === 0 && (
          <p className="my-auto max-w-72 text-[13px] leading-relaxed text-[var(--ink-soft)]">
            Explora los colores y añade una o varias emociones.
          </p>
        )}
        {draft.map((item) => {
          const label = displayLabel(item.label);
          return (
            <motion.div key={item.id} className="relative flex min-w-[82px] shrink-0 justify-center"
              initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={timing.quick}>
              <button type="button" aria-label={'Ajustar ' + label} onClick={() => setVerifying(item)}
                className="flex cursor-pointer flex-col items-center rounded-xl px-1 pb-1 text-[11.5px] text-[var(--ink)] motion-safe:transition-transform hover:-translate-y-0.5">
                <EmotionVisual emotion={label} size={58} />
                <span className="max-w-28 truncate">{label}</span>
              </button>
              <button type="button" aria-label={'Quitar ' + label} onClick={() => remove(item)}
                className="absolute -right-1 top-0 grid size-8 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]">
                <X className="size-3.5" />
              </button>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
