import { useEffect, useRef, useState } from 'react';
import { albumSceneSchema, type AlbumScene } from '@laifos/core';
import { useOptionalVault } from '../vault/vaultAccess';

const empty: AlbumScene = {
  id: 'album-scene',
  background: 'green',
  stickers: [],
  updatedAt: new Date().toISOString(),
};

let preview = empty;

export function useScene() {
  const vault = useOptionalVault();
  const getRepo = vault?.getRepo;
  const [scene, set] = useState<AlbumScene>(getRepo ? empty : preview);
  const [state, status] = useState<'ready' | 'loading' | 'saving' | 'failed'>(getRepo ? 'loading' : 'ready');
  const saving = useRef(false);
  const [error, report] = useState('');
  useEffect(() => {
    if (!getRepo) return;
    let active = true;
    status('loading');
    void Promise.resolve()
      .then(() => (active ? getRepo().get('album_scene', albumSceneSchema, 'album-scene') : undefined))
      .then((item) => {
        if (!active) return;
        set(item ?? empty);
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
    if (saving.current || state !== 'ready') return false;
    saving.current = true;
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
      saving.current = false;
      status('ready');
    }
  }
  return { scene, save, state, error };
}
