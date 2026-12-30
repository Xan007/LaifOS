import {
  getAiProviderMeta,
  resolveProviderApiKeys,
  resolveProviderBaseUrl,
  runWithFallback,
  type AiProviderId,
} from '@laifos/core';
import { confirmAction } from '../../components/ui/ConfirmAction';
import { formatAiError } from '../../lib/ai/format-error';
import { createProxyAwareAiFetch } from '../../lib/ai/proxy-fetch';
import type { Vault } from './types';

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

const LABEL_PHOTO_PROMPT =
  'Lee la etiqueta nutricional visible. Devuelve JSON {"name":"","nutrition":{"sodiumMgPer100g":0,"sodiumMgPerServing":0,"ingredients":""}}. Omite campos ilegibles.';

const SHOPPING_PROPOSAL_SYSTEM =
  'Eres un asistente práctico para listas de mercado en Colombia. Devuelve SOLO JSON válido sin texto extra ni bloques markdown, con forma {"action":"add_items","budgetCop":100000,"items":[{"name":"","quantity":1,"unit":"und","lowSodiumSwap":""}]}. Unidades válidas: und, g, kg, l, ml, paq. Omite campos opcionales desconocidos.';

const COOKING_SYSTEM =
  'Eres un asistente de cocina calmado y práctico. Responde en español natural en 2 a 4 líneas cortas y claras. Sin frases motivacionales, sin listas largas ni formato JSON.';

export function extractJsonFromAiText(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as unknown;
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as unknown;
    }
    throw new Error('La IA no devolvió un formato válido.');
  }
}

function activeProviderLabel(vault: Vault | undefined): string {
  if (!vault) return 'tu IA configurada';
  const entry = vault.settings.aiFallbackChain.find((item) => {
    if (!item.enabled) return false;
    const cfg = vault.settings.aiProviders[item.provider];
    const meta = getAiProviderMeta(item.provider, cfg);
    if (cfg && !cfg.enabled) return false;
    if (!meta.requiresApiKey) return true;
    return resolveProviderApiKeys(cfg?.apiKey, cfg?.apiKeys).length > 0;
  });
  if (!entry) return 'tu IA configurada';
  const meta = getAiProviderMeta(entry.provider, vault.settings.aiProviders[entry.provider]);
  return `${meta.label} (${entry.model})`;
}

function parseDataUrl(photo: string): { mimeType: string; data: string } {
  const match = photo.match(/^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=]+)$/i);
  if (!match) {
    throw new Error('No se pudo leer la imagen seleccionada.');
  }
  return { mimeType: match[1].toLowerCase(), data: match[2] };
}

async function callVisionProvider(
  provider: AiProviderId,
  model: string,
  baseUrl: string,
  apiKey: string | undefined,
  prompt: string,
  photo: string,
  fetchFn: typeof fetch,
  signal?: AbortSignal,
): Promise<unknown> {
  const { mimeType, data } = parseDataUrl(photo);
  const cleanBase = baseUrl.replace(/\/+$/, '');

  if (provider === 'gemini') {
    if (!apiKey) throw new Error('Falta la llave de Gemini.');
    const response = await fetchFn(
      `${cleanBase}/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        credentials: 'omit',
        redirect: 'error',
        signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }, { inlineData: { mimeType, data } }],
            },
          ],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      },
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = body.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    return extractJsonFromAiText(text);
  }

  if (provider === 'anthropic') {
    if (!apiKey) throw new Error('Falta la llave de Anthropic.');
    const response = await fetchFn(`${cleanBase}/messages`, {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: 700,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: mimeType, data } },
              { type: 'text', text: prompt },
            ],
          },
        ],
      }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = (await response.json()) as { content?: Array<{ type?: string; text?: string }> };
    const text = body.content?.find((part) => part.type === 'text')?.text ?? '';
    return extractJsonFromAiText(text);
  }

  // OpenAI, OpenRouter, Ollama, OpenAI-compatible, custom vision models
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const response = await fetchFn(`${cleanBase}/chat/completions`, {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    signal,
    headers,
    body: JSON.stringify({
      model,
      max_tokens: 700,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${data}` } },
          ],
        },
      ],
    }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = body.choices?.[0]?.message?.content ?? '';
  return extractJsonFromAiText(text);
}

