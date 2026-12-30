import '@fontsource/patrick-hand/latin-400.css';
import { DesktopWorld } from '../desktopWorld';

import { useRef, useLayoutEffect, type RefObject } from 'react';
import { type PetWorld, type Bounds, RuntimeEngine, sizes, type EntityProfile } from '@laifos/entities';
import type { EncryptedRepo } from '@laifos/core';
import { subscribe } from '../../../lib/events';
import { context } from '../canvas';

import { readSprite, type Sprite } from '../sprite';
function bounds(): Bounds {
  const dock = document.querySelector('.mobile-dock')?.getBoundingClientRect();
  return {
    width: innerWidth,
    height: innerHeight,
    top: Math.max(0, document.querySelector('.app-frame>header')?.getBoundingClientRect().bottom ?? 0),
    dock: dock?.height ? Math.max(0, innerHeight - dock.top) : 0,
  };
}
export function useStage(
  repo: Pick<EncryptedRepo, 'signal' | 'getBlob'>,
  profile: EntityProfile,
  engine: RuntimeEngine,
  ref: RefObject<HTMLButtonElement | null>,
  menu: boolean,
  world: PetWorld,
) {
  const paused = useRef(menu);
  // Profile changes may arrive while the next bitmap is decoding.
  // Only discard the last painted frame on unmount, identity change or vault lock.
  useLayoutEffect(() => {
    const node = ref.current!;
    const erase = () => {
      node.hidden = true;
      node.querySelector('canvas')!.width = 0;
      node.querySelector('span')!.textContent = '';
    };
    return erase;
  }, [profile.id, ref]);
  useLayoutEffect(() => {
    paused.current = menu;
  }, [menu]);
  useLayoutEffect(() => {
    if (repo.signal.aborted) {
      ref.current!.hidden = true;
      return;
    }
    engine.configure(profile);
    engine.claimSpeech = () => world.claim(engine, performance.now());
    const desktop = world instanceof DesktopWorld ? world : null;
    if (desktop) {
      engine.desktop = true;
      engine.away = desktop.away;
      desktop.pets.set(profile.id, { engine, size: sizes[profile.scale] });
    }
    const button = ref.current!,
      canvas = button.querySelector('canvas')!,
      line = button.querySelector('span')!;
    let bubbleHeight = 0, bubbleWidth = 0;
    const measure = new ResizeObserver(() => {
      bubbleWidth = line.offsetWidth;
      bubbleHeight = line.offsetHeight + 10;
    });
    const hearts = button.querySelector('svg')!;
    const images = new Map<string, Sprite>();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    measure.observe(line);
    let done = false,
      raf = 0,
      time = performance.now(),
      start = time,
      last = '',
      previous = -1,
      layout = 0;
    let b = bounds(),
      typing = false,
      lastSurfaceRev = -1;
    let dialog = false;
    const size = sizes[profile.scale];
    const idle = profile.clips.idle!;
    async function load() {
      for (const clip of [idle, ...Object.values(profile.clips).filter((c) => c.state !== 'idle')]) {
        if (done) return;
        const id = clip.spriteBlobId;
        if (images.has(id)) continue;
        let image: ImageBitmap | undefined;
        let bytes: Uint8Array | undefined;
        try {
          bytes = await repo.getBlob(id);
          if (done) return;
          image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
          if (done) return;
          const sprite = readSprite(image, clip);
          if (sprite) {
            images.set(id, sprite);
            image = undefined;
          }
        } catch {
          // Keep loading the other drawings even when this asset is unavailable.
        } finally {
          image?.close();
          bytes?.fill(0);
        }
      }
    }
    // Do not run a permanent frame loop when every sprite failed to decode.
    void load().then(() => {
      if (done || images.size) return;
      cancelAnimationFrame(raf);
      button.hidden = true;
      canvas.width = 0;
      delete button.dataset.state;
      line.textContent = '';
      unavailable = true;
    });
    const unsubscribe = subscribe((event) => {
      if (event.type === 'journal:typing') typing = event.payload.active;
      if (event.type === 'app:view_changed') typing = false;
      engine.handle(event);
      layout = 0;
    });
    const track = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') engine.pointer(e.clientX, e.clientY);
      else engine.activity();
    };
    window.addEventListener('pointermove', track);
    const activity = () => engine.activity();
    const refresh = () => {
      layout = 0;
    };
    let unavailable = false;
    let suspendedAt = document.hidden || desktop?.paused ? performance.now() : 0;
    let airborne = false;
    const resume = () => {
      const inactive = document.hidden || desktop?.paused;
      if (inactive && !suspendedAt) suspendedAt = performance.now();
      if (!inactive && suspendedAt) {
        start += performance.now() - suspendedAt;
        suspendedAt = 0;
      }
      cancelAnimationFrame(raf);
      if (done || unavailable || inactive) return;
      raf = requestAnimationFrame(step);
      time = performance.now();
      activity();
      refresh();
    };
    window.addEventListener('pet-resume', resume);
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('wheel', activity, { passive: true });
    window.addEventListener('pointerdown', activity);
    window.addEventListener('keydown', activity);
    window.addEventListener('resize', refresh);
    const scroll = () => {
      refresh();
      activity();
    };
    window.addEventListener('scroll', scroll, true);
    function step(now: number) {
      if (done || document.hidden || desktop?.paused) return;
      raf = requestAnimationFrame(step);
      const refreshLayout = now >= layout;
      if (refreshLayout) {
        layout = now + 180;
        b = desktop ? { width: innerWidth, height: innerHeight, top: 0, dock: 0 } : bounds();
        dialog = !!document.querySelector('[role=dialog],dialog[open],.pet-menu');
      }
      if (refreshLayout || world.surfaceRevision !== lastSurfaceRev) {
        lastSurfaceRev = world.surfaceRevision;
        b.platforms = world.surfaces.filter((s) =>
          s.axis === 'y'
            ? (s.bottom ?? s.top) > b.top + size && s.top < b.height - b.dock
            : s.top >= b.top + size && s.top < b.height - b.dock,
        );
      }
      engine.behavior = world.behavior;
      const pose = engine.tick(paused.current ? 0 : Math.max(0, Math.min(50, now - time)), b, reduced.matches);
      time = now;
      const sprite =
        images.get(pose.clip.spriteBlobId) ?? images.get(idle.spriteBlobId) ?? images.values().next().value;
      if (!sprite) {
        button.hidden = pose.hidden || !button.dataset.state;
        return;
      }
      const { image, clip, margin, frames } = sprite;
      const left = pose.x,
        y = pose.y;
      const editing = document.activeElement?.matches('input,textarea,[contenteditable=true]');
      world.update(
        engine,
        left,
        y,
        size,
        paused.current,
        now,
        !dialog && !editing && (!!desktop || document.hasFocus()) && !document.hidden,
        reduced.matches,
        b.width,
        b.height - b.dock,
      );
      const scene = world.sceneFor(engine);
      if (button.dataset.scene !== scene) button.dataset.scene = scene;
      if (button.dataset.supported !== String(pose.supported))
        button.dataset.supported = String(pose.supported);
      const poseName = pose.climbing ? 'climb' : pose.state;
      if (button.dataset.pose !== poseName) button.dataset.pose = poseName;
      if (button.hidden !== pose.hidden) button.hidden = pose.hidden;
      button.style.pointerEvents = typing ? 'none' : 'auto';
      const rx = Math.round(left * 2) / 2;
      const ry = Math.round(y * 2) / 2;
      button.style.transform = 'translate3d(' + rx + 'px,' + ry + 'px,0)';
      canvas.style.transform = pose.transform;
      hearts.style.opacity = pose.hearts < 0 ? '0' : String(1 - pose.hearts);
      hearts.style.transform = 'translateY(' + -pose.hearts * 36 + 'px)';
      if (last !== clip.state) {
        start = now;
        last = clip.state;
        previous = -1;
        if (canvas.width !== clip.frameWidth) canvas.width = clip.frameWidth;
        if (canvas.height !== clip.frameHeight) canvas.height = clip.frameHeight;
        button.dataset.state = last;
      }
      const elapsed = reduced.matches ? 0 : Math.floor((Math.max(0, now - start) * clip.fps) / 1000);
      const frame = frames[clip.loop ? elapsed % clip.frameCount : Math.min(elapsed, clip.frameCount - 1)];
      if (previous !== frame) {
        const ctx = context(canvas),
          w = canvas.width,
          h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(image, frame * w, 0, w, h, 0, margin, w, h);
        previous = frame;
      }
      const text = paused.current || dialog || editing ? '' : pose.line;
      if (pose.landed && airborne && !reduced.matches) {
        button.dataset.land = button.dataset.land === 'a' ? 'b' : 'a';
      }
      airborne = !pose.supported && y + size < b.height - b.dock - 2 && !pose.climbing;
      if (line.textContent !== text) {
        line.textContent = text;
        bubbleWidth = text ? line.offsetWidth : 0;
        bubbleHeight = text ? line.offsetHeight + 10 : 0;
      }
      const head = Math.round(size * sprite.headroom);
      if (!text) hearts.style.top = head - size * 0.32 + 'px';
      if (text) {
        const offset = Math.max(5 - left, Math.min((size - bubbleWidth) / 2, b.width - left - bubbleWidth - 5));
        line.style.left = offset + 'px';
        line.style.bottom = 'auto';
        const below = y + head - bubbleHeight < b.top + 4;
        line.dataset.below = String(below);
        line.style.setProperty('--tail', Math.max(10, Math.min(bubbleWidth - 16, size / 2 - offset)) + 'px');
        const target = below ? y + size + 10 : y + head - bubbleHeight;
        line.style.top = Math.max(4, Math.min(b.height - bubbleHeight, target)) - y + 'px';
        hearts.style.top = -(bubbleHeight + size * 0.28) + 'px';
      }
    }
    if (!desktop?.paused && !document.hidden) raf = requestAnimationFrame(step);
    function stop() {
      if (done) return;
      done = true;
      world.remove(engine);
      unsubscribe();
      cancelAnimationFrame(raf);
      images.forEach(({ image }) => image.close());
      images.clear();
      measure.disconnect();
      if (repo.signal.aborted) {
        canvas.width = 0;
        button.hidden = true;
        delete button.dataset.state;
      }
      line.textContent = '';
      window.removeEventListener('pointermove', track);
      desktop?.pets.delete(profile.id);
      window.removeEventListener('pet-resume', resume);
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('wheel', activity);
      window.removeEventListener('pointerdown', activity);
      window.removeEventListener('keydown', activity);
      window.removeEventListener('resize', refresh);
      window.removeEventListener('scroll', scroll, true);

      repo.signal.removeEventListener('abort', stop);
    }
    repo.signal.addEventListener('abort', stop);
    return stop;
  }, [engine, repo, profile, ref, world]);
}
export function dragTo(engine: RuntimeEngine, size: number, x: number, y: number, vx: number, vy: number) {
  const b = bounds();
  engine.drag(
    x / Math.max(1, b.width - size),
    (y - b.top) / Math.max(1, b.height - b.top - b.dock - size),
    vx,
    vy,
  );
}
