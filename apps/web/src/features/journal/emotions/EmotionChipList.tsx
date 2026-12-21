import { useState } from 'react';
import { isUnsureEmotion, type EmotionCheckIn } from '@laifos/core';
import { Plus } from 'lucide-react';
import { Button } from '../../../components/ui/Controls';
import type { EntryCanvasProps, JournalEntry } from '../types';
import { findEmotionCheckIn } from './emotionCheckIn';
import { EmotionVisual } from './EmotionVisual';
import { EmotionDetails } from './EmotionDetails';

interface EmotionChipListProps {
  entry: JournalEntry;
  assistant?: EntryCanvasProps["detailAssistant"];
  emotionIds: readonly string[];
  emotionLabels: readonly string[];
  checkIns?: readonly EmotionCheckIn[];
  customTriggerTags?: readonly string[];
  onOpenExplorer: () => void;
  onRemoveEmotion: (emotionId: string, emotionLabel: string) => void;
  onUpdateCheckIn?: (emotionLabel: string, nextCheckIn: EmotionCheckIn) => void;
}

export function EmotionChipList({
  entry, assistant, emotionIds,
  emotionLabels,
  checkIns = [],
  customTriggerTags = [],
  onOpenExplorer,
  onRemoveEmotion,
  onUpdateCheckIn,
}: EmotionChipListProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const activeLabel = openIndex !== null ? (emotionLabels[openIndex] ?? null) : null;
  const activeId = openIndex !== null ? (emotionIds[openIndex] ?? activeLabel) : null;
  const activeIsUnsure = Boolean(
    activeLabel && (isUnsureEmotion(activeId ?? '') || isUnsureEmotion(activeLabel)),
  );
  const activeCheckIn = activeLabel ? findEmotionCheckIn(checkIns, activeLabel) : undefined;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {emotionLabels.length > 0 ? (
        emotionLabels.map((label, idx) => {
          const emotionId = emotionIds[idx] ?? label;

          return (
            <button
              key={`${emotionId}-${idx}`}
              type="button"
              aria-haspopup="dialog"
              onClick={() => setOpenIndex(idx)}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--accent)]/60 sm:min-h-8"
            >
              <EmotionVisual emotion={label} size={32} />
              <span>{label}</span>
              {(findEmotionCheckIn(checkIns, label)?.inferred || findEmotionCheckIn(checkIns, label)?.evidence) && <span className="text-[10px] text-[var(--ink-soft)]">IA</span>}
            </button>
          );
        })
      ) : (
        <Button
          type="button"
          onClick={onOpenExplorer}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-soft)] sm:min-h-8"
        >
          <span>Registrar cómo me siento</span>
        </Button>
      )}

      <Button
        type="button"
        aria-label="Añadir o explorar emociones"
        onClick={onOpenExplorer}
        className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-[var(--line)] bg-[var(--bg-elevated)] text-[var(--ink-soft)] transition-colors hover:border-[var(--accent)]/60 hover:text-[var(--ink)] sm:size-8"
      >
        <Plus className="h-3.5 w-3.5" />
      </Button>

      {activeLabel && activeId && (
        <EmotionDetails
          key={activeId}
          label={activeLabel}
          unsure={activeIsUnsure}
          entry={entry}
          assistant={assistant}
          initial={activeCheckIn}
          customTriggerTags={customTriggerTags}
          onDismiss={() => setOpenIndex(null)}
          onRemove={() => {
            setOpenIndex(null);
            onRemoveEmotion(activeId, activeLabel);
          }}
          onSave={(check) => {
            onUpdateCheckIn?.(activeLabel, check);
            setOpenIndex(null);
          }}
        />
      )}
    </div>
  );
}
