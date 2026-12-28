import { AssistantPolicy } from './AssistantPolicy';
import { useRef, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  packProviderApiKeys,
  resolveAiProviders,
  resolveProviderApiKeys,
  type AiFallbackEntry,
  type AiProviderConfig,
  type AiProviderId,
  type UserSettings,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { AiModelsSection } from './AiModelsSection';
import { GeminiMcpSection } from './GeminiMcpSection';
import { SecretField } from './SecretField';

export function IntegrationsSection({
  settings,
  onSave,
  onDirtyChange,
}: {
  settings: UserSettings;
  onSave: (patch: Partial<UserSettings>) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [aiProviders, setAiProviders] = useState<Partial<Record<AiProviderId, AiProviderConfig>>>(() =>
    resolveAiProviders(settings),
  );
  const [aiFallbackChain, setAiFallbackChain] = useState<AiFallbackEntry[]>(settings.aiFallbackChain ?? []);
  const [klipy, setKlipy] = useState(settings.apiKeys.klipy ?? '');
  const [unsplash, setUnsplash] = useState(settings.apiKeys.unsplash ?? '');
  const [jsonProtocol, setJsonProtocol] = useState(!!settings.assistant?.jsonProtocol);
  const [assistantName, setAssistantName] = useState(settings.assistantName);
  const [assistantTone, setAssistantTone] = useState(settings.assistantTone);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isDirtyRef.current) return;
    setAiProviders(resolveAiProviders(settings));
    setAiFallbackChain(settings.aiFallbackChain ?? []);
    setKlipy(settings.apiKeys.klipy ?? '');
    setUnsplash(settings.apiKeys.unsplash ?? '');
    setJsonProtocol(!!settings.assistant?.jsonProtocol);
    setAssistantName(settings.assistantName);
    setAssistantTone(settings.assistantTone);
  }, [settings]);

  const savedSnapshot = useMemo(
    () =>
      JSON.stringify({
        aiProviders: resolveAiProviders(settings),
        aiFallbackChain: settings.aiFallbackChain ?? [],
        klipy: settings.apiKeys.klipy ?? '',
        unsplash: settings.apiKeys.unsplash ?? '',
        jsonProtocol: !!settings.assistant?.jsonProtocol,
        assistantName: settings.assistantName,
        assistantTone: settings.assistantTone,
      }),
    [settings],
  );

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        aiProviders,
        aiFallbackChain,
        klipy,
        unsplash,
        jsonProtocol,
        assistantName,
        assistantTone,
      }),
    [aiProviders, aiFallbackChain, klipy, unsplash, jsonProtocol, assistantName, assistantTone],
  );

  const isDirty = currentSnapshot !== savedSnapshot;
  const isDirtyRef = useRef(false);
  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
    return () => onDirtyChange?.(false);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  async function persist(patch: Partial<UserSettings>) {
    setSaving(true);
    try {
      await onSave(patch);
    } finally {
      setSaving(false);
    }
  }
  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const cleanedProviders: Partial<Record<AiProviderId, AiProviderConfig>> = {};
    for (const [key, cfg] of Object.entries(aiProviders)) {
      if (!cfg) continue;
      const packed = packProviderApiKeys(resolveProviderApiKeys(cfg.apiKey, cfg.apiKeys));
      cleanedProviders[key as AiProviderId] = {
        enabled: cfg.enabled,
        apiKey: packed.apiKey,
        ...(packed.apiKeys ? { apiKeys: packed.apiKeys } : {}),
        baseUrl: cfg.baseUrl?.trim() || undefined,
        ...(cfg.label?.trim() ? { label: cfg.label.trim() } : {}),
        ...(cfg.defaultModel?.trim() ? { defaultModel: cfg.defaultModel.trim() } : {}),
        ...(cfg.useProxy !== undefined ? { useProxy: cfg.useProxy } : {}),
      };
    }

    setSaveError('');
    try {
      isDirtyRef.current = false;
      await persist({
        assistant: { agentPolicy: settings.assistant?.agentPolicy ?? 'auto_safe', jsonProtocol },
        assistantName: assistantName.trim() || 'LaifOS',
        assistantTone: assistantTone.trim() || 'calmo y directo',
        aiProviders: cleanedProviders,
        aiFallbackChain,
        apiKeys: {
          klipy: klipy.trim() || undefined,
          unsplash: unsplash.trim() || undefined,
        },
      });
    } catch {
      isDirtyRef.current = true;
      setSaveError('No se pudo guardar. Tus cambios siguen aquí.');
      return;
    }
    setSavedNotice('Guardado cifrado en tu bóveda.');
    window.setTimeout(() => setSavedNotice(null), 2600);
  };

  return (
    <div className="space-y-8">
    <form onSubmit={handleSave} className="space-y-8">
      <AiModelsSection
        providers={aiProviders}
        chain={aiFallbackChain}
        onChangeProviders={setAiProviders}
        onChangeChain={setAiFallbackChain}
      />

      <div className="space-y-4 border-t border-[var(--line)] pt-8">
        <div className="space-y-1">
          <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">Medios</h2>
          <p className="text-xs text-[var(--ink-soft)]">
            Klipy y Unsplash ya traen una clave por defecto lista para usar. Si quieres usar la tuya, pégala aquí.
          </p>
        </div>

        <SecretField
          id="key-klipy"
          label="Klipy (GIFs y stickers)"
          value={klipy}
          onChange={setKlipy}
          placeholder="Usando clave por defecto (opcional)"
        />
        <SecretField
          id="key-unsplash"
          label="Unsplash (portadas del Diario)"
          value={unsplash}
          onChange={setUnsplash}
          placeholder="Usando clave por defecto (opcional)"
        />
      </div>

      <div className="space-y-4 border-t border-[var(--line)] pt-8">
        <div className="space-y-1">
          <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">Asistente</h2>
          <p className="text-xs text-[var(--ink-soft)]">
            Nombre visible y tono preferido para cuando pidas una opinión o hables en el Chat.
          </p>
        </div>

        <AssistantPolicy assistant={settings.assistant} onSave={persist} saving={saving} />
        <Button
          variant="quiet"
          type="button"
          aria-pressed={!!jsonProtocol}
          onClick={() => setJsonProtocol(!jsonProtocol)}
        >
          Protocolo JSON para Ollama y compatibles {jsonProtocol ? 'activo' : 'inactivo'}
        </Button>

        <div className="space-y-1.5">
          <label htmlFor="assistant-name" className="block text-xs font-medium text-[var(--ink-soft)]">
            Nombre visible
          </label>
          <input
            id="assistant-name"
            type="text"
            value={assistantName}
            onChange={(e) => setAssistantName(e.target.value)}
            className="h-10 w-full rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="assistant-tone" className="block text-xs font-medium text-[var(--ink-soft)]">
            Tono
          </label>
          <input
            id="assistant-tone"
            type="text"
            value={assistantTone}
            onChange={(e) => setAssistantTone(e.target.value)}
            placeholder="calmo y directo"
            className="h-10 w-full rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
          />
        </div>
      </div>

      <div className="sticky bottom-0 z-10 flex items-center justify-between gap-4 border-t border-[var(--line)] bg-[var(--bg-canvas)] py-4">
        <span
          className={`text-xs ${isDirty ? 'font-medium text-[var(--accent)]' : 'text-[var(--ink-soft)]'}`}
          role="status"
        >
          {isDirty ? (saveError || 'Tienes cambios sin guardar.') : (savedNotice ?? 'Sin cambios pendientes.')}
        </span>
        <Button
          type="submit"
          variant="primary"
          disabled={!isDirty || saving}
          className="h-10 px-5 text-xs disabled:opacity-45"
        >
          {saving ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </div>
    </form>
    <GeminiMcpSection />
    </div>
  );
}
