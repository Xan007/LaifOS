import { Button } from '../../components/ui/Controls';
import { Sheet } from '../../components/ui/Sheet';

export function WorkoutExitSheet({
  open,
  completedCount,
  totalSetsCount,
  onSave,
  onContinue,
  onDiscard,
}: {
  open: boolean;
  completedCount: number;
  totalSetsCount: number;
  onSave: () => void;
  onContinue: () => void;
  onDiscard: () => void;
}) {
  return (
    <Sheet
      open={open}
      label="Terminar sesión"
      size="sm"
      onClose={onContinue}
      footer={(
        <div className="flex flex-col gap-2">
          <Button type="button" variant="primary" onClick={onSave} className="w-full">
            Guardar hasta aquí
          </Button>
          <Button type="button" variant="quiet" onClick={onContinue} className="w-full bg-[var(--bg-inset)] text-[var(--ink)]">
            Seguir entrenando
          </Button>
          <Button type="button" variant="danger" onClick={onDiscard} className="w-full">
            Descartar
          </Button>
        </div>
      )}
    >
      <p className="text-sm text-[var(--ink-soft)]">Llevas {completedCount} de {totalSetsCount} series. ¿Guardar hasta aquí?</p>
    </Sheet>
  );
}
