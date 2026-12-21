import { useEffect, useMemo, useState } from 'react';
import type { MediaPickerTab } from '../MediaPickerModal';
import type { MediaAsset } from '../types';
import { searchKlipyGifs, searchUnsplashPhotos, type KlipyCategory } from '../../../lib/mediaApi';
import { useVaultMedia } from '../../../features/vault/VaultMediaContext';
import { KLIPY_DEMO_MEDIA, UNSPLASH_DEMO_COVERS } from '../mocks/media';

export function useMediaSearch(open: boolean, activeTab: MediaPickerTab, query: string, klipyCategory: KlipyCategory) {
  const vaultMedia = useVaultMedia();
  const isRealMode = vaultMedia !== null;
  const activeKey = activeTab === 'unsplash' ? vaultMedia?.unsplashKey : vaultMedia?.klipyKey;
  const [remoteItems, setRemoteItems] = useState<MediaAsset[]>([]);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  useEffect(() => {
    if (!open || !isRealMode || activeTab === 'upload') return;
    if (!activeKey?.trim()) {
      setRemoteItems([]);
      setRemoteError(null);
      setRemoteLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setRemoteLoading(true);
      setRemoteError(null);
      const request =
        activeTab === 'unsplash'
          ? searchUnsplashPhotos(activeKey, query, controller.signal, vaultMedia?.relayMediaFetch)
          : searchKlipyGifs(activeKey, query, controller.signal, vaultMedia?.relayMediaFetch, klipyCategory);
      void request.then((result) => {
        if (controller.signal.aborted) return;
        setRemoteItems(result.items);
        setRemoteError(result.error ?? null);
        setRemoteLoading(false);
      });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeKey, activeTab, isRealMode, klipyCategory, open, query, vaultMedia?.relayMediaFetch]);

  const filteredItems: MediaAsset[] = useMemo(() => {
    if (isRealMode) return remoteItems;
    const pool = activeTab === 'unsplash' ? UNSPLASH_DEMO_COVERS : KLIPY_DEMO_MEDIA;
    const byCategory =
      activeTab === 'klipy'
        ? klipyCategory === 'stickers'
          ? pool.filter((item) => item.kind === 'sticker')
          : klipyCategory === 'gifs'
            ? pool.filter((item) => item.kind === 'gif')
            : pool
        : pool;
    const q = query.trim().toLowerCase();
    if (!q) return byCategory;
    return byCategory.filter(
      (item) => item.label.toLowerCase().includes(q) || item.tags.some((t) => t.includes(q)),
    );
  }, [activeTab, isRealMode, klipyCategory, query, remoteItems]);

  return { vaultMedia, isRealMode, activeKey, filteredItems, remoteLoading, remoteError, setRemoteError };
}
