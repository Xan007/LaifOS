import type { PetBehaviorConfig } from '@laifos/entities';
import { observeSurfaces } from './placement';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePlatform, type PetAction, type DesktopPetPayload } from '@laifos/platform';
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
    const sheet = new OffscreenCanvas(bitmap.width, bitmap.height);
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
      const raster = await sheet.convertToBlob({ type: 'image/png' });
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

export async function visual(
  p: EntityProfile,
  load: (c: NonNullable<EntityProfile['clips']['idle']>) => Promise<string>,
): Promise<DesktopPetPayload> {
  const { id, name, movementMode, autonomyLevel, respectDespejar, elasticity } = p;
  const spritesheet: DesktopPetPayload['spritesheet'] = [];
  for (const c of Object.values(p.clips)) {
    const { state, frameWidth, frameHeight, frameCount, fps, loop } = c;
    spritesheet.push({ state, frameWidth, frameHeight, frameCount, fps, loop, data: await load(c) });
  }
  return {
    id,
    name,
    movementMode,
    autonomyLevel,
    respectDespejar,
    elasticity,
    size: p.scale,
    sleeping: !!p.sleeping,
    phrases: p.dialogues,
    spritesheet,
  };
}
function theme() {
  const root = document.documentElement;
  const css = getComputedStyle(root);
  return {
    dark: root.classList.contains('dark'),
    hue: Number(css.getPropertyValue('--hue-a')),
    aura: Number(css.getPropertyValue('--hue-b')),
    intensity: Number(css.getPropertyValue('--grad-intensity')),
  };
}
export function desktopOwnsStage(runtime: string, visible: boolean, unlocked: boolean) {
  return runtime === 'desktop' && visible && unlocked;
}
export function onPetLock(signal: AbortSignal, cache: Map<string, Promise<string>>, close: () => void) {
  const reset = () => {
    cache.clear();
    close();
  };
  signal.addEventListener('abort', reset, { once: true });
  return () => signal.removeEventListener('abort', reset);
}
export function useDesktopPet(
  repo: DrawingStore | null,
  profiles: EntityProfile[],
  clear: boolean,
  typing: boolean,
  opts: PetBehaviorConfig,
  action: (id: string, a: PetAction) => void,
) {
  const { runtime, windowControl: control } = usePlatform();
  const [visible] = usePetPreference();

  const [ready, setReady] = useState(0);
  const [palette, setPalette] = useState('');
  const desktop = desktopOwnsStage(runtime, visible, !!repo);
  const show = desktop && profiles.length > 0;
  const [paused, pause] = useState(false);
  useEffect(() => {
    if (!show) {
      pause(false);
      return;
    }
    return control.petSignal?.('paused', pause);
  }, [control, show]);
  useEffect(() => {
    if (!ready || paused || !show || !opts.dom || !repo) return;
    return observeSurfaces((surfaces) => {
      if (!repo.signal.aborted) void control.petDom?.(surfaces).catch(() => undefined);
    });
  }, [show, ready, paused, repo, opts.dom, control]);
  const latest = useRef({ action, typing });
  latest.current = { action, typing };
  const cache = useRef(new Map<string, Promise<string>>());
  useEffect(() => control.onPetRequest?.(() => setEnabled(!enabled())), [control]);
  useEffect(() => {
    if (!show || !repo) return;
    let live = true;
    const reset = () => {
      if (!live) return;
      live = false;
      cache.current.clear();
      setReady(0);
      void control.clearDesktopPetSession().catch(() => undefined);
    };
    const stop = control.onPetReady?.(() => {
      if (live) setReady((n) => n + 1);
    });
    const off = control.petSignal?.('action', ([id, a]) => {
      if (live) latest.current.action(id, a);
    });
    let paletteTimer = 0;
    const observer = new MutationObserver(() => {
      clearTimeout(paletteTimer);
      paletteTimer = window.setTimeout(() => setPalette(JSON.stringify(theme())), 100);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
    const unbind = onPetLock(repo.signal, cache.current, reset);
    window.addEventListener('pagehide', reset);
    void control.toggleDesktopPetOverlay(true).catch(() => {
      if (live) setEnabled(false);
    });
    return () => {
      stop?.();
      off?.();
      observer.disconnect();
      clearTimeout(paletteTimer);
      unbind();
      window.removeEventListener('pagehide', reset);
      reset();
    };
  }, [show, repo, control]);
  useEffect(() => {
    if (!show || !ready || !repo) return;
    let live = true;
    const used = new Set<string>();
    const send = async () => {
      const entities = [];
      for (const p of profiles) {
        if (!live || repo.signal.aborted) return;
        entities.push(
          await visual(p, (c) => {
            if (!live) throw Error();
            repo.signal.throwIfAborted();
            const key = c.spriteBlobId;
            used.add(key);
            let data = cache.current.get(key);
            if (!data) {
              data = sprite(repo, c);
              cache.current.set(key, data);
              void data.catch(() => {
                if (cache.current.get(key) === data) cache.current.delete(key);
              });
            }
            return data;
          }),
        );
      }
      if (!live || repo.signal.aborted) return;
      for (const key of cache.current.keys()) if (!used.has(key)) cache.current.delete(key);
      await control.syncDesktopPetVisual({
        entities,
        clear,
        typing: latest.current.typing,
        options: opts,
        theme: theme(),
      });
    };
    let retry = 0;
    const sync = (remaining: number) => {
      void send().catch(() => {
        if (!live || repo.signal.aborted) return;
        if (!remaining) setEnabled(false);
        else retry = window.setTimeout(() => sync(remaining - 1), 350);
      });
    };
    sync(2);
    return () => {
      live = false;
      clearTimeout(retry);
    };
  }, [show, ready, repo, control, profiles, opts, palette, clear]);
  useEffect(() => {
    if (!show || !repo) return;
    return subscribe((event) => {
      if (repo.signal.aborted) return;
      const { type } = event;
      if (type === 'entity:command') {
        const { id, action } = event.payload;
        for (const kind of ['celebrate', 'jump', 'left', 'right', 'sleep', 'wake'] as const)
          if (action === kind) void control.sendDesktopPetReaction({ kind, id });
        return;
      }
      if (type === 'ui:despejar' || type === 'app:view_changed') return;
      const kind =
        type === 'emotion:checkin'
          ? event.payload.valence === 'draining'
            ? 'comfort'
            : event.payload.valence === 'grounding'
              ? 'happy'
              : 'emotion:checkin'
          : type === 'journal:typing'
            ? event.payload.active
              ? 'journal:typing'
              : 'journal:idle'
            : type === 'plan:step_done'
              ? 'plan:step'
              : type;
      void control.sendDesktopPetReaction({ kind }).catch(() => undefined);
    });
  }, [show, repo, control]);
  return desktop;
}
