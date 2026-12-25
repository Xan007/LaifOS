import {
  SELECTABLE_TODAY_EQUIPMENT,
  TODAY_EQUIPMENT_PRESETS,
  TRAINING_EQUIPMENT_LABELS_ES,
  type TodayEquipmentSelection,
  type TrainingEquipment,
} from '@laifos/core';
import { TrainingSheet } from './TrainingSheet';
import { Button } from '../../components/ui/Controls';
import { triggerHaptic } from '../../lib/sound-haptics';

function isPresetActive(
  preset: TodayEquipmentSelection,
  current: TodayEquipmentSelection,
): boolean {
  if (preset === null || current === null) return preset === current;
  if (preset.length !== current.length) return false;
  const set = new Set(current);
  return preset.every((eq) => set.has(eq));
}

export function TodayEquipmentSheet({
  value,
  onChange,
  onClose,
}: {
  value: TodayEquipmentSelection;
  onChange: (next: TodayEquipmentSelection) => void;
  onClose: () => void;
}) {
  const toggleEquipment = (eq: TrainingEquipment) => {
    triggerHaptic('selection');
    if (eq === 'none') {
      const current = value ?? [];
      if (value === null || !current.includes('none')) onChange(['none']);
      else if (current.length === 1) onChange(null);
      else onChange(current.filter((item) => item !== 'none'));
      return;
    }
    const base = value === null ? ['none' as TrainingEquipment] : [...value];
    const has = base.includes(eq);
    const next = has ? base.filter((item) => item !== eq) : [...base, eq];
    onChange(next.length ? next : ['none']);
  };

  return (
    <TrainingSheet
      title="Equipo de hoy"
      close={onClose}
      size="sm"
      footer={
        <div className="flex justify-end">
          <Button type="button" variant="primary" onClick={onClose}>
            Listo
          </Button>
        </div>
      }
    >
      <div className="training-scope space-y-5">
        <div className="space-y-2">
          <p className="text-xs text-[var(--ink-faint)]">Atajos rápidos</p>
          <div className="flex flex-wrap gap-2">
            {TODAY_EQUIPMENT_PRESETS.map((preset) => {
              const active = isPresetActive(preset.equipment, value);
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    triggerHaptic('selection');
                    onChange(preset.equipment);
                  }}
                  className={`min-h-10 cursor-pointer rounded-full px-3.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'bg-[var(--bg-inset)] text-[var(--ink)] hover:bg-[var(--bg-canvas)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 border-t border-[var(--line)] pt-4">
          <p className="text-xs text-[var(--ink-faint)]">Selecciona lo que tienes disponible</p>
          <div className="flex flex-wrap gap-2">
            {SELECTABLE_TODAY_EQUIPMENT.map((eq) => {
              const active = value === null ? true : value.includes(eq);
              return (
                <button
                  key={eq}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleEquipment(eq)}
                  className={`min-h-10 cursor-pointer rounded-2xl px-3.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[var(--ink)] text-[var(--bg-canvas)]'
                      : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  {TRAINING_EQUIPMENT_LABELS_ES[eq]}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </TrainingSheet>
  );
}
