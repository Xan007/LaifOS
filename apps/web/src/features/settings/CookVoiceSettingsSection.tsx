import { motion, useReducedMotion } from 'motion/react';
import { SPRING_TACTILE } from '../../lib/motion';
import type { CookVoicePrefs } from '../../lib/voice-engine/cook-voice-prefs';

interface Props {
  prefs: CookVoicePrefs;
  onChangePrefs: (patch: Partial<CookVoicePrefs>) => void;
}

function VoiceSwitchRow({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  const reduced = useReducedMotion();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 px-1 py-2.5 text-left"
    >
      <span className="min-w-0 text-[13px] font-medium text-[var(--ink)]">{label}</span>
      <span
        aria-hidden="true"
        className={`w-10 shrink-0 rounded-full p-0.5 transition-colors ${
          checked
            ? 'bg-[var(--accent)]'
            : 'border border-[var(--line)] bg-[var(--bg-inset)]'
        }`}
      >
        <motion.span
          initial={false}
          animate={{ x: checked ? 16 : 0 }}
          transition={reduced ? { duration: 0 } : SPRING_TACTILE}
          className={`block size-5 rounded-full ${
            checked ? 'bg-[var(--accent-ink)]' : 'bg-[var(--ink-soft)]'
          }`}
        />
      </span>
    </button>
  );
}

export function CookVoiceSettingsSection({ prefs, onChangePrefs }: Props) {
  return (
    <div className="space-y-3">
      <div className="divide-y divide-[var(--line)]">
        <VoiceSwitchRow
          label="Voz en cocina"
          checked={prefs.enabled}
          onToggle={() => onChangePrefs({ enabled: !prefs.enabled })}
        />
        {prefs.enabled && (
          <>
            <VoiceSwitchRow
              label="Leer pasos al avanzar"
              checked={prefs.narrateSteps}
              onToggle={() => onChangePrefs({ narrateSteps: !prefs.narrateSteps })}
            />
            <VoiceSwitchRow
              label="Avisar temporizadores"
              checked={prefs.timerAlerts}
              onToggle={() => onChangePrefs({ timerAlerts: !prefs.timerAlerts })}
            />
          </>
        )}
      </div>

      {prefs.enabled && (
        <label className="flex min-h-11 items-center gap-3 px-1 text-[13px] text-[var(--ink)]">
          Volumen
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(prefs.volume * 100)}
            onChange={(event) => onChangePrefs({ volume: Number(event.target.value) / 100 })}
            className="min-w-0 flex-1 cursor-pointer accent-[var(--accent)]"
          />
          <span className="w-10 text-right tabular-nums text-[var(--ink-soft)]">
            {Math.round(prefs.volume * 100)}%
          </span>
        </label>
      )}
    </div>
  );
}
