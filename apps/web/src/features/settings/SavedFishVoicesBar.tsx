import { X } from 'lucide-react';
import type { SavedFishVoice } from '@laifos/core';

export function SavedFishVoicesBar({
  voices,
  activeId,
  onSelect,
  onRemove,
}: {
  voices: readonly SavedFishVoice[];
  activeId?: string;
  onSelect: (voice: SavedFishVoice) => void;
  onRemove: (id: string) => void;
}) {
  if (voices.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-0.5" aria-label="Voces guardadas de Fish Audio">
      {voices.map((savedVoice) => {
        const isCurrent = activeId === savedVoice.id;
        return (
          <span
            key={savedVoice.id}
            className={`inline-flex items-center rounded-full border text-xs transition-colors ${
              isCurrent
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                : 'border-[var(--line)] bg-[var(--bg-inset)] text-[var(--ink-soft)]'
            }`}
          >
            <button
              type="button"
              onClick={() => onSelect(savedVoice)}
              className="min-h-8 cursor-pointer rounded-l-full pl-3 pr-1.5 font-medium"
            >
              {savedVoice.name}
            </button>
            <button
              type="button"
              aria-label={`Quitar voz guardada ${savedVoice.name}`}
              onClick={() => onRemove(savedVoice.id)}
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-r-full pr-1 opacity-75 hover:opacity-100"
            >
              <X className="size-3" />
            </button>
          </span>
        );
      })}
    </div>
  );
}
