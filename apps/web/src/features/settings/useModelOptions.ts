import { useEffect, useRef, useState } from 'react';
import { getAiProviderMeta, resolveProviderApiKeys, type AiProviderConfig, type AiProviderId } from '@laifos/core';
import { fetchProviderModels, getSuggestedModels } from './providerModels';

export function useModelOptions(providers: Partial<Record<AiProviderId, AiProviderConfig>>) {
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const [newProvider, setNewProvider] = useState<AiProviderId>(() =>
    (Object.keys(providers) as AiProviderId[]).find(id => {
      const config = providers[id];
      return config?.enabled && resolveProviderApiKeys(config.apiKey, config.apiKeys).length > 0;
    }) ?? 'groq',
  );
  const [newModel, setNewModel] = useState(() => getAiProviderMeta(newProvider, providers[newProvider]).defaultModel);
  const [fetchedModels, setFetchedModels] = useState<Partial<Record<AiProviderId, string[]>>>({});
  const [loadingModels, setLoadingModels] = useState(false);
  const [loadMessage, setLoadMessage] = useState<string | null>(null);

  const config = providers[newProvider];
  useEffect(() => {
    request.current?.abort();
    setLoadingModels(false);
    setLoadMessage(null);
    setFetchedModels({});
  }, [newProvider, config?.baseUrl, config?.useProxy, config?.apiKey, config?.apiKeys]);

  const modelOptions = fetchedModels[newProvider] ?? getSuggestedModels(newProvider, config);

  function chooseProvider(next: AiProviderId) {
    request.current?.abort();
    setLoadingModels(false);
    setNewProvider(next);
    setNewModel(getAiProviderMeta(next, providers[next]).defaultModel);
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
        setNewModel(current => current || list[0]);
        setLoadMessage(list.length === 1 ? '1 modelo disponible.' : `${list.length} modelos disponibles.`);
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const msg = error instanceof DOMException && error.name === 'TimeoutError'
        ? 'El proveedor tardó demasiado.'
        : error instanceof TypeError ? 'No se pudo conectar. Revisa la dirección y el modo de conexión.'
        : error instanceof Error ? error.message : 'No se pudieron cargar los modelos.';
      setLoadMessage(`${msg} Puedes elegir de la lista sugerida o escribir el ID.`);
    } finally {
      if (!controller.signal.aborted) setLoadingModels(false);
    }
  };

  return { newProvider, chooseProvider, newModel, setNewModel, modelOptions, loadingModels, loadMessage, handleLoadModels };
}
