import { useEffect, useState } from 'react';
import { albumSceneSchema, type AlbumScene } from '@laifos/core';
import { useOptionalVault } from '../vault/vaultAccess';

let preview: AlbumScene = {
  id: 'album-scene',
  background: 'twilight',
  stickers: [],
  updatedAt: new Date().toISOString(),
};

export function useScene() {
  const vault = useOptionalVault();
  const getRepo = vault?.getRepo;
  const [scene, set] = useState<AlbumScene>(
    getRepo ? { ...preview, stickers: [], background: 'twilight', custom: undefined } : preview,
  );
  const [state, status] = useState<'ready' | 'loading' | 'saving' | 'failed'>(getRepo ? 'loading' : 'ready');
  const [error, report] = useState('');
  useEffect(() => {
    if (!getRepo) return;
    let active = true;
    void getRepo()
      .get('album_scene', albumSceneSchema, 'album-scene')
      .then((item) => {
        if (!active) return;
        if (item) set(item);
        status('ready');
      })
      .catch(() => {
        if (active) status('failed');
      });
    return () => {
      active = false;
    };
  }, [getRepo]);
  async function save(draft: AlbumScene) {
    if (state !== 'ready') return false;
    status('saving');
    report('');
    try {
      const next = albumSceneSchema.parse({ ...draft, updatedAt: new Date().toISOString() });
      if (getRepo && new Blob([JSON.stringify(next)]).size > 660000) {
        report('El conjunto pesa demasiado. Prueba con un GIF más pequeño o quita una imagen.');
        return false;
      }
      if (getRepo) await getRepo().put('album_scene', albumSceneSchema, next, { updatedAt: next.updatedAt });
      else preview = next;
      set(next);
      return true;
    } catch {
      report('No se pudo guardar. Prueba con una imagen más pequeña.');
      return false;
    } finally {
      status('ready');
    }
  }
  return { scene, save, state, error };
}
