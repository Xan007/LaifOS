import type { EmotionGuideEntry, Thought } from '@laifos/core';
import { Button } from '../../../components/ui/Controls';
import { getThoughtHeadline } from './thoughtContent';

export function MomentLiveMatchCard({
  thought, reason,
  effectiveGuides,
  quickText,
  onReadThought,
  onApplyMoment,
  onClose,
}: {
  thought: Thought;
  reason: string;
  effectiveGuides: EmotionGuideEntry[];
  quickText: string;
  onReadThought: (thought: Thought, guides: EmotionGuideEntry[], queryText?: string) => void;
  onApplyMoment: (guides: EmotionGuideEntry[], queryText?: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-[var(--line)] py-2">
      <Button
        title={reason}
        className="min-h-11 min-w-0 cursor-pointer text-left text-sm font-medium hover:text-[var(--accent)]"
        onClick={() => {
          onReadThought(thought, effectiveGuides, quickText.trim() || undefined);
          onClose();
        }}
      >
        <span className="line-clamp-2">{getThoughtHeadline(thought)} ↗</span>
      </Button>
      <Button
        className="min-h-11 shrink-0 cursor-pointer text-xs text-[var(--accent)]"
        onClick={() => {
          onApplyMoment(effectiveGuides, quickText.trim() || undefined);
          onClose();
        }}
      >
        Usar momento
      </Button>
    </div>
  );
}
