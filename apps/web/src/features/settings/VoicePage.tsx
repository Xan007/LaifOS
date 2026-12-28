import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check } from 'lucide-react';
import {
  DEFAULT_VOICE_SETTINGS,
  WORKOUT_VOICE_PROFILES,
  applyWorkoutVoiceProfile,
  packProviderApiKeys,
  resolveAiProviders,
  resolveFishApiKeys,
  resolveProviderApiKeys,
  resolveVoiceProviderOrder,
  resolveWorkoutVoiceProfile,
  type UserSettings,
  type VoiceSettings,
} from '@laifos/core';
import { confirmAction } from '../../components/ui/ConfirmAction';
import { Button } from '../../components/ui/Controls';
import { TrainingDisclosure } from '../../components/ui/TrainingDisclosure';
import { VoiceSelector } from '../../components/ui/VoiceSelector';
import { SPRING_TACTILE } from '../../lib/motion';
import { resolveVoiceWorkerBase, validWorkerBase } from '../../lib/voice-engine/providers';
import { loadWorkoutVoicePrefs, saveWorkoutVoicePrefs } from '../../lib/workout-audio';
import { PrepareVoice } from './PrepareVoice';
import { useVoicePreview } from './useVoicePreview';
import { VoiceSettingsSection } from './VoiceSettingsSection';
import { WorkerCheck } from './WorkerCheck';

interface Props {
  settings: UserSettings;
  onSave: (patch: Partial<UserSettings>) => Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
  onIntegrations: () => void;
}

