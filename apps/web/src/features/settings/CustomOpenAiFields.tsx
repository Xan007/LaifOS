import { useId } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { isCustomAiProviderId, type AiProviderConfig, type AiProviderId } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { NVIDIA_BASE, shouldUseAiProxy } from '../../lib/ai/proxy-fetch';
import { NVIDIA_NIM_MODELS } from './providerModels';
import { TrainingDisclosure } from '../../components/ui/TrainingDisclosure';
import { WorkerCheck } from './WorkerCheck';
import { VoiceSelector } from '../../components/ui/VoiceSelector';

const PRESETS = [
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    baseUrl: NVIDIA_BASE,
    defaultModel: NVIDIA_NIM_MODELS[0],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
  },
] as const;

export function CustomOpenAiFields({
  providerId,
  defaultBaseUrl,
  fallbackModel,
  config,
  onUpdate,
  onAddToChain,
  onDeleteProvider,
}: {
  providerId: AiProviderId;
  defaultBaseUrl: string;
  fallbackModel: string;
  config?: AiProviderConfig;
  onUpdate: (patch: Partial<AiProviderConfig>) => void;
  onAddToChain: (model: string) => void;
  onDeleteProvider?: () => void;
}) {
  const listId = useId();
  const isCustom = isCustomAiProviderId(providerId);
  const isCompat = providerId === 'openai-compatible' || isCustom;
  const baseUrl = config?.baseUrl ?? '';
  const modelValue = config?.defaultModel ?? '';
  const isNvidia = shouldUseAiProxy(baseUrl);
  const proxyActive = shouldUseAiProxy(baseUrl || defaultBaseUrl, config?.useProxy);
  const suggestions = isNvidia
    ? NVIDIA_NIM_MODELS
    : isCompat
      ? ['deepseek-chat', 'deepseek-reasoner', 'gpt-4o-mini']
      : ['llama3.2', 'llama3.1', 'qwen2.5', 'mistral', 'gemma3'];

  return (
    <div className="space-y-3">
      {isCompat && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[var(--ink-faint)]">Plantillas</span>
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onUpdate({
                  label: preset.label,
                  baseUrl: preset.baseUrl,
                  defaultModel: preset.defaultModel,
                  useProxy: undefined,
                  enabled: true,
                })
              }
              className="min-h-8 cursor-pointer rounded-full border border-[var(--line)] bg-[var(--bg-inset)] px-2.5 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}

      {isCompat && (
        <div className="space-y-1">
          <label htmlFor={`provider-label-${providerId}`} className="block text-xs font-medium text-[var(--ink-soft)]">
            Nombre (opcional)
          </label>
          <input
            id={`provider-label-${providerId}`}
            type="text"
            maxLength={60}
            value={config?.label ?? ''}
            onChange={(e) => onUpdate({ label: e.target.value, enabled: true })}
            placeholder="Ej. NVIDIA NIM"
            className="h-10 w-full rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
          />
        </div>
      )}

      <div className="space-y-1">
        <label htmlFor={`provider-url-${providerId}`} className="block text-xs font-medium text-[var(--ink-soft)]">
          Dirección del proveedor
        </label>
        <input
          id={`provider-url-${providerId}`}
          type="url"
          value={baseUrl}
          onChange={(e) => {
            const nextUrl = e.target.value;
            onUpdate({
              baseUrl: nextUrl,
              enabled: true,
              useProxy: undefined,
            });
          }}
          placeholder={defaultBaseUrl}
          className="h-10 w-full rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor={`provider-model-${providerId}`} className="block text-xs font-medium text-[var(--ink-soft)]">
          Modelo
        </label>
        <div className="flex items-center gap-2">
          <input
            id={`provider-model-${providerId}`}
            type="text"
            list={listId}
            maxLength={160}
            value={modelValue}
            onChange={(e) => onUpdate({ defaultModel: e.target.value, enabled: true })}
            placeholder={isNvidia ? NVIDIA_NIM_MODELS[0] : fallbackModel}
            className="h-10 min-w-0 flex-1 rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
          />
          <datalist id={listId}>
            {suggestions.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <Button
            type="button"
            variant="quiet"
            disabled={!(modelValue.trim() || fallbackModel)}
            onClick={() => onAddToChain((modelValue.trim() || fallbackModel).trim())}
            className="inline-flex h-10 shrink-0 items-center gap-1 whitespace-nowrap bg-[var(--bg-inset)] px-3 text-xs text-[var(--ink)]"
          >
            <Plus className="size-3.5" />
            Añadir
          </Button>
        </div>
      </div>

      {isCompat && (
        <div className="space-y-2">
          {proxyActive && <p className="text-xs text-[var(--ink-soft)]">Clave y mensajes vía Worker de LaifOS.</p>}
          <TrainingDisclosure label="Conexión">
          <VoiceSelector<'auto' | 'direct' | 'worker'> label="Conexión con el proveedor"
            value={config?.useProxy === undefined ? 'auto' : config.useProxy ? 'worker' : 'direct'}
            items={[{ id: 'auto', label: 'Automática' }, { id: 'direct', label: 'Directa' }, { id: 'worker', label: 'Worker' }]}
            change={mode => onUpdate({ useProxy: mode === 'auto' ? undefined : mode === 'worker' })} />
          {proxyActive && <WorkerCheck />}
          </TrainingDisclosure>
        </div>
      )}

      {isCustom && onDeleteProvider && (
        <button
          type="button"
          onClick={onDeleteProvider}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--tr-muscle-pain)] hover:underline"
        >
          <Trash2 className="size-3.5" />
          Eliminar proveedor
        </button>
      )}
    </div>
  );
}
