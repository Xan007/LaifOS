import { confirmAction } from '../../components/ui/ConfirmAction';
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
    !await confirmAction(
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
export interface PhotoCompareItem {
  label?: string;
  priceCop?: number;
  quantity?: number;
  unit?: 'g' | 'kg' | 'ml' | 'l' | 'und' | 'paq';
  sodiumMgPer100g?: number;
  proteinGPer100g?: number;
  sugarsGPer100g?: number;
  novaGroup?: 1 | 2 | 3 | 4;
}

export const COMPARE_PHOTO_PROMPT =
  'Lee 1 o 2 etiquetas de precio o tablas nutricionales visibles. Devuelve JSON {"items":[{"label","priceCop","quantity","unit","sodiumMgPer100g","proteinGPer100g","sugarsGPer100g","novaGroup"}]}. Unidades: g,kg,ml,l,und,paq. Omite campos ilegibles.';

export async function extractCompareFromPhoto(vault: Vault | undefined, photo: string): Promise<PhotoCompareItem[]> {
  const config = vault?.settings.aiProviders.gemini;
  if (!config?.enabled || !config.apiKey) throw new Error('Configura Gemini en Ajustes para leer fotos.');
  const model =
    vault?.settings.aiFallbackChain.find((x) => x.provider === 'gemini' && x.enabled)?.model ??
    AI_PROVIDER_META_MAP.gemini.defaultModel;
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
              { text: COMPARE_PHOTO_PROMPT },
              { inlineData: { mimeType: 'image/jpeg', data: photo.split(',')[1] } },
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    },
  );
  if (!response.ok) throw new Error('Gemini no pudo analizar la foto.');
  const parsed = JSON.parse((await response.json()).candidates[0].content.parts[0].text) as {
    items?: PhotoCompareItem[];
  };
  return Array.isArray(parsed.items) ? parsed.items : [];
}
