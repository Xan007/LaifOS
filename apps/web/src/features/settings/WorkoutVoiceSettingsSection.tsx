import { CountdownChoice } from '../training/CountdownChoice';
import { motion, useReducedMotion } from 'motion/react';
import { Check } from 'lucide-react';
import {
  WORKOUT_VOICE_PROFILES,
  applyWorkoutVoiceProfile,
  resolveWorkoutVoiceProfile,
  type TtsProvider,
  type VoiceSettings,
  type WorkoutVoicePrefs,
} from '@laifos/core';
import { VoiceSelector } from '../../components/ui/VoiceSelector';
import { SPRING_TACTILE } from '../../lib/motion';
import { PrepareVoice } from './PrepareVoice';

interface Props {
  voice: VoiceSettings;
  geminiApiKeys: readonly string[];
  selectedProvider: TtsProvider;
  workerBase: string;
  prefs: WorkoutVoicePrefs;
  onChangePrefs: (patch: Partial<WorkoutVoicePrefs>) => void;
  onBeforePrepare?: () => Promise<boolean>;
}

export function WorkoutVoiceSettingsSection({
  voice,
  geminiApiKeys,
  selectedProvider,
  workerBase,
  prefs,
  onChangePrefs,
  onBeforePrepare,
}: Props) {
  const reduced = useReducedMotion();
  const activeProfile = resolveWorkoutVoiceProfile(prefs);

  return (
    <div className="space-y-4">
      <div
        role="radiogroup"
        aria-label="Cómo te acompaña la voz en entreno"
        className="divide-y divide-[var(--line)] border-b border-[var(--line)]"
      >
        {WORKOUT_VOICE_PROFILES.map((profile) => {
          const active = activeProfile === profile.id;
          return (
            <button
              key={profile.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChangePrefs(applyWorkoutVoiceProfile(profile.id))}
              className={`relative flex w-full cursor-pointer items-center justify-between gap-4 px-3 py-3.5 text-left transition-colors ${
                active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="voice-profile-active"
                  aria-hidden="true"
                  transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                  className="pointer-events-none absolute inset-x-0 inset-y-1 -z-10 rounded-2xl bg-[var(--bg-inset)]"
                />
              )}
              <div className="min-w-0 space-y-0.5">
                <span className="block text-sm font-semibold text-[var(--ink)]">
                  {profile.label}
                </span>
                <span className="block text-xs leading-relaxed text-[var(--ink-soft)]">
                  {profile.description}
                </span>
              </div>
              <span
                aria-hidden="true"
                className={`grid size-6 shrink-0 place-items-center rounded-full border transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-[var(--line)] bg-transparent text-transparent'
                }`}
              >
                <Check size={13} strokeWidth={2.75} />
              </span>
            </button>
          );
        })}
      </div>

      {activeProfile !== 'silent' && (
        <>
          <div className="space-y-3">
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

            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-[13px] text-[var(--ink)]">Preparación</span>
              <div className="w-full sm:w-72">
                <VoiceSelector<string>
                  label="Preparación"
                  value={String(prefs.prepSeconds)}
                  change={(val) => onChangePrefs({ prepSeconds: Number(val) as 0 | 5 | 10 | 15 })}
                  items={[
                    { id: '0', label: '0 s' },
                    { id: '5', label: '5 s' },
                    { id: '10', label: '10 s' },
                    { id: '15', label: '15 s' },
                  ]}
                />
              </div>
            </div>
          </div>

          <CountdownChoice prefs={prefs} change={onChangePrefs} />
          <PrepareVoice
            voice={voice}
            geminiApiKeys={geminiApiKeys}
            selectedProvider={selectedProvider}
            workerBase={workerBase}
            prefs={prefs}
            onBeforePrepare={onBeforePrepare}
          />
        </>
      )}
    </div>
  );
}