async function runVisionJsonWithFallback(vault: Vault | undefined, prompt: string, photo: string): Promise<unknown> {
  if (!vault) {
    throw new Error('Configura un proveedor de IA en Ajustes para leer fotos.');
  }
  const fetchFn = createProxyAwareAiFetch(vault.settings.aiProviders);
  const candidates = vault.settings.aiFallbackChain.filter((entry) => {
    if (!entry.enabled || !entry.model.trim()) return false;
    const cfg = vault.settings.aiProviders[entry.provider];
    if (cfg && !cfg.enabled) return false;
    const meta = getAiProviderMeta(entry.provider, cfg);
    if (!meta.requiresApiKey) return true;
    return resolveProviderApiKeys(cfg?.apiKey, cfg?.apiKeys).length > 0;
  });

  if (candidates.length === 0) {
    throw new Error('No hay ningún modelo de IA activo. Configúralo en Ajustes para leer fotos.');
  }

  let lastError: unknown;
  for (const entry of candidates) {
    const cfg = vault.settings.aiProviders[entry.provider];
    const meta = getAiProviderMeta(entry.provider, cfg);
    const keys = meta.requiresApiKey ? resolveProviderApiKeys(cfg?.apiKey, cfg?.apiKeys) : [undefined];
    let baseUrl: string;
    try {
      baseUrl = resolveProviderBaseUrl(entry.provider, cfg?.baseUrl);
    } catch {
      continue;
    }
    for (const key of keys) {
      try {
        return await callVisionProvider(
          entry.provider,
          entry.model.trim(),
          baseUrl,
          key,
          prompt,
          photo,
          fetchFn,
          vault.getRepo().signal,
        );
      } catch (err) {
        lastError = err;
      }
    }
  }
  throw new Error(
    lastError instanceof Error && lastError.message
      ? `No se pudo analizar la foto (${lastError.message}).`
      : 'Ningún modelo pudo analizar la foto. Revisa tus llaves en Ajustes.',
  );
}

/**
 * Plain-text cooking Q&A using the user's configured multi-provider fallback chain.
 * Never wraps the question in grocery JSON prompts.
 */
export async function askCookingQuestion(vault: Vault | undefined, payload: string): Promise<string> {
  if (!vault) {
    throw new Error('Configura una llave de IA en Ajustes para consultar dudas mientras cocinas.');
  }
  try {
    const fetchFn = createProxyAwareAiFetch(vault.settings.aiProviders);
    const res = await runWithFallback(
      {
        systemPrompt: COOKING_SYSTEM,
        messages: [{ role: 'user', content: payload }],
        temperature: 0.4,
        maxTokens: 320,
        signal: vault.getRepo().signal,
      },
      {
        chain: vault.settings.aiFallbackChain,
        providers: vault.settings.aiProviders,
        fetchFn,
      },
    );
    const answer = res.content.trim();
    if (!answer) throw new Error('La IA no devolvió respuesta. Intenta de nuevo.');
    return answer;
  } catch (err) {
    throw new Error(formatAiError(err));
  }
}

export async function ask(vault: Vault | undefined, text: string, photo?: string): Promise<unknown> {
  if (!vault) {
    throw new Error('Configura un proveedor de IA en Ajustes para usar esta función.');
  }
  const providerName = activeProviderLabel(vault);
  if (photo) {
    const approved = await confirmAction(
      `¿Enviar la foto visible a ${providerName} para leer la tabla nutricional?\n\n${LABEL_PHOTO_PROMPT}`,
    );
    if (!approved) throw new Error('Consulta cancelada.');
    return runVisionJsonWithFallback(vault, LABEL_PHOTO_PROMPT, photo);
  }

  const approved = await confirmAction(
    `¿Enviar esta solicitud a ${providerName} para proponer ingredientes?\n\n${text.trim()}`,
  );
  if (!approved) throw new Error('Consulta cancelada.');

  try {
    const fetchFn = createProxyAwareAiFetch(vault.settings.aiProviders);
    const res = await runWithFallback(
      {
        systemPrompt: SHOPPING_PROPOSAL_SYSTEM,
        messages: [{ role: 'user', content: `Solicitud: ${text.trim()}` }],
        temperature: 0.2,
        maxTokens: 1200,
        signal: vault.getRepo().signal,
      },
      {
        chain: vault.settings.aiFallbackChain,
        providers: vault.settings.aiProviders,
        fetchFn,
        acceptsContent: (content) => {
          try {
            extractJsonFromAiText(content);
            return true;
          } catch {
            return false;
          }
        },
      },
    );
    return extractJsonFromAiText(res.content);
  } catch (err) {
    throw new Error(formatAiError(err));
  }
}

export async function extractCompareFromPhoto(vault: Vault | undefined, photo: string): Promise<PhotoCompareItem[]> {
  const parsed = (await runVisionJsonWithFallback(vault, COMPARE_PHOTO_PROMPT, photo)) as {
    items?: PhotoCompareItem[];
  };
  return Array.isArray(parsed?.items) ? parsed.items : [];
}

