import { AI_PROVIDER_META_MAP } from '@laifos/core';
import type { Vault } from './types';
export async function ask(vault: Vault | undefined, text: string, photo?: string) {
  const config = vault?.settings.aiProviders.gemini;
  if (!config?.enabled || !config.apiKey) throw Error();
  const model =
    vault?.settings.aiFallbackChain.find((x) => x.provider === 'gemini' && x.enabled)?.model ??
    AI_PROVIDER_META_MAP.gemini.defaultModel;
  const prompt = photo
    ? 'Lee la etiqueta. Devuelve JSON {name,nutrition:{sodiumMgPer100g,sodiumMgPerServing,ingredients}}. Omite campos ilegibles.'
    : 'Propón una compra en Colombia. Devuelve JSON {action:"add_items",budgetCop,items:[{name,quantity,unit,lowSodiumSwap}]}. Unidades und,g,kg,l,ml,paq. Omite campos opcionales desconocidos. Solicitud: ' +
      text;
  if (
    !confirm(
      'Enviar a Gemini (' +
        model +
        ') ' +
        (photo ? 'la foto visible y esta instrucción' : 'este texto') +
        '?\n' +
        prompt,
    )
  )
    throw Error();
  const response = await fetch(
    AI_PROVIDER_META_MAP.gemini.defaultBaseUrl + '/models/' + encodeURIComponent(model) + ':generateContent',
    {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      signal: vault?.getRepo().signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.apiKey },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              ...(photo ? [{ inlineData: { mimeType: 'image/jpeg', data: photo.split(',')[1] } }] : []),
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    },
  );
  if (!response.ok) throw Error();
  return JSON.parse((await response.json()).candidates[0].content.parts[0].text) as unknown;
}
