import type { AnimationClip } from '@laifos/entities';
import { context } from './canvas';

type Dimensions = Pick<AnimationClip, 'frameWidth' | 'frameHeight' | 'frameCount'>;
// Hold the previous drawing across gaps, including gaps at the start of a clip.
export function inspectFrames(pixels: Uint8ClampedArray, clip: Dimensions) {
  const { frameWidth: w, frameHeight: h, frameCount: count } = clip;
  const frames = Array<number>(count).fill(-1);
  let bottom = -1;
  for (let frame = 0; frame < count; frame++) {
    for (let y = h - 1; y >= 0 && frames[frame] === -1; y--) {
      const start = (y * count + frame) * w * 4;
      for (let i = start + 3; i < start + w * 4; i += 4) {
        if (pixels[i] <= 12) continue;
        frames[frame] = frame;
        bottom = Math.max(bottom, y);
        break;
      }
    }
  }
  if (bottom === -1) return;
  let previous = frames.find((n) => n >= 0)!;
  for (let i = 0; i < frames.length; i++) {
    if (frames[i] >= 0) previous = i;
    else frames[i] = previous;
  }
  // Use a shared ink envelope so the bubble does not bob between frames.
  let top = 0;
  const stride = w * count * 4;
  outer: for (; top <= bottom; top++) {
    for (let i = top * stride + 3; i < (top + 1) * stride; i += 4) {
      if (pixels[i] > 12) break outer;
    }
  }
  const margin = h - bottom - 1;
  return { frames, margin, headroom: (top + margin) / h };
}
export function readSprite(image: ImageBitmap, clip: AnimationClip) {
  const strip = document.createElement('canvas');
  strip.width = clip.frameWidth * clip.frameCount;
  strip.height = clip.frameHeight;
  try {
    const ctx = context(strip);
    ctx.drawImage(image, 0, 0);
    const data = inspectFrames(ctx.getImageData(0, 0, strip.width, strip.height).data, clip);
    if (data) return { ...data, image, clip };
  } finally {
    strip.width = 0;
  }
}
export type Sprite = NonNullable<ReturnType<typeof readSprite>>;
