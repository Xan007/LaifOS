import {
  TRAINING_EQUIPMENT_LABELS_ES,
  findIncompatibleExercises,
  suggestCompatibleReplacements,
  type CalisthenicsExercise,
  type TodayEquipmentSelection,
  type WorkoutTemplate,
} from '@laifos/core';
import { TrainingSheet } from './TrainingSheet';
import { Button } from '../../components/ui/Controls';
import { triggerHaptic } from '../../lib/sound-haptics';

export function TodaySwapSheet({
  template,
  exercises,
  todayEquipment,
  overrides,
  onSelectOverride,
  onClose,
}: {
  template: WorkoutTemplate;
  exercises: readonly CalisthenicsExercise[];
  todayEquipment: TodayEquipmentSelection;
  overrides: Readonly<Record<number, string>>;
  onSelectOverride: (templateIndex: number, replacementId: string | null) => void;
  onClose: () => void;
}) {
  const incompatible = findIncompatibleExercises(template, exercises, todayEquipment);
  const usedIds = new Set(template.exercises.map((it) => it.exerciseId));
  const exById = new Map(exercises.map((e) => [e.id, e]));

  return (
    <TrainingSheet
      title="Cambiar para hoy"
      close={onClose}
      size="md"
      footer={
        <div className="app-sheet-actions">
          <Button type="button" variant="primary" onClick={onClose}>
            Listo
          </Button>
        </div>
      }
    >
      <div className="training-scope space-y-5">
        <p className="text-xs text-[var(--ink-soft)]">
          Solo aplica a la sesión de hoy. Tu rutina guardada no cambia.
        </p>

        {incompatible.length === 0 ? (
          <p className="py-4 text-sm text-[var(--ink-soft)]">
            Todos los ejercicios combinan con tu equipo de hoy.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {incompatible.map(({ templateIndex, exercise }) => {
              const currentOverrideId = overrides[templateIndex];
              const currentOverride = currentOverrideId ? exById.get(currentOverrideId) : undefined;
              const suggestions = suggestCompatibleReplacements(
                exercise,
                exercises,
                todayEquipment,
                usedIds,
              ).slice(0, 5);

              return (
                <li key={`${exercise.id}-${templateIndex}`} className="space-y-2.5 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--ink)]">{exercise.name}</p>
                      <p className="text-xs text-[var(--ink-faint)]">
                        Usa {TRAINING_EQUIPMENT_LABELS_ES[exercise.equipment]}
                      </p>
                    </div>
                    {currentOverride && (
                      <button
                        type="button"
                        onClick={() => onSelectOverride(templateIndex, null)}
                        className="shrink-0 cursor-pointer text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      >
                        Restablecer
                      </button>
                    )}
                  </div>

                  {suggestions.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.map((alt) => {
                        const active = currentOverrideId === alt.id;
                        return (
                          <button
                            key={alt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              triggerHaptic('selection');
                              onSelectOverride(templateIndex, active ? null : alt.id);
                            }}
                            className={`min-h-9 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors ${
                              active
                                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                                : 'bg-[var(--bg-inset)] text-[var(--ink)] hover:bg-[var(--bg-canvas)]'
                            }`}
                          >
                            {alt.name}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--ink-faint)]">
                      No hay reemplazos compatibles en tu catálogo todavía.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </TrainingSheet>
  );
}
