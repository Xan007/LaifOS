import { useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import {
  AI_PROVIDER_CATALOG,
  getAiProviderMeta,
  isCustomAiProviderId,
  resolveProviderApiKeys,
  type AiFallbackEntry,
  type AiProviderConfig,
  type AiProviderId,
} from '@laifos/core';
import { confirmAction } from '../../components/ui/ConfirmAction';
import { AiFallbackChainSection } from './AiFallbackChainSection';
import { CustomOpenAiFields } from './CustomOpenAiFields';
import { MultiKeyField } from './MultiKeyField';
import { useModelOptions } from './useModelOptions';

export function AiModelsSection({
  providers,
  chain,
  onChangeProviders,
  onChangeChain,
}: {
  providers: Partial<Record<AiProviderId, AiProviderConfig>>;
  chain: AiFallbackEntry[];
  onChangeProviders: (next: Partial<Record<AiProviderId, AiProviderConfig>>) => void;
  onChangeChain: (next: AiFallbackEntry[]) => void;
}) {
  const [expandedProvider, setExpandedProvider] = useState<AiProviderId | null>(null);
  const {
    newProvider, chooseProvider, newModel, setNewModel, modelOptions,
    loadingModels, loadMessage, handleLoadModels,
  } = useModelOptions(providers);

  const updateProvider = async (id: AiProviderId, patch: Partial<AiProviderConfig>) => {
    const prev = providers[id] ?? { enabled: true };
    if (patch.baseUrl !== undefined && resolveProviderApiKeys(prev.apiKey, prev.apiKeys).length) {
      const previous = prev.baseUrl?.trim() || getAiProviderMeta(id).defaultBaseUrl;
      const next = patch.baseUrl.trim() || getAiProviderMeta(id).defaultBaseUrl;
      if (previous.replace(/\/+$/, '') !== next.replace(/\/+$/, '')) {
        if (!(await confirmAction(
          'Para evitar enviar tus claves a otro servidor, se quitarán del formulario. El cambio se aplica al guardar.',
          'Cambiar dirección',
        ))) return;
        patch = { ...patch, apiKey: undefined, apiKeys: undefined };
      }
    }
    onChangeProviders({ ...providers, [id]: { ...prev, ...patch } });
    if (patch.defaultModel) {
      if (id !== newProvider) chooseProvider(id);
      setNewModel(patch.defaultModel);
    }
  };

  const customProviderIds = Object.keys(providers).filter(isCustomAiProviderId);
  const allProviderMetas = [
    ...AI_PROVIDER_CATALOG,
    ...customProviderIds.map((id) => getAiProviderMeta(id, providers[id])),
  ];

  const handleAddCustomProvider = () => {
    const id = `custom:${crypto.randomUUID().slice(0, 8)}` as AiProviderId;
    onChangeProviders({
      ...providers,
      [id]: { enabled: true, label: `Proveedor OpenAI ${customProviderIds.length + 1}` },
    });
    setExpandedProvider(id);
    chooseProvider(id);
  };

  const handleDeleteCustomProvider = (id: AiProviderId) => {
    const nextProviders = { ...providers };
    delete nextProviders[id];
    onChangeProviders(nextProviders);
    onChangeChain(chain.filter((entry) => entry.provider !== id));
    if (expandedProvider === id) setExpandedProvider(null);
    if (newProvider === id) chooseProvider('groq');
  };

  const addModelToChain = (provider: AiProviderId, modelId: string) => {
    const trimmed = modelId.trim();
    if (!trimmed) return;
    if (chain.some((e) => e.provider === provider && e.model.trim() === trimmed)) return;
    onChangeChain([...chain, { id: crypto.randomUUID(), provider, model: trimmed, enabled: true }]);
  };

  const handleAddModel = () => {
    const trimmed = newModel.trim();
    if (!trimmed) return;
    addModelToChain(newProvider, trimmed);
    setNewModel(getAiProviderMeta(newProvider, providers[newProvider]).defaultModel);
  };

  const moveEntry = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= chain.length) return;
    const next = [...chain];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(target, 0, item);
    onChangeChain(next);
  };

  const toggleEntry = (id: string) =>
    onChangeChain(chain.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item)));

  const removeEntry = (id: string) =>
    onChangeChain(chain.filter((item) => item.id !== id));

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <div className="space-y-1">
          <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">Modelos de IA</h2>
          <p className="text-xs text-[var(--ink-soft)]">
            Claves cifradas en tu bóveda.
          </p>
        </div>

        <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {allProviderMetas.map((meta) => {
            const cfg = providers[meta.id];
            const cleanKeys = resolveProviderApiKeys(cfg?.apiKey, cfg?.apiKeys);
            const hasKey = cleanKeys.length > 0;
            const isOpen = expandedProvider === meta.id;
            const statusText = !meta.requiresApiKey
              ? 'Local'
              : cleanKeys.length > 1
                ? `${cleanKeys.length} llaves`
                : hasKey
                  ? 'Con clave'
                  : 'Sin llave';
            const displayLabel = cfg?.label?.trim() || meta.label;

            return (
              <li key={meta.id} className="py-2.5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => {
                    setExpandedProvider(isOpen ? null : meta.id);
                    if (!isOpen && meta.id !== newProvider) chooseProvider(meta.id);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-md py-1 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
                >
                  <span className="text-sm font-medium text-[var(--ink)]">{displayLabel}</span>
                  <span className="flex items-center gap-2 text-xs text-[var(--ink-soft)]">
                    <span className={hasKey || !meta.requiresApiKey ? 'text-[var(--accent)]' : 'text-[var(--ink-faint)]'}>
                      {statusText}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-[var(--ink-faint)] transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </span>
                </button>

                {isOpen && (
                  <div className="mt-3 space-y-3 pb-2 pl-1">
                    {meta.requiresApiKey && (
                      <MultiKeyField
                        idPrefix={`provider-key-${meta.id}`}
                        label={`API key de ${displayLabel}`}
                        keys={cfg?.apiKeys ?? (cfg?.apiKey ? [cfg.apiKey] : [''])}
                        onChange={(rows) =>
                          updateProvider(meta.id, {
                            apiKey: rows.find((k) => k.trim())?.trim() || undefined,
                            apiKeys: rows,
                            enabled: true,
                          })
                        }
                        placeholder="Pega tu clave aquí"
                      />
                    )}
                    {meta.supportsCustomBaseUrl ? (
                      <CustomOpenAiFields
                        providerId={meta.id}
                        defaultBaseUrl={meta.defaultBaseUrl}
                        fallbackModel={meta.defaultModel}
                        config={cfg}
                        onUpdate={(patch) => updateProvider(meta.id, patch)}
                        onAddToChain={(model) => addModelToChain(meta.id, model)}
                        onDeleteProvider={
                          isCustomAiProviderId(meta.id) ? () => handleDeleteCustomProvider(meta.id) : undefined
                        }
                      />
                    ) : (
                      <p className="text-xs text-[var(--ink-faint)]">Modelo sugerido: {meta.defaultModel}</p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          onClick={handleAddCustomProvider}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline"
        >
          <Plus className="size-3.5" />
          Añadir proveedor
        </button>
      </div>

      <AiFallbackChainSection
        providers={providers}
        allProviderMetas={allProviderMetas}
        chain={chain}
        newProvider={newProvider}
        chooseProvider={chooseProvider}
        newModel={newModel}
        setNewModel={setNewModel}
        modelOptions={modelOptions}
        loadingModels={loadingModels}
        loadMessage={loadMessage}
        handleLoadModels={handleLoadModels}
        onAddModel={handleAddModel}
        onMoveEntry={moveEntry}
        onToggleEntry={toggleEntry}
        onRemoveEntry={removeEntry}
      />
    </div>
  );
}
