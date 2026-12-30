import type { Thought } from '@laifos/core';
import { Sheet } from '../../../components/ui/Sheet';
import { ThoughtReadView } from './ThoughtReadView';

export function ThoughtReadModal({
  thought,
  onClose,
  onEdit,
  onMarkHelpful,
  onAppendPostscript,
}: {
  thought: Thought | null;
  onClose: () => void;
  onEdit?: (thought: Thought) => void;
  onMarkHelpful: (id: string) => void | Promise<void>;
  onAppendPostscript: (id: string, text: string) => void | Promise<void>;
}) {
  return (
    <Sheet heading="Escrito" closeLabel="Cerrar escrito"
      open={Boolean(thought)}
      onClose={onClose}
      label={thought?.title || thought?.readWhen || 'Escrito'}
      size="lg"
    >
      {thought && (
        <div className="space-y-3">
          <ThoughtReadView
            thought={thought}
            compact
            onEdit={onEdit ? () => onEdit(thought) : undefined}
            onMarkHelpful={onMarkHelpful}
            onAppendPostscript={onAppendPostscript}
          />
        </div>
      )}
    </Sheet>
  );
}
