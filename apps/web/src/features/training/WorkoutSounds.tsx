import { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { WORKOUT_SOUND_THEMES, type WorkoutSoundTheme, type WorkoutVoicePrefs } from '@laifos/core';
import { Choice } from '../../components/ui/Choice';
import { TrainingDisclosure } from '../../components/ui/TrainingDisclosure';
import { playWorkoutSound, stopWorkoutSounds, type WorkoutSound } from '../../lib/workout-audio';

const names = { beep: 'Pitido', bell: 'Campana', whistle: 'Silbato' };
const signals = WORKOUT_SOUND_THEMES.map(value => ({ value, label: names[value] }));
const events: { value: WorkoutSound; label: string }[] = [
  { value: 'start', label: 'Inicio' }, { value: 'rest', label: 'Descanso' },
  { value: 'done', label: 'Final' }, { value: 'prep', label: 'Preparación' },
  { value: 'middle', label: 'Mitad' }, { value: 'warning', label: '10 segundos' },
  { value: 'count', label: 'Cuenta atrás' }, { value: 'confirm', label: 'Confirmación' },
];

export function WorkoutSounds({ prefs, change, compact = false }: {
  prefs: WorkoutVoicePrefs;
  change: (patch: Partial<WorkoutVoicePrefs>) => void;
  compact?: boolean;
}) {
  const [error, setError] = useState('');
  const [event, setEvent] = useState<WorkoutSound>('start');
  const tones = prefs.mode === 'beeps' || prefs.countdownBeeps;
  useEffect(() => () => stopWorkoutSounds(true), [prefs.volume, prefs.mode]);
  async function listen(sound: WorkoutSound, patch: Partial<WorkoutVoicePrefs> = {}) {
    const played = await playWorkoutSound(sound, 1, { ...prefs, ...patch });
    setError(played ? '' : prefs.volume ? 'Audio no disponible.' : 'Sube el volumen.');
  }
  function preview(label: string, play: () => void) {
    return (
      <button type="button" aria-label={'Escuchar ' + label} onClick={play}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-[var(--accent)] hover:bg-[var(--bg-inset)]">
        <Play size={16} aria-hidden />
      </button>
    );
  }
  return (
    <div className="space-y-1 text-[13px]">
      {tones && <div className="flex items-center gap-1">
        <span className="mr-auto pl-2">Señal</span>
        <Choice<WorkoutSoundTheme> label="Señal" value={prefs.soundTheme} items={signals}
          change={soundTheme => {
            change({ soundTheme });
            void listen('start', { soundTheme, soundOverrides: {} });
          }} />
        {preview('señal', () => void listen('start', { soundOverrides: {} }))}
      </div>}
      {!prefs.minimal && <div className="flex items-center gap-1">
        <span className="mr-auto pl-2">Tic-tac</span>
        <Choice<'off' | 'clock' | 'stopwatch'> label="Tic-tac" value={prefs.tickMode === 'off' ? 'off' : prefs.tickSound}
          items={[{ value: 'off', label: 'Apagado' }, { value: 'clock', label: 'Reloj' }, { value: 'stopwatch', label: 'Cronómetro' }]}
          change={tickSound => {
            if (tickSound === 'off') {
              stopWorkoutSounds(true);
              change({ tickMode: 'off' });
              return;
            }
            change({ tickSound, tickMode: prefs.tickMode === 'off' ? 'always' : prefs.tickMode });
            void listen('tick', { tickSound });
          }} />
        {preview('tic-tac', () => void listen('tick'))}
      </div>}
      {!compact && tones && !prefs.minimal && (
        <TrainingDisclosure label="Personalizar señales">
          <div className="flex flex-wrap items-center gap-1">
            <Choice<WorkoutSound> label="Aviso" items={events} value={event} change={setEvent} />
            <Choice<WorkoutSoundTheme | 'default'> label="Sonido del aviso" value={prefs.soundOverrides[event] ?? 'default'}
              items={[{ value: 'default', label: 'Por defecto' }, ...signals]}
              change={value => {
                const soundOverrides = { ...prefs.soundOverrides };
                if (value === 'default') delete soundOverrides[event];
                else soundOverrides[event] = value;
                change({ soundOverrides });
                void listen(event, { soundOverrides });
              }} />
            {preview('aviso', () => void listen(event))}
          </div>
        </TrainingDisclosure>
      )}
      {error && <p role="status" className="px-2 text-xs text-[var(--ink-soft)]">{error}</p>}
    </div>
  );
}
