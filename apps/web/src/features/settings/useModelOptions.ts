import { useEffect, useRef, useState } from 'react';
import { AI_PROVIDER_META_MAP, type AiProviderConfig, type AiProviderId } from '@laifos/core';
import { fetchProviderModels, SUGGESTED_MODELS } from './providerModels';

export function useModelOptions(providers: Partial<Record<AiProviderId, AiProviderConfig>>) {
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const [newProvider, setNewProvider] = useState<AiProviderId>('groq');
  const [newModel, setNewModel] = useState(AI_PROVIDER_META_MAP.groq.defaultModel);
  const [fetchedModels, setFetchedModels] = useState<Partial<Record<AiProviderId, string[]>>>({});
  const [loadingModels, setLoadingModels] = useState(false);
  const [loadMessage, setLoadMessage] = useState<string | null>(null);

  const modelOptions = Array.from(
    new Set([...(fetchedModels[newProvider] ?? []), ...SUGGESTED_MODELS[newProvider]]),
  );

  function chooseProvider(next: AiProviderId) {
    request.current?.abort();
    setLoadingModels(false);
    setNewProvider(next);
    setNewModel(AI_PROVIDER_META_MAP[next].defaultModel);
    setLoadMessage(null);
  }

  const handleLoadModels = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoadingModels(true);
    setLoadMessage(null);
    try {
      const list = await fetchProviderModels(newProvider, providers[newProvider], controller.signal);
      if (controller.signal.aborted) return;
      if (list.length === 0) {
        setLoadMessage('No aparecen modelos. Puedes elegir uno de la lista o escribir su nombre.');
      } else {
        setFetchedModels((prev) => ({ ...prev, [newProvider]: list }));
        setNewModel(current => current === newModel && !list.includes(current) ? list[0] : current);
        setLoadMessage(`${list.length} modelos cargados.`);
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const msg = error instanceof Error ? error.message : 'No se pudieron cargar los modelos.';
      setLoadMessage(`${msg} Puedes elegir de la lista sugerida o escribir el ID.`);
    } finally {
      if (!controller.signal.aborted) setLoadingModels(false);
    }
  };

  return { newProvider, chooseProvider, newModel, setNewModel, modelOptions, loadingModels, loadMessage, handleLoadModels };
}
