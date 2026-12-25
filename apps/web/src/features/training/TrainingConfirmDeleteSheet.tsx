import { Button } from '../../components/ui/Controls';
import { TrainingSheet } from './TrainingSheet';

export interface ConfirmDeleteSpec {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}

export function TrainingConfirmDeleteSheet({
  spec,
  onClose,
}: {
  spec: ConfirmDeleteSpec | null;
  onClose: () => void;
}) {
  if (!spec) return null;

  return (
    <TrainingSheet
      title={spec.title}
      close={onClose}
      size="sm"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <button
            type="button"
            onClick={() => {
              spec.onConfirm();
              onClose();
            }}
            className="tr-press inline-flex min-h-10 cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-[color-mix(in_oklch,var(--tr-muscle-pain)_16%,transparent)] px-4 text-sm font-medium text-[var(--tr-muscle-pain)] transition-colors hover:bg-[color-mix(in_oklch,var(--tr-muscle-pain)_24%,transparent)]"
          >
            {spec.confirmLabel}
          </button>
        </div>
      }
    >
      <p className="py-1 text-sm leading-relaxed text-[var(--ink-soft)]">{spec.description}</p>
    </TrainingSheet>
  );
}
