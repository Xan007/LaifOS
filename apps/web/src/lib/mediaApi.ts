import { allowedUpload } from './mediaSafety';
import { z } from 'zod';
const imageUrl = z.string().url().startsWith('https://');
const photos = z.array(
  z.object({
    id: z.string().optional(),
    alt_description: z.string().nullish(),
    urls: z.object({ regular: imageUrl.optional(), small: imageUrl.optional() }),
  }),
);
const mediaFormat = z.object({ url: imageUrl }).optional();
const gifVariant = z
  .object({
    gif: mediaFormat,
    webp: mediaFormat,
    png: mediaFormat,
    jpg: mediaFormat,
  })
  .optional();
const gifs = z.object({
  data: z.object({
    data: z.array(
      z.object({
        id: z.union([z.string(), z.number()]).optional(),
        title: z.string().optional(),
        file: z.object({ hd: gifVariant, md: gifVariant, sm: gifVariant }),
      }),
    ),
  }),
});

export type KlipyCategory = 'gifs' | 'stickers' | 'memes';

function pickVariantUrl(variant?: z.infer<typeof gifVariant>): string {
  return variant?.gif?.url ?? variant?.webp?.url ?? variant?.png?.url ?? variant?.jpg?.url ?? '';
}
import type { MediaAsset } from '../components/ui/types';

export interface MediaSearchResult {
  items: MediaAsset[];
  error?: string;
}

const MAX_IMAGE_DIMENSION = 1200;
const JPEG_QUALITY = 0.82;
// Reserve room for Base64 encoding both inside and outside the encrypted record.
const MAX_GIF_BYTES = 480 * 1024;

export async function searchUnsplashPhotos(
  apiKey: string,
  query: string,
  signal?: AbortSignal,
  fetchFn: typeof fetch = fetch,
): Promise<MediaSearchResult> {
  const trimmed = query.trim();
  const endpoint = trimmed
    ? `https://api.unsplash.com/search/photos?query=${encodeURIComponent(trimmed)}&per_page=12&orientation=landscape`
    : 'https://api.unsplash.com/photos?per_page=12&order_by=popular';

  try {
    const res = await fetchFn(endpoint, {
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      headers: { Authorization: `Client-ID ${apiKey.trim()}` },
      signal,
    });
    if (!res.ok) {
      return { items: [], error: `Unsplash respondió con error (${res.status}). Revisa tu llave.` };
    }
    const json = z.union([photos, z.object({ results: photos })]).parse(await res.json());
    const list = Array.isArray(json) ? json : json.results;
    const items: MediaAsset[] = list
      .filter((p) => p.urls?.regular || p.urls?.small)
      .map((p, idx) => ({
        id: p.id ?? `unsplash-${idx}`,
        thumbnail:p.urls?.small,
        label: p.alt_description?.slice(0, 60) || 'Foto de Unsplash',
        tags: [],
        url: p.urls?.regular ?? p.urls?.small ?? '',
        source: 'unsplash',
        kind: 'cover',
      }));
    return { items };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return { items: [] };
    return { items: [], error: 'No se pudo conectar con Unsplash.' };
  }
}

export async function searchKlipyGifs(
  apiKey: string,
  query: string,
  signal?: AbortSignal,
  fetchFn: typeof fetch = fetch,
  category: KlipyCategory = 'gifs',
): Promise<MediaSearchResult> {
  const trimmed = query.trim();
  const basePath = `https://api.klipy.com/api/v1/${encodeURIComponent(apiKey.trim())}/${category}`;
  const endpoint = trimmed
    ? `${basePath}/search?q=${encodeURIComponent(trimmed)}&per_page=16`
    : `${basePath}/trending?per_page=16`;

  const fallbackLabel =
    category === 'stickers' ? 'Sticker de Klipy' : category === 'memes' ? 'Meme de Klipy' : 'GIF de Klipy';
  const kind = category === 'stickers' ? 'sticker' : 'gif';

  try {
    const res = await fetchFn(endpoint, { redirect: 'error', credentials: 'omit', cache: 'no-store', signal });
    if (!res.ok) {
      return { items: [], error: `Klipy respondió con error (${res.status}). Revisa tu llave.` };
    }
    const list = gifs.parse(await res.json()).data.data;
    const items: MediaAsset[] = list
      .map((item, idx) => {
        const md = pickVariantUrl(item.file?.md);
        const sm = pickVariantUrl(item.file?.sm);
        const hd = pickVariantUrl(item.file?.hd);
        const url = md || sm || hd;
        return {
          id: String(item.id ?? `klipy-${idx}`),
          thumbnail: sm || url,
          label: item.title?.slice(0, 60) || fallbackLabel,
          tags: [],
          url,
          source: 'klipy' as const,
          kind: kind as MediaAsset['kind'],
        };
      })
      .filter((item) => item.url.length > 0);
    return { items };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return { items: [] };
    return { items: [], error: 'No se pudo conectar con Klipy.' };
  }
}

/**
 * Optimizes local images before encrypting them into IndexedDB so the vault stays fast.
 * Animated GIFs are kept as-is up to MAX_GIF_BYTES.
 */
export async function optimizeLocalImageToDataUrl(file: File): Promise<string> {
  if (!allowedUpload(file)) throw new Error('Elige una imagen PNG, JPEG, WebP o GIF.');
  if (file.type === 'image/gif') {
    if (file.size > MAX_GIF_BYTES) {
      throw new Error('El GIF supera 480 KiB. Elige uno más liviano para mantener la sincronización rápida.');
    }
    return readFileAsDataUrl(file);
  }

  const rawUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawUrl);
  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo procesar la imagen.');
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/webp', JPEG_QUALITY);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo procesar la imagen.'));
    img.src = src;
  });
}
