import { ProviderInfo } from '../../components/ui/ProviderInfo';
import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  DEFAULT_VOICE_SETTINGS,
  packProviderApiKeys,
  resolveAiProviders,
  resolveFishApiKeys,
  resolveProviderApiKeys,
  resolveVoiceProviderOrder,
  type TtsProvider,
  type UserSettings,
  type VoiceSettings,
} from '@laifos/core';
import { confirmAction } from '../../components/ui/ConfirmAction';
import { Button } from '../../components/ui/Controls';
import { TrainingDisclosure } from '../../components/ui/TrainingDisclosure';
import { SPRING_TACTILE } from '../../lib/motion';
import {
  loadCookVoicePrefs,
  saveCookVoicePrefs,
  type CookVoicePrefs,
} from '../../lib/voice-engine/cook-voice-prefs';
import { resolveVoiceWorkerBase, validWorkerBase } from '../../lib/voice-engine/providers';
import { loadWorkoutVoicePrefs, saveWorkoutVoicePrefs } from '../../lib/workout-audio';
import { CookVoiceSettingsSection } from './CookVoiceSettingsSection';
import { useVoicePreview } from './useVoicePreview';
import { VoiceSettingsSection } from './VoiceSettingsSection';
import { VoiceVolumeCompare } from './VoiceVolumeCompare';
import { WorkerCheck } from './WorkerCheck';
import { WorkoutVoiceSettingsSection } from './WorkoutVoiceSettingsSection';

interface Props {
  settings: UserSettings;
  onSave: (patch: Partial<UserSettings>) => Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
  onIntegrations: () => void;
}

const VOICE_MODULES = [
  { id: 'training', label: 'Entreno' },
  { id: 'cook', label: 'Cocina' },
] as const;

type VoiceModuleId = (typeof VOICE_MODULES)[number]['id'];

const PROVIDER_LABELS: Record<TtsProvider, string> = {
  fish: 'Fish Audio',
  gemini: 'Gemini',
  device: 'Voz del sistema',
};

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
  const [activeModule, setActiveModule] = useState<VoiceModuleId>('training');

  const voice = draft ?? saved;
  const order = resolveVoiceProviderOrder(voice);
  const selectedProvider = order[0] ?? 'device';
  const workerBase = resolveVoiceWorkerBase({ voiceWorkerUrl: voice.workerUrl });
  const geminiKeys = geminiDraft ?? savedGeminiKeys;
  const normalizedGeminiDraft = useMemo(() => resolveProviderApiKeys(undefined, geminiKeys), [geminiKeys]);
  const dirty =
    JSON.stringify(voice) !== JSON.stringify(saved) ||
    JSON.stringify(normalizedGeminiDraft) !== JSON.stringify(savedGeminiKeys);

  const [workoutPrefs, setWorkoutPrefs] = useState(loadWorkoutVoicePrefs);
  const [cookPrefs, setCookPrefs] = useState(loadCookVoicePrefs);

  const hasSelectedProviderKey =
    selectedProvider === 'device' ||
    (selectedProvider === 'fish'
      ? resolveFishApiKeys(voice).length > 0
      : normalizedGeminiDraft.length > 0);
  const previewTarget = hasSelectedProviderKey ? selectedProvider : 'device';
  const preview = useVoicePreview(voice, normalizedGeminiDraft);
  const { renderTestBtn, statusMsg, stopTest } = preview;

  function changeWorkoutPrefs(patch: Partial<typeof workoutPrefs>) {
    if (patch.mode || patch.volume === 0) stopTest();
    const next = { ...workoutPrefs, ...patch };
    saveWorkoutVoicePrefs(next);
    setWorkoutPrefs(next);
  }

  function changeCookPrefs(patch: Partial<CookVoicePrefs>) {
    if (patch.enabled === false || patch.volume === 0) stopTest();
    const next = { ...cookPrefs, ...patch };
    saveCookVoicePrefs(next);
    setCookPrefs(next);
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
        ...(geminiChanged
          ? {
              aiProviders: {
                ...providers,
                gemini: {
                  ...providers.gemini,
                  enabled: providers.gemini?.enabled ?? normalizedGeminiDraft.length > 0,
                  apiKey: packedGemini.apiKey,
                  apiKeys: packedGemini.apiKeys,
                },
              },
            }
          : {}),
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

  const orderSummary =
    previewTarget === 'device'
      ? 'Voz del sistema'
      : order.map((p) => PROVIDER_LABELS[p]).join(' → ');

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 text-sm">
      <section aria-label="Motor de voz" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">Motor de voz</h2>
            <ProviderInfo voice route={orderSummary} />
          </div>
          {renderTestBtn(previewTarget, 'Probar voz', false)}
        </div>
        {statusMsg && (
          <p role="status" className="text-xs text-[var(--ink-soft)]">
            {statusMsg.text}
          </p>
        )}

        <TrainingDisclosure label="Proveedores y voz">
            <div className="space-y-5 pt-2">
              <VoiceSettingsSection
                preview={preview}
                voice={voice}
                geminiApiKeys={geminiKeys}
                savedGeminiCount={savedGeminiKeys.length}
                selectedProvider={selectedProvider}
                onChange={setDraft}
                onChangeGeminiApiKeys={(keys) => {
                  stopTest();
                  setGeminiDraft(keys);
                }}
                onIntegrations={onIntegrations}
              />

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
            </div>
          </TrainingDisclosure>

        <TrainingDisclosure label="Comparar volumen por proveedor">
          <VoiceVolumeCompare
            voice={voice}
            hasFish={resolveFishApiKeys(voice).length > 0}
            hasGemini={normalizedGeminiDraft.length > 0}
            preview={preview}
            onChange={setDraft}
          />
        </TrainingDisclosure>
      </section>

      <section aria-label="Por módulo" className="space-y-3 pt-2">
        <div
          role="tablist"
          aria-label="Módulos con voz"
          className="flex items-center gap-5 border-b border-[var(--line)]"
        >
          {VOICE_MODULES.map((mod) => {
            const active = activeModule === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveModule(mod.id)}
                className={`relative cursor-pointer pb-2.5 text-sm font-medium transition-colors ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                }`}
              >
                {mod.label}
                {active && (
                  <motion.span
                    layoutId="voice-module-underline"
                    aria-hidden="true"
                    transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                    className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-[var(--accent)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div role="tabpanel">
          {activeModule === 'training' ? (
            <WorkoutVoiceSettingsSection
              voice={voice}
              geminiApiKeys={normalizedGeminiDraft}
              selectedProvider={selectedProvider}
              workerBase={workerBase}
              prefs={workoutPrefs}
              onChangePrefs={changeWorkoutPrefs}
              onBeforePrepare={dirty ? save : undefined}
            />
          ) : (
            <CookVoiceSettingsSection
              prefs={cookPrefs}
              onChangePrefs={changeCookPrefs}
            />
          )}
        </div>
      </section>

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
