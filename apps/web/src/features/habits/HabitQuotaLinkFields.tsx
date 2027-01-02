import type { HabitTrainingLink, WorkoutTemplate } from '@laifos/core';
import { Chip, SegmentedControl } from '../../components/ui/Controls';

const WEEKLY_TARGETS: readonly { value: number | null; label: string }[] = [
  { value: null, label: 'Libre' },
  { value: 3, label: '3 días/sem' },
  { value: 4, label: '4 días/sem' },
  { value: 5, label: '5 días/sem' },
  { value: 7, label: 'Todos los días' },
];

type LinkMode = 'none' | 'any' | 'routine' | 'cardio';

const LINK_MODES: readonly { id: LinkMode; label: string }[] = [
  { id: 'none', label: 'Sin vínculo' },
  { id: 'any', label: 'Cualquier entreno' },
  { id: 'routine', label: 'Rutina específica' },
  { id: 'cardio', label: 'Cuerda o cardio' },
];

interface Props {
  weeklyTarget: number | null;
  onChangeTarget: (next: number | null) => void;
  linkedTraining: HabitTrainingLink | null;
  onChangeLink: (next: HabitTrainingLink | null) => void;
  trainingTemplates?: readonly WorkoutTemplate[];
}

export function HabitQuotaLinkFields({
  weeklyTarget,
  onChangeTarget,
  linkedTraining,
  onChangeLink,
  trainingTemplates = [],
}: Props) {
  const mode: LinkMode = linkedTraining?.mode ?? 'none';

  // Deduplicate routines by family so each logical routine appears once as a clean pill.
  const uniqueTemplates = trainingTemplates.filter((tpl, idx, list) => {
    const family = tpl.familyId ?? tpl.id;
    return list.findIndex((item) => (item.familyId ?? item.id) === family) === idx;
  });

  const handleModeChange = (nextMode: LinkMode) => {
    if (nextMode === 'none') return onChangeLink(null);
    if (nextMode === 'any') return onChangeLink({ mode: 'any' });
    if (nextMode === 'cardio') return onChangeLink({ mode: 'cardio' });
    const first = uniqueTemplates[0];
    onChangeLink(
      first
        ? { mode: 'routine', templateId: first.id, familyId: first.familyId ?? first.id }
        : { mode: 'routine' },
    );
  };

  return (
    <div className="space-y-4 border-y border-[var(--line)] py-3">
      <div className="space-y-2">
        <p className="text-xs font-medium text-[var(--ink)]">Meta semanal</p>
        <SegmentedControl aria-label="Meta semanal" className="flex flex-wrap gap-1.5">
          {WEEKLY_TARGETS.map((opt) => (
            <Chip
              key={opt.label}
              type="button"
              variant="choice"
              aria-pressed={weeklyTarget === opt.value}
              onClick={() => onChangeTarget(opt.value)}
            >
              {opt.label}
            </Chip>
          ))}
        </SegmentedControl>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-[var(--ink)]">Conectar con Entreno</p>
        <SegmentedControl aria-label="Conectar con Entreno" className="flex flex-wrap gap-1.5">
          {LINK_MODES.map((opt) => (
            <Chip
              key={opt.id}
              type="button"
              variant="choice"
              aria-pressed={mode === opt.id}
              onClick={() => handleModeChange(opt.id)}
            >
              {opt.label}
            </Chip>
          ))}
        </SegmentedControl>

        {mode === 'routine' && (
          uniqueTemplates.length > 0 ? (
            <SegmentedControl aria-label="Elegir rutina" className="flex flex-wrap gap-1.5 pt-1">
              {uniqueTemplates.map((tpl) => {
                const family = tpl.familyId ?? tpl.id;
                const selected =
                  linkedTraining?.templateId === tpl.id ||
                  (Boolean(linkedTraining?.familyId) && linkedTraining?.familyId === family);
                return (
                  <Chip
                    key={tpl.id}
                    type="button"
                    variant="choice"
                    aria-pressed={selected}
                    onClick={() =>
                      onChangeLink({ mode: 'routine', templateId: tpl.id, familyId: family })
                    }
                  >
                    {tpl.name}
                  </Chip>
                );
              })}
            </SegmentedControl>
          ) : (
            <p className="text-xs text-[var(--ink-soft)]">
              Crea una rutina en Entreno para elegirla aquí.
            </p>
          )
        )}
      </div>
    </div>
  );
}
