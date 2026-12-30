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
        <div className="app-sheet-actions">
          <Button type="button" variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              spec.onConfirm();
              onClose();
            }}
          >
            {spec.confirmLabel}
          </Button>
        </div>
      }
    >
      <p className="py-1 text-sm leading-relaxed text-[var(--ink-soft)]">{spec.description}</p>
    </TrainingSheet>
  );
}
