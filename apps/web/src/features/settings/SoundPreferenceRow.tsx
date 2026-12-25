import { useSyncExternalStore } from 'react';
import {
  isSoundEnabled,
  playCheckSoft,
  setSoundEnabled,
  subscribeSoundEnabled,
  triggerHaptic,
} from '../../lib/sound-haptics';
import { PreferenceSwitch } from './PreferenceSwitch';

export function SoundPreferenceRow() {
  const enabled = useSyncExternalStore(subscribeSoundEnabled, isSoundEnabled, () => false);

  const toggle = () => {
    const next = !enabled;
    setSoundEnabled(next);
    triggerHaptic('light');
    if (next) playCheckSoft();
  };

  return (
    <section aria-label="Experiencia" className="space-y-1 border-b border-[var(--line)] pb-6">
      <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">
        Experiencia
      </h2>
      <p className="text-xs text-[var(--ink-soft)]">
        Micro-sonidos orgánicos y respuesta táctil discreta al plantar hojas o marcar pasos.
      </p>
      <div className="pt-2">
        <PreferenceSwitch
          label="Sonidos sutiles de interfaz"
          on={enabled}
          toggle={toggle}
        />
      </div>
    </section>
  );
}
