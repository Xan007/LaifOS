import { useId } from 'react';
import { ArrowDown, ArrowUp, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  getAiProviderMeta,
  resolveProviderApiKeys,
  resolveProviderBaseUrl,
  type AiFallbackEntry,
  type AiProviderConfig,
  type AiProviderId,
  type AiProviderMeta,
} from '@laifos/core';
import { Choice } from '../../components/ui/Choice';
import { Button, IconButton } from '../../components/ui/Controls';

interface Props {
  providers: Partial<Record<AiProviderId, AiProviderConfig>>;
  allProviderMetas: readonly AiProviderMeta[];
  chain: AiFallbackEntry[];
  newProvider: AiProviderId;
  chooseProvider: (next: AiProviderId) => void;
  newModel: string;
  setNewModel: (value: string) => void;
  modelOptions: readonly string[];
  loadingModels: boolean;
  loadMessage: string | null;
  handleLoadModels: () => void;
  onAddModel: () => void;
  onMoveEntry: (index: number, direction: -1 | 1) => void;
  onToggleEntry: (id: string) => void;
  onRemoveEntry: (id: string) => void;
}

export function AiFallbackChainSection({
  providers,
  allProviderMetas,
  chain,
  newProvider,
  chooseProvider,
  newModel,
  setNewModel,
  modelOptions,
  loadingModels,
  loadMessage,
  handleLoadModels,
  onAddModel,
  onMoveEntry,
  onToggleEntry,
  onRemoveEntry,
}: Props) {
  const datalistId = useId();
  let position = 0;
  const statuses = chain.map(entry => {
    const cfg = providers[entry.provider];
    if (!entry.enabled) return 'En pausa';
    if (cfg && !cfg.enabled) return 'Proveedor desactivado';
    if (getAiProviderMeta(entry.provider, cfg).requiresApiKey && !resolveProviderApiKeys(cfg?.apiKey, cfg?.apiKeys).length) {
      return 'Falta la clave';
    }
    try { resolveProviderBaseUrl(entry.provider, cfg?.baseUrl); }
    catch { return 'Revisa la dirección'; }
    return position++ === 0 ? 'Principal' : 'Respaldo ' + (position - 1);
  });
  return (
    <div className="space-y-3 border-t border-[var(--line)] pt-7">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold tracking-[-0.01em] text-[var(--ink)]">
          Orden de los modelos
        </h3>
        <p className="text-xs text-[var(--ink-soft)]">
          Si uno falla, el siguiente recibe la misma consulta.
        </p>
      </div>

      <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
        {chain.length === 0 && (
          <li className="py-3 text-xs text-[var(--ink-faint)]">
            Elige tu primer modelo.
          </li>
        )}
        {chain.map((entry, idx) => {
          const entryLabel = getAiProviderMeta(entry.provider, providers[entry.provider]).label;
          return (
            <li key={entry.id} className="flex items-center justify-between gap-3 py-2.5">
              <button
                type="button"
                onClick={() => onToggleEntry(entry.id)}
                aria-pressed={entry.enabled}
                className={`min-w-0 flex-1 cursor-pointer rounded-md text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] ${
                  entry.enabled ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)] line-through'
                }`}
              >
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <span className="text-sm font-medium">{entryLabel}</span>
                  <span className="text-xs text-[var(--ink-soft)]">{entry.model}</span>
                </div>
                <span className="text-[11px] text-[var(--ink-faint)]">
                  {statuses[idx]}
                </span>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                <IconButton
                  type="button"
                  aria-label="Subir modelo"
                  disabled={idx === 0}
                  onClick={() => onMoveEntry(idx, -1)}
                  className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </IconButton>
                <IconButton
                  type="button"
                  aria-label="Bajar modelo"
                  disabled={idx === chain.length - 1}
                  onClick={() => onMoveEntry(idx, 1)}
                  className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </IconButton>
                <IconButton
                  type="button"
                  aria-label="Quitar modelo"
                  onClick={() => onRemoveEntry(entry.id)}
                  className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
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
          <Choice
            label="Proveedor del modelo"
            value={newProvider}
            items={allProviderMetas.map(({ id, label }) => ({
              value: id,
              label: providers[id]?.label?.trim() || label,
            }))}
            change={chooseProvider}
          />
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
            title="Consultar modelos disponibles"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 border border-[var(--line)] bg-[var(--bg-elevated)] text-[var(--ink)] disabled:opacity-45"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingModels ? 'animate-spin' : ''}`} aria-hidden="true" />
            {loadingModels ? 'Consultando…' : 'Cargar'}
          </Button>
          <Button
            type="button"
            variant="quiet"
            disabled={!newModel.trim()}
            onClick={onAddModel}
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
  );
}
