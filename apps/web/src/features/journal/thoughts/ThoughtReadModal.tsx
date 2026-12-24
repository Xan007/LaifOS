import { X } from 'lucide-react';
import type { Thought } from '@laifos/core';
import { IconButton } from '../../../components/ui/Controls';
import { Modal } from '../../../components/ui/Modal';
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
    <Modal
      open={Boolean(thought)}
      onClose={onClose}
      label={thought?.title || thought?.readWhen || 'Escrito'}
      size="lg"
    >
      {thought && (
        <div className="space-y-3">
          <div data-sheet-grip className="mx-auto -mt-1 mb-1 h-1 w-10 rounded-full bg-[var(--line)] sm:hidden" />
          <div className="flex justify-end">
            <IconButton type="button" variant="close" onClick={onClose} aria-label="Cerrar escrito">
              <X className="h-4 w-4" aria-hidden="true" />
            </IconButton>
          </div>
          <ThoughtReadView
            thought={thought}
            compact
            onEdit={onEdit ? () => onEdit(thought) : undefined}
            onMarkHelpful={onMarkHelpful}
            onAppendPostscript={onAppendPostscript}
          />
        </div>
      )}
    </Modal>
  );
}
