import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePlatform } from '@laifos/platform';
import type { EntityProfile } from '@laifos/entities';
import type { DrawingStore } from './project';
import { subscribe } from '../../lib/events';

const key = 'laifos-show-desktop-pet';
const changed = 'laifos-pet-change';
function listen(fn: () => void) {
  window.addEventListener(changed, fn);
  return () => window.removeEventListener(changed, fn);
}
function enabled() {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}
function setEnabled(next: boolean) {
  try {
    localStorage.setItem(key, next ? '1' : '0');
    window.dispatchEvent(new Event(changed));
  } catch {
    return;
  }
}
export function usePetPreference() {
  return [useSyncExternalStore(listen, enabled, () => false), setEnabled] as const;
}

// Re-encode pixels only. Never forward stored bytes, metadata, project layers or references.
async function sprite(repo: DrawingStore, clip: NonNullable<EntityProfile['clips']['idle']>) {
  const bytes = await repo.getBlob(clip.spriteBlobId);
  try {
    if (repo.signal.aborted || bytes.length > 8 * 1024 * 1024) throw Error();
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
    const sheet = new OffscreenCanvas(128 * clip.frameCount, 128);
    try {
      if (
        repo.signal.aborted ||
        bitmap.width !== clip.frameWidth * clip.frameCount ||
        bitmap.height !== clip.frameHeight
      )
        throw Error();
      const context = sheet.getContext('2d');
      if (!context) throw Error();
      context.drawImage(bitmap, 0, 0, sheet.width, sheet.height);
      const raster = await sheet.convertToBlob({ type: 'image/webp', quality: 0.9 });
      repo.signal.throwIfAborted();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reader.onabort = () => reject(Error());
        reader.readAsDataURL(raster);
      });
    } finally {
      bitmap.close();
      sheet.width = 0;
    }
  } finally {
    bytes.fill(0);
  }
}

export function useDesktopPet(repo: DrawingStore | null, profile?: EntityProfile) {
  const { runtime, windowControl: control } = usePlatform();
  const [visible] = usePetPreference();
  const [ready, setReady] = useState(false);
  const show = runtime === 'desktop' && visible && !!profile?.clips.idle && !!repo;
  useEffect(() => control.onPetRequest?.(() => setEnabled(!enabled())), [control]);
  useEffect(() => {
    if (!show || !repo) return;
    let live = true;
    const clear = () => {
      live = false;
      setReady(false);
      void control.clearDesktopPetSession().catch(() => undefined);
    };
    const stop = control.onPetReady?.(() => {
      if (live) setReady(true);
    });
    repo.signal.addEventListener('abort', clear, { once: true });
    window.addEventListener('pagehide', clear);
    void control.toggleDesktopPetOverlay(true).catch(() => {
      if (live) setEnabled(false);
    });
    return () => {
      stop?.();
      repo.signal.removeEventListener('abort', clear);
      window.removeEventListener('pagehide', clear);
      if (live) clear();
    };
  }, [control, show, repo]);
  useEffect(() => {
    const clip = profile?.clips.idle;
    if (!ready || !show || !repo || !profile || !clip) return;
    let live = true;
    void sprite(repo, clip)
      .then((spriteDataUrl) => {
        if (live && !repo.signal.aborted)
          return control.syncDesktopPetVisual({
            name: profile.name,
            movementMode: profile.movementMode,
            spriteDataUrl,
            frames: clip.frameCount,
            fps: clip.fps,
          });
      })
      .catch(() => {
        if (live) setEnabled(false);
      });
    const stop = subscribe(({ type }) => {
      if (repo.signal.aborted) return;
      const kind = type === 'plan:step_done' || type === 'plan:completed' ? 'plan:step' : type;
      if (
        kind === 'habit:positive' ||
        kind === 'habit:negative' ||
        kind === 'emotion:checkin' ||
        kind === 'plan:step' ||
        kind === 'journal:saved'
      ) {
        void control.sendDesktopPetReaction({ kind }).catch(() => undefined);
      }
    });
    return () => {
      live = false;
      stop();
    };
  }, [ready, show, control, profile, repo]);
}
