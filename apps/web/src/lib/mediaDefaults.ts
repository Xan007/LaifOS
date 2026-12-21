/**
 * Default shared media API keys provided by the app owner so Unsplash covers
 * and Klipy GIFs/stickers work out of the box. Users can override either key
 * in Ajustes -> Integraciones (stored encrypted inside their own vault).
 */
export const DEFAULT_UNSPLASH_API_KEY =
  (import.meta.env.VITE_UNSPLASH_API_KEY as string | undefined)?.trim() ||
  'dPza2OlqYb7lc5VLOQnj6200NmoLtAFZ_9Yi4sx-4h8';

export const DEFAULT_KLIPY_API_KEY =
  (import.meta.env.VITE_KLIPY_API_KEY as string | undefined)?.trim() ||
  'AtNM4nH9UiYjteoV1dPPFTIdj8UERN07JAmFNvju3J98pU5FpZGDepCTUYT5srUQ';

export function resolveUnsplashKey(customKey?: string): string {
  return customKey?.trim() || DEFAULT_UNSPLASH_API_KEY;
}

export function resolveKlipyKey(customKey?: string): string {
  return customKey?.trim() || DEFAULT_KLIPY_API_KEY;
}
