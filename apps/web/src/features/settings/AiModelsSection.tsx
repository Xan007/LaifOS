import { Choice } from '../../components/ui/Choice';
import { useId, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  AI_PROVIDER_CATALOG,
  AI_PROVIDER_META_MAP,
  type AiFallbackEntry,
  type AiProviderConfig,
  type AiProviderId,
} from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { SecretField } from './SecretField';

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
  const datalistId = useId();
  const [expandedProvider, setExpandedProvider] = useState<AiProviderId | null>(null);
  const { newProvider, chooseProvider, newModel, setNewModel, modelOptions,
    loadingModels, loadMessage, handleLoadModels } = useModelOptions(providers);

  const updateProvider = (id: AiProviderId, patch: Partial<AiProviderConfig>) => {
    const prev = providers[id] ?? { enabled: true };
    onChangeProviders({
      ...providers,
      [id]: { ...prev, ...patch },
    });
  };

  const handleAddModel = () => {
    const trimmed = newModel.trim();
    if (!trimmed) return;
    const entry: AiFallbackEntry = {
      id: crypto.randomUUID(),
      provider: newProvider,
      model: trimmed,
      enabled: true,
    };
    onChangeChain([...chain, entry]);
    setNewModel(AI_PROVIDER_META_MAP[newProvider].defaultModel);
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

  const toggleEntry = (id: string) => {
    onChangeChain(
      chain.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item)),
    );
  };

  const removeEntry = (id: string) => {
    onChangeChain(chain.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <div className="space-y-1">
          <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">
            Modelos de IA
          </h2>
          <p className="text-xs text-[var(--ink-soft)]">
            Configura los proveedores que quieras. Todas las llaves se guardan cifradas en tu bóveda
            local.
          </p>
        </div>

        <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {AI_PROVIDER_CATALOG.map((meta) => {
            const cfg = providers[meta.id];
            const hasKey = Boolean(cfg?.apiKey?.trim());
            const isOpen = expandedProvider === meta.id;
            const statusText = !meta.requiresApiKey
              ? 'Local'
              : hasKey
                ? 'Llave guardada'
                : 'Sin llave';

            return (
              <li key={meta.id} className="py-2.5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setExpandedProvider(isOpen ? null : meta.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-md py-1 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
                >
                  <span className="text-sm font-medium text-[var(--ink)]">{meta.label}</span>
                  <span className="flex items-center gap-2 text-xs text-[var(--ink-soft)]">
                    <span
                      className={
                        hasKey || !meta.requiresApiKey ? 'text-[var(--accent)]' : 'text-[var(--ink-faint)]'
                      }
                    >
                      {statusText}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-[var(--ink-faint)] transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                </button>

                {isOpen && (
                  <div className="mt-3 space-y-3 pb-2 pl-1">
                    {meta.requiresApiKey && (
                      <SecretField
                        id={`provider-key-${meta.id}`}
                        label={`API key de ${meta.label}`}
                        value={cfg?.apiKey ?? ''}
                        onChange={(apiKey) => updateProvider(meta.id, { apiKey, enabled: true })}
                        placeholder="Pega tu clave aquí"
                      />
                    )}
                    {meta.supportsCustomBaseUrl && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor={`provider-url-${meta.id}`}
                          className="block text-xs font-medium text-[var(--ink-soft)]"
                        >
                          Endpoint base
                        </label>
                        <input
                          id={`provider-url-${meta.id}`}
                          type="url"
                          value={cfg?.baseUrl ?? ''}
                          onChange={(e) =>
                            updateProvider(meta.id, { baseUrl: e.target.value, enabled: true })
                          }
                          placeholder={meta.defaultBaseUrl}
                          className="h-10 w-full rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
                        />
                      </div>
                    )}
                    <p className="text-xs text-[var(--ink-faint)]">
                      Modelo sugerido: {meta.defaultModel}
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-3 border-t border-[var(--line)] pt-7">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold tracking-[-0.01em] text-[var(--ink)]">
            Orden de respaldo (Fallback)
          </h3>
          <p className="text-xs text-[var(--ink-soft)]">
            Si el modelo principal falla por límite, red o timeout, se prueba automáticamente el
            siguiente en la lista.
          </p>
        </div>

        <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {chain.length === 0 && (
            <li className="py-3 text-xs text-[var(--ink-faint)]">
              Aún no hay modelos en la cadena de respaldo.
            </li>
          )}
          {chain.map((entry, idx) => {
            const meta = AI_PROVIDER_META_MAP[entry.provider];
            return (
              <li key={entry.id} className="flex items-center justify-between gap-3 py-2.5">
                <button
                  type="button"
                  onClick={() => toggleEntry(entry.id)}
                  aria-pressed={entry.enabled}
                  className={`min-w-0 flex-1 cursor-pointer rounded-md text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] ${
                    entry.enabled ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)] line-through'
                  }`}
                >
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span className="text-sm font-medium">{meta.label}</span>
                    <span className="text-xs text-[var(--ink-soft)]">{entry.model}</span>
                  </div>
                  <span className="text-[11px] text-[var(--ink-faint)]">
                    {idx === 0 ? 'Principal' : `Respaldo ${idx + 1}`}
                  </span>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <IconButton
                    type="button"
                    aria-label="Subir modelo"
                    disabled={idx === 0}
                    onClick={() => moveEntry(idx, -1)}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton
                    type="button"
                    aria-label="Bajar modelo"
                    disabled={idx === chain.length - 1}
                    onClick={() => moveEntry(idx, 1)}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </IconButton>
                  <IconButton
                    type="button"
                    aria-label="Quitar modelo"
                    onClick={() => removeEntry(entry.id)}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="space-y-2 pt-1">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Choice label="Proveedor del modelo" value={newProvider}
              items={AI_PROVIDER_CATALOG.map(({ id, label }) => ({ value: id, label }))}
              change={chooseProvider} />

            <input
              type="text"
              list={datalistId}
              aria-label="Identificador del modelo"
              value={newModel}
              onChange={(e) => setNewModel(e.target.value)}
              placeholder="Elige o escribe un modelo"
              className="h-10 min-w-0 flex-1 rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
            />
            <datalist id={datalistId}>
              {modelOptions.map((modelId) => (
                <option key={modelId} value={modelId} />
              ))}
            </datalist>

            <Button
              type="button"
              variant="quiet"
              disabled={loadingModels}
              onClick={handleLoadModels}
              title="Consultar modelos disponibles con tu llave"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 border border-[var(--line)] bg-[var(--bg-elevated)] text-[var(--ink)] disabled:opacity-45"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingModels ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Cargar
            </Button>

            <Button
              type="button"
              variant="quiet"
              disabled={!newModel.trim()}
              onClick={handleAddModel}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 bg-[var(--bg-inset)] text-[var(--ink)] disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Añadir
            </Button>
          </div>
          {loadMessage && (
            <p className="text-xs text-[var(--ink-soft)]" role="status">
              {loadMessage}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
