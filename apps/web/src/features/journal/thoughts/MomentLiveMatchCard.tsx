import type { EmotionGuideEntry, Thought } from '@laifos/core';
import { Button } from '../../../components/ui/Controls';
import { getThoughtExcerpt, getThoughtHeadline } from './thoughtContent';

export function MomentLiveMatchCard({
  thought,
  effectiveGuides,
  quickText,
  onReadThought,
  onApplyMoment,
  onClose,
}: {
  thought: Thought;
  effectiveGuides: EmotionGuideEntry[];
  quickText: string;
  onReadThought: (thought: Thought, guides: EmotionGuideEntry[], queryText?: string) => void;
  onApplyMoment: (guides: EmotionGuideEntry[], queryText?: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="rounded-2xl bg-[var(--bg-elevated)] p-4">
      <div className="space-y-3">
        <div className="space-y-1">
          <p className="text-xs text-[var(--ink-faint)]">Te puede servir leer</p>
          <p className="text-[15px] font-medium text-[var(--ink)]">{getThoughtHeadline(thought)}</p>
          <p className="line-clamp-2 text-xs leading-relaxed text-[var(--ink-soft)]">
            {getThoughtExcerpt(thought) || thought.readWhen}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              onReadThought(thought, effectiveGuides, quickText.trim() || undefined);
              onClose();
            }}
            className="inline-flex items-center whitespace-nowrap"
          >
            Leer este escrito
          </Button>
          <Button
            type="button"
            variant="quiet"
            onClick={() => {
              onApplyMoment(effectiveGuides, quickText.trim() || undefined);
              onClose();
            }}
            className="inline-flex items-center whitespace-nowrap"
          >
            Usar este momento
          </Button>
        </div>
      </div>
    </div>
  );
}
