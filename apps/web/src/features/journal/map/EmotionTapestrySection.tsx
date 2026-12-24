import { useState } from 'react';
import type { DayTapestryItem } from '@laifos/core';
import { ArrowUpRight } from 'lucide-react';
import { Button } from '../../../components/ui/Controls';
import { formatEntryDateShort } from '../format';

interface EmotionTapestrySectionProps {
  days: readonly DayTapestryItem[];
  onOpenEntry: (entryId: string) => void;
}

export function EmotionTapestrySection({ days, onOpenEntry }: EmotionTapestrySectionProps) {
  const [activeDate, setActiveDate] = useState<string | null>(() => days.at(-1)?.date ?? null);
  const selected = days.find((d) => d.date === activeDate) ?? days.at(-1) ?? null;

  if (days.length === 0) return null;

  return (
    <section aria-label="Tapiz emocional" className="space-y-4 border-t border-[var(--line)] pt-6">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-[-0.015em] text-[var(--ink)]">
          Tapiz emocional
        </h2>
        <span className="text-xs text-[var(--ink-faint)]">
          {days.length} {days.length === 1 ? 'día' : 'días'}
        </span>
      </div>

      {/* Organic matte OKLCH day clusters (no numbers, no corporate calendar boxes) */}
      <div className="flex flex-wrap gap-2.5">
        {days.map((day) => {
          const isSelected = selected?.date === day.date;
          return (
            <button
              key={day.date}
              type="button"
              aria-label={`Ver ${formatEntryDateShort(day.date)}`}
              aria-pressed={isSelected}
              onClick={() => {
                setActiveDate(day.date);
                const ids = new Set(day.emotions.map((item) => item.entryId));
                if (ids.size === 1) onOpenEntry(day.emotions[0].entryId);
              }}
              onPointerEnter={(e) => { if (e.pointerType === "mouse") setActiveDate(day.date); }}
              className={`flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-full px-2 py-1.5 transition-transform hover:scale-105 sm:min-h-9 sm:min-w-0 ${
                isSelected ? 'bg-[var(--bg-inset)] ring-1 ring-[var(--accent)]/60' : 'hover:bg-[var(--bg-elevated)]'
              }`}
            >
              {day.emotions.slice(0, 4).map((emo, idx) => (
                <span
                  key={`${day.date}-${emo.label}-${idx}`}
                  aria-hidden="true"
                  style={{
                    backgroundColor: `light-dark(oklch(0.56 0.125 ${emo.hue}), oklch(0.74 0.115 ${emo.hue}))`,
                  }}
                  className={
                    emo.valence === 'grounding'
                      ? 'size-3.5 rounded-full'
                      : emo.valence === 'neutral'
                        ? 'h-2.5 w-4 rounded-full'
                        : 'size-3.5 rounded-[5px]'
                  }
                />
              ))}
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)]/60 pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[var(--ink-soft)]">
            <span className="font-medium text-[var(--ink)]">
              {formatEntryDateShort(selected.date)}
            </span>
            <span>{[...new Set(selected.emotions.map((e) => e.label))].join(', ')}</span>
            {selected.emotions.some((e) => e.triggerTags.length > 0) && (
              <span className="rounded-full bg-[var(--bg-inset)] px-2 py-0.5 text-[11px] text-[var(--ink)]">
                {[...new Set(selected.emotions.flatMap((e) => e.triggerTags))].slice(0, 2).join(', ')}
              </span>
            )}
          </div>
          {[...new Map(selected.emotions.map((item) => [item.entryId, item.entryTitle]))].map(([id, title]) => (
            <Button
              type="button"
              variant="quiet"
              key={id} onClick={() => onOpenEntry(id)}
              className="inline-flex min-h-8 items-center gap-1 px-2.5 py-1 text-xs text-[var(--accent)]"
            >
              <span className="max-w-48 truncate">Abrir {title}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          ))}
        </div>
      )}
    </section>
  );
}
