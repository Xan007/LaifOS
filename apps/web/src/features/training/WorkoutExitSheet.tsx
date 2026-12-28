import { Button } from '../../components/ui/Controls';
import { MotionSheet } from '../../components/ui/MotionSheet';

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
    <MotionSheet open={open} label="Terminar sesión" size="sm" onClose={onContinue}>
      <div className="space-y-4 px-5 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
        <div className="space-y-1">
          <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">
            Llevas {completedCount} de {totalSetsCount} series. ¿Guardar hasta aquí?
          </h2>
          <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
            Puedes guardar lo que llevas hecho o seguir donde ibas.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Button type="button" variant="primary" onClick={onSave} className="min-h-12 w-full rounded-full text-sm font-medium">
            Guardar hasta aquí
          </Button>
          <Button type="button" variant="quiet" onClick={onContinue} className="min-h-11 w-full rounded-full bg-[var(--bg-inset)] text-sm font-medium text-[var(--ink)]">
            Seguir entrenando
          </Button>
          <button
            type="button"
            onClick={onDiscard}
            className="mt-1 min-h-10 cursor-pointer self-center rounded-full px-3 text-xs font-medium text-[var(--tr-muscle-pain)] hover:underline"
          >
            Descartar
          </button>
        </div>
      </div>
    </MotionSheet>
  );
}
