import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import type { EntityProfile, EntityState } from '@laifos/entities';
import type { DrawingStore } from '../../entities/project';
import { context } from '../../entities/canvas';
import { readSprite, type Sprite } from '../../entities/sprite';


function EntitySpriteCanvas({
  host,
  clipState,
  repo,
}: {
  host: EntityProfile;
  clipState: EntityState;
  repo: Pick<DrawingStore, 'getBlob' | 'signal'>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reduced = useReducedMotion();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || repo.signal.aborted) return;

    let cancelled = false;
    let raf = 0;
    let activeSprite: Sprite | undefined;
    let idleSprite: Sprite | undefined;

    const preferredClip = host.clips[clipState] ?? host.clips.idle;
    const idleClip = host.clips.idle;

    async function loadClip(clip: typeof preferredClip): Promise<Sprite | undefined> {
      if (!clip) return undefined;
      let bytes: Uint8Array | undefined;
      let bitmap: ImageBitmap | undefined;
      try {
        bytes = await repo.getBlob(clip.spriteBlobId);
        if (cancelled) return undefined;
        bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
        if (cancelled) return undefined;
        const sprite = readSprite(bitmap, clip);
        if (sprite) {
          bitmap = undefined;
          return sprite;
        }
      } catch {
        return undefined;
      } finally {
        bitmap?.close();
        bytes?.fill(0);
      }
      return undefined;
    }

    async function run() {
      const [primary, fallback] = await Promise.all([
        loadClip(preferredClip),
        idleClip && idleClip.spriteBlobId !== preferredClip?.spriteBlobId ? loadClip(idleClip) : Promise.resolve(undefined),
      ]);
      if (cancelled) {
        primary?.image.close();
        fallback?.image.close();
        return;
      }
      activeSprite = primary ?? fallback;
      idleSprite = fallback ?? primary;
      if (!activeSprite || !canvas) return;
      setReady(true);

      let current = activeSprite;
      let startedAt = performance.now();
      let lastFrame = -1;

      const draw = (now: number) => {
        if (cancelled || !current) return;
        const { clip, frames, image, margin } = current;
        if (canvas.width !== clip.frameWidth) canvas.width = clip.frameWidth;
        if (canvas.height !== clip.frameHeight) canvas.height = clip.frameHeight;

        const elapsed = reduced ? 0 : Math.floor(((now - startedAt) * clip.fps) / 1000);
        if (!reduced && !clip.loop && elapsed >= clip.frameCount && idleSprite && idleSprite !== current) {
          current = idleSprite;
          startedAt = now;
          lastFrame = -1;
          raf = window.requestAnimationFrame(draw);
          return;
        }
        const idx = clip.loop ? elapsed % clip.frameCount : Math.min(elapsed, clip.frameCount - 1);
        const frame = frames[idx] ?? 0;
        if (frame !== lastFrame) {
          const ctx = context(canvas);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(image, frame * canvas.width, 0, canvas.width, canvas.height, 0, margin, canvas.width, canvas.height);
          lastFrame = frame;
        }
        if (!reduced) {
          raf = window.requestAnimationFrame(draw);
        }
      };

      raf = window.requestAnimationFrame(draw);
    }

    setReady(false);
    void run();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      activeSprite?.image.close();
      if (idleSprite && idleSprite !== activeSprite) idleSprite.image.close();
      if (canvas) canvas.width = 0;
    };
  }, [host, clipState, repo, reduced]);

  return (
    <div className="arrival-host-wrap">
      <canvas ref={canvasRef} aria-hidden="true" className="arrival-host-canvas" hidden={!ready} />
      <span className="arrival-host-name">{host.name}</span>
    </div>
  );
}

export function ArrivalHost({ host, clip, repo }: {
  host: EntityProfile | null;
  clip: EntityState;
  repo?: Pick<DrawingStore, 'getBlob' | 'signal'> | null;
}) {
  if (!host || !repo) return null;
  return <EntitySpriteCanvas key={host.id} host={host} clipState={clip} repo={repo} />;
}