export function VoicePage({ settings, onSave, onDirtyChange, onIntegrations }: Props) {
  const reduced = useReducedMotion();
  const saved = useMemo(() => ({ ...DEFAULT_VOICE_SETTINGS, ...settings.voice }), [settings.voice]);
  const providers = useMemo(() => resolveAiProviders(settings), [settings]);
  const savedGeminiKeys = useMemo(
    () => resolveProviderApiKeys(providers.gemini?.apiKey, providers.gemini?.apiKeys),
    [providers.gemini?.apiKey, providers.gemini?.apiKeys],
  );
  const [draft, setDraft] = useState<VoiceSettings>();
  const [geminiDraft, setGeminiDraft] = useState<string[]>();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const voice = draft ?? saved;
  const selectedProvider = resolveVoiceProviderOrder(voice)[0] ?? 'device';
  const workerBase = resolveVoiceWorkerBase({ voiceWorkerUrl: voice.workerUrl });
  const geminiKeys = geminiDraft ?? savedGeminiKeys;
  const normalizedGeminiDraft = useMemo(() => resolveProviderApiKeys(undefined, geminiKeys), [geminiKeys]);
  const dirty =
    JSON.stringify(voice) !== JSON.stringify(saved) ||
    JSON.stringify(normalizedGeminiDraft) !== JSON.stringify(savedGeminiKeys);

  const [prefs, setPrefs] = useState(loadWorkoutVoicePrefs);
  const activeProfile = resolveWorkoutVoiceProfile(prefs);
  const hasSelectedProviderKey =
    selectedProvider === 'device' ||
    (selectedProvider === 'fish'
      ? resolveFishApiKeys(voice).length > 0
      : normalizedGeminiDraft.length > 0);
  const previewTarget = hasSelectedProviderKey ? selectedProvider : 'device';
  const preview = useVoicePreview(voice, normalizedGeminiDraft);
  const { renderTestBtn, statusMsg, stopTest } = preview;

  function change(patch: Partial<typeof prefs>) {
    if (patch.mode || patch.volume === 0) stopTest();
    const next = { ...prefs, ...patch };
    saveWorkoutVoicePrefs(next);
    setPrefs(next);
  }

  useEffect(() => {
    onDirtyChange(dirty);
    if (dirty) setMessage('');
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      onDirtyChange(false);
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty, onDirtyChange]);

  async function changeWorker(url: string) {
    if (resolveFishApiKeys(voice).length && resolveVoiceWorkerBase({ voiceWorkerUrl: url }) !== workerBase) {
      if (!(await confirmAction(
        'Para evitar enviar tu clave de Fish a otro servidor se quitará del formulario. El cambio se aplica al guardar.',
        'Cambiar Worker',
      ))) return;
      setDraft({ ...voice, workerUrl: url || undefined, fishApiKey: undefined, fishApiKeys: undefined });
      return;
    }
    setDraft({ ...voice, workerUrl: url || undefined });
  }

  async function save(nextVoice = voice): Promise<boolean> {
    if (!validWorkerBase(workerBase)) {
      setMessage('Revisa la dirección del Worker de Fish Audio.');
      return false;
    }
    setSaving(true);
    try {
      const fishClean = resolveFishApiKeys(nextVoice);
      const geminiChanged = JSON.stringify(normalizedGeminiDraft) !== JSON.stringify(savedGeminiKeys);
      const packedGemini = packProviderApiKeys(normalizedGeminiDraft);
      await onSave({
        voice: {
          ...nextVoice,
          workerUrl: nextVoice.workerUrl?.trim() || undefined,
          fishApiKey: fishClean[0],
          fishApiKeys: fishClean.length > 1 ? fishClean : undefined,
        },
        ...(geminiChanged ? { aiProviders: { ...providers, gemini: { ...providers.gemini, enabled: providers.gemini?.enabled ?? normalizedGeminiDraft.length > 0, apiKey: packedGemini.apiKey, apiKeys: packedGemini.apiKeys } } } : {}),
      });
      setDraft(undefined);
      setGeminiDraft(undefined);
      setMessage('Guardado.');
      return true;
    } catch {
      setMessage('No se pudo guardar. Tus cambios siguen aquí.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 text-sm">
      <section aria-label="Perfil de voz" className="space-y-2">
        <div role="radiogroup" aria-label="Cómo te acompaña la voz" className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {WORKOUT_VOICE_PROFILES.map((profile) => {
            const active = activeProfile === profile.id;
            return (
              <button
                key={profile.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => change(applyWorkoutVoiceProfile(profile.id))}
                className={`relative flex w-full cursor-pointer items-center justify-between gap-4 px-3 py-3.5 text-left transition-colors ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="voice-profile-active"
                    aria-hidden="true"
                    transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                    className="pointer-events-none absolute inset-y-1 inset-x-0 -z-10 rounded-2xl bg-[var(--bg-inset)]"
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

        <div className="space-y-1 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
              {previewTarget === 'device' ? 'Ya funciona sin configurar nada con la voz de tu teléfono o PC.'
                : `Probar voz enviará «Diez segundos. Tres, dos, uno.» a ${previewTarget === 'fish' ? 'Fish Audio' : 'Gemini'}.`}
            </p>
            {renderTestBtn(previewTarget, 'Probar voz', false)}
          </div>
          {statusMsg && (
            <p role="status" className="text-xs text-[var(--ink-soft)]">
              {statusMsg.text}
            </p>
          )}
        </div>
      </section>

      <div className="border-t border-[var(--line)] pt-2">
        <TrainingDisclosure label="Personalizar voz (avanzado)">
          <div className="space-y-5 pt-2">
            <div className="space-y-3">
              <label className="flex min-h-11 items-center gap-3 px-1 text-[13px] text-[var(--ink)]">
                Volumen
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(prefs.volume * 100)}
                  onChange={(event) => change({ volume: Number(event.target.value) / 100 })}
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
                    change={(val) => change({ prepSeconds: Number(val) as 0 | 5 | 10 | 15 })}
                    items={[{ id: '0', label: '0 s' }, { id: '5', label: '5 s' }, { id: '10', label: '10 s' }, { id: '15', label: '15 s' }]}
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-[var(--line)] pt-4">
              <VoiceSettingsSection preview={preview}
                voice={voice}
                geminiApiKeys={geminiKeys}
                savedGeminiCount={savedGeminiKeys.length}
                selectedProvider={selectedProvider}
                onChange={setDraft}
                onChangeGeminiApiKeys={keys => { stopTest(); setGeminiDraft(keys); }}
                onIntegrations={onIntegrations}
              />
            </div>

            {selectedProvider === 'fish' && (
              <div className="space-y-2 border-t border-[var(--line)] pt-4">
                <p className="text-xs text-[var(--ink-soft)]">
                  El servidor recibe tu clave y las frases.
                </p>
                <label className="block text-xs text-[var(--ink)]">
                  Worker personalizado
                  <input
                    type="url"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={512}
                    className="mt-1 min-h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 text-sm"
                    placeholder="Predeterminado de LaifOS"
                    value={voice.workerUrl ?? ''}
                    onChange={(e) => void changeWorker(e.target.value)}
                  />
                </label>
                {validWorkerBase(workerBase) ? (
                  <WorkerCheck base={workerBase} />
                ) : (
                  <p role="status" className="py-1 text-xs text-[var(--ink-soft)]">
                    Usa una dirección HTTPS sin rutas ni parámetros.
                  </p>
                )}
              </div>
            )}

            <div className="border-t border-[var(--line)] pt-4">
              <PrepareVoice
                voice={voice}
                geminiApiKeys={normalizedGeminiDraft}
                prefs={prefs}
                selectedProvider={selectedProvider}
                workerBase={workerBase}
                onBeforePrepare={dirty ? save : undefined}
              />
            </div>
          </div>
        </TrainingDisclosure>
      </div>

      {(dirty || message) && (
        <div className="sticky bottom-0 flex items-center justify-between gap-3 bg-[var(--bg-canvas)] py-3">
          <span role="status" className="text-xs text-[var(--ink-soft)]">{message}</span>
          {dirty && (
            <Button type="button" variant="primary" disabled={saving} onClick={() => void save()}>
              {saving ? 'Guardando…' : 'Guardar'}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