export interface ReceiptExtractedItem {
  name: string;
  priceCop: number;
  quantity?: number;
}

export const RECEIPT_PHOTO_PROMPT =
  'Lee esta tirilla o recibo de supermercado en Colombia. Devuelve SOLO JSON válido {"items":[{"name":"nombre corto del producto","priceCop":3500,"quantity":1}],"totalCop":45000}. Usa el precio unitario en COP cuando haya cantidad > 1, o el precio de la línea si es por peso/paquete. Omite impuestos sueltos, descuentos globales o líneas ilegibles.';

export async function extractReceiptFromPhoto(
  vault: Vault | undefined,
  photo: string,
): Promise<{ items: ReceiptExtractedItem[]; totalCop?: number }> {
  const parsed = (await runVisionJsonWithFallback(vault, RECEIPT_PHOTO_PROMPT, photo)) as {
    items?: Array<{ name?: unknown; priceCop?: unknown; quantity?: unknown }>;
    totalCop?: unknown;
  };
  const items: ReceiptExtractedItem[] = Array.isArray(parsed?.items)
    ? parsed.items
        .filter(
          (row): row is { name: string; priceCop: number; quantity?: number } =>
            typeof row?.name === 'string' &&
            row.name.trim().length > 0 &&
            typeof row?.priceCop === 'number' &&
            Number.isFinite(row.priceCop) &&
            row.priceCop >= 0,
        )
        .map((row) => ({
          name: row.name.trim(),
          priceCop: Math.round(row.priceCop),
          quantity: typeof row.quantity === 'number' && row.quantity > 0 ? row.quantity : undefined,
        }))
    : [];
  const totalCop =
    typeof parsed?.totalCop === 'number' && Number.isFinite(parsed.totalCop) && parsed.totalCop >= 0
      ? Math.round(parsed.totalCop)
      : undefined;
  return { items, totalCop };
}

export type ShoppingAssistKind = 'budget' | 'cook_ideas' | 'sodium';

export interface SodiumSwapSuggestion {
  name: string;
  swap: string;
}

const ASSIST_SYSTEM: Record<ShoppingAssistKind, string> = {
  budget:
    'Eres un asistente práctico de mercado en Colombia. Propón 2 o 3 ajustes concretos y tranquilos para volver al presupuesto (sin regaños ni sermones). Máximo 4 líneas cortas en español natural.',
  cook_ideas:
    'Eres un asistente práctico de cocina casera. Propón exactamente 2 ideas rápidas de comida usando los ingredientes de la lista (si falta 1 básico opcional, dilo en paréntesis). Máximo 4 líneas cortas en español natural.',
  sodium:
    'Eres un asistente de compras en Colombia. Devuelve SOLO JSON válido sin markdown con forma {"swaps":[{"name":"nombre exacto del producto","swap":"alternativa realista baja en sodio en Colombia"}]}.',
};

export async function askShoppingAssist(
  vault: Vault | undefined,
  kind: ShoppingAssistKind,
  contextText: string,
): Promise<{ text?: string; swaps?: SodiumSwapSuggestion[] }> {
  if (!vault) {
    throw new Error('Configura una llave de IA en Ajustes para recibir sugerencias en Compras.');
  }
  try {
    const fetchFn = createProxyAwareAiFetch(vault.settings.aiProviders);
    const res = await runWithFallback(
      {
        systemPrompt: ASSIST_SYSTEM[kind],
        messages: [{ role: 'user', content: contextText }],
        temperature: kind === 'sodium' ? 0.2 : 0.4,
        maxTokens: 360,
        signal: vault.getRepo().signal,
      },
      {
        chain: vault.settings.aiFallbackChain,
        providers: vault.settings.aiProviders,
        fetchFn,
        acceptsContent:
          kind === 'sodium'
            ? (content) => {
                try {
                  extractJsonFromAiText(content);
                  return true;
                } catch {
                  return false;
                }
              }
            : undefined,
      },
    );
    if (kind === 'sodium') {
      const parsed = extractJsonFromAiText(res.content) as { swaps?: SodiumSwapSuggestion[] };
      const swaps = Array.isArray(parsed?.swaps)
        ? parsed.swaps.filter((s) => typeof s?.name === 'string' && typeof s?.swap === 'string' && s.swap.trim())
        : [];
      return { swaps };
    }
    const text = res.content.trim();
    if (!text) throw new Error('La IA no devolvió sugerencias. Intenta de nuevo.');
    return { text };
  } catch (err) {
    throw new Error(formatAiError(err));
  }
}
