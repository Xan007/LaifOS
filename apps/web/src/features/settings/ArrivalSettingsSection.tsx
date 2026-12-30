import { useState } from 'react';
import { Check } from 'lucide-react';
import type { ArrivalFrequency, ArrivalSettings, UserSettings } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { PreferenceSwitch } from './PreferenceSwitch';

const FREQUENCY_OPTIONS: readonly { value: ArrivalFrequency; label: string; hint: string }[] = [
  {
    value: 'slot',
    label: 'Por tramo del día',
    hint: 'Te recibe una vez en la mañana y otra en la tarde-noche.',
  },
  {
    value: 'daily',
    label: 'Una vez al día',
    hint: 'Solo la primera vez que abres LaifOS cada día.',
  },
  {
    value: 'manual',
    label: 'Solo manual',
    hint: 'No aparece al entrar; puedes abrirlo cuando quieras desde Hoy o una entidad.',
  },
];

export function ArrivalSettingsSection({
  arrival,
  hasConfiguredModel,
  onSave,
}: {
  arrival?: ArrivalSettings;
  hasConfiguredModel: boolean;
  onSave: (patch: Partial<UserSettings>) => Promise<void>;
}) {
  const frequency: ArrivalFrequency = arrival?.frequency ?? 'slot';
  const aiEnrich = arrival?.aiEnrich !== false;
  const [saving, setSaving] = useState(false);

  async function update(next: ArrivalSettings) {
    if (saving) return;
    setSaving(true);
    try {
      await onSave({ arrival: next });
    } finally {
      setSaving(false);
    }
  }

  const activeHint = FREQUENCY_OPTIONS.find((opt) => opt.value === frequency)?.hint;

  return (
    <section className="space-y-4 border-b border-[var(--line)] pb-8">
      <div className="space-y-1">
        <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">
          Guía de bienvenida
        </h2>
        <p className="text-xs text-[var(--ink-soft)]">
          Elige una acción y empieza con un toque. Puedes saltarte la guía cuando quieras.
        </p>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-xs font-medium text-[var(--ink-soft)]">Cuándo aparece</legend>
        <div className="flex flex-wrap gap-2">
          {FREQUENCY_OPTIONS.map((opt) => {
            const active = frequency === opt.value;
            return (
              <Button
                key={opt.value}
                type="button"
                variant="quiet"
                disabled={saving}
                aria-pressed={active}
                onClick={() => void update({ frequency: opt.value, aiEnrich })}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 py-2 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--ink)]"
              >
                {active && <Check size={14} aria-hidden="true" />}
                {opt.label}
              </Button>
            );
          })}
        </div>
        {activeHint && <p className="text-xs text-[var(--ink-soft)]">{activeHint}</p>}
      </fieldset>

      <div className="space-y-1.5 pt-1">
        <PreferenceSwitch
          label="Pedir ayuda a la IA para elegir"
          on={aiEnrich}
          toggle={() => void update({ frequency, aiEnrich: !aiEnrich })}
        />
        <p className="text-xs text-[var(--ink-soft)]">
          {hasConfiguredModel
            ? 'Verás las opciones y lo que escribas antes de confirmar el envío. Los títulos de tus pendientes y hábitos se quedan aquí.'
            : 'Configura un modelo en Integraciones para pedir sugerencias. Sin IA sigue funcionando al instante en local.'}
        </p>
      </div>
    </section>
  );
}
