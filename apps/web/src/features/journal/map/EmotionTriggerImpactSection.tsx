import { useState } from 'react';
import { recordedSituations, type TriggerImpactItem } from '@laifos/core';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { timing } from '../../../lib/motion';
import { formatEntryDateShort } from '../format';

export function EmotionTriggerImpactSection({ items: allItems, onOpenEntry }: {
  items: readonly TriggerImpactItem[];
  onOpenEntry: (entryId: string) => void;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const items = recordedSituations(allItems);
  const maxCount = Math.max(1, ...items.map((item) => item.dayCount));

  if (items.length === 0) return null;

  return (
    <section aria-label="Detonantes" className="space-y-3">
      <h2 className="text-sm font-semibold text-[var(--ink)]">Qué pasó antes</h2>
      <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {items.map((item) => {
          const isOpen = openKey === item.trigger;
          const barPct = Math.max(14, Math.round((item.dayCount / maxCount) * 100));
          const leadHue = item.emotions[0]?.hue ?? 250;

          return (
            <div key={item.trigger} className="py-2.5">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenKey(isOpen ? null : item.trigger)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-lg py-1 text-left transition-colors hover:text-[var(--ink)]"
              >
                <ChevronRight
                  className={`h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)] transition-transform duration-150 ${
                    isOpen ? 'rotate-90 text-[var(--ink-soft)]' : ''
                  }`}
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-[var(--ink)] [overflow-wrap:anywhere]">
                      {item.trigger}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[var(--ink-faint)]">
                        {item.dayCount} {item.dayCount === 1 ? 'día' : 'días'}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
                    <div
                      style={{
                        transform: 'scaleX(' + barPct / 100 + ')',
                        backgroundColor: `light-dark(oklch(0.56 0.09 ${leadHue}), oklch(0.68 0.09 ${leadHue}))`,
                      }}
                      className="h-full origin-left rounded-full motion-safe:transition-transform duration-300"
                    />
                  </div>
                </div>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={timing.quick}
                    className="overflow-hidden"
                  >
                    <div className="space-y-3 pl-6 pt-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2 text-[var(--ink-soft)]">
                        <span>{item.emotions.map((e) => e.label).join(', ')}</span>
                        {item.topSignals.map((sig) => (
                          <span
                            key={sig.label}
                            className="rounded-full bg-[var(--bg-inset)] px-2 py-0.5 text-[11px] text-[var(--ink)]"
                          >
                            {sig.label}
                          </span>
                        ))}
                      </div>

                      {(item.helpedBy.length > 0 || item.helpedNotes.length > 0) && (
                        <div className="space-y-1 text-[var(--ink-soft)]">
                          <span className="font-medium text-[var(--ink)]">Lo que ayudó: </span>
                          <span>
                            {[
                              ...item.helpedBy.map((h) => h.label),
                              ...item.helpedNotes,
                            ]
                              .slice(0, 4)
                              .join(', ')}
                          </span>
                        </div>
                      )}

                      <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">
                        {item.entries.map((entry) => (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => onOpenEntry(entry.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--line)] px-2.5 py-1 text-[11px] text-[var(--ink-soft)] transition-colors hover:border-[var(--accent)]/60 hover:text-[var(--ink)]"
                          >
                            <span>
                              {formatEntryDateShort(entry.date)} {entry.title}
                            </span>
                            <ArrowUpRight className="h-3 w-3 shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}
