import type { WorkoutVoicePrefs } from '@laifos/core';
import { VoiceSelector } from '../../components/ui/VoiceSelector';

export function CountdownChoice({ prefs, change }: {
  prefs: WorkoutVoicePrefs;
  change: (patch: Partial<WorkoutVoicePrefs>) => void;
}) {
  if (prefs.mode === 'muted' || prefs.minimal) return null;
  return (
    <div className="space-y-1 px-1">
      <p className="text-[13px]">Cuenta atrás</p>
      <VoiceSelector<WorkoutVoicePrefs['countdown']>
        label="Cuenta atrás" value={prefs.countdown}
        change={countdown => change({ countdown })}
        items={[{ id: 'off', label: 'Sin cuenta' }, { id: '3', label: '3 s' }, { id: '5', label: '5 s' }]}
      />
      {prefs.mode === 'voice' && (
        <label className="flex min-h-11 items-center gap-2 text-[13px]">
          <input type="checkbox" checked={prefs.cheers} onChange={e => change({ cheers: e.target.checked })} />
          Frases guardadas durante el ejercicio
        </label>
      )}
    </div>
  );
}
