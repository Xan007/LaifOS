import { base, canvas, context } from './canvas';
import type { Base } from './types';

const MAX_FRAMES = 24;

interface ImageDecoderLike {
  completed: Promise<void>;
  tracks: {
    ready: Promise<void>;
    selectedTrack: { frameCount: number } | null;
  };
  decode(options: { frameIndex: number }): Promise<{
    image: VideoFrame;
  }>;
  close(): void;
}

type ImageDecoderCtor = new (init: { data: BufferSource; type: string }) => ImageDecoderLike;

function fitToCanvas(source: CanvasImageSource, width: number, height: number): Base {
  const ratio = 256 / Math.max(width || 1, height || 1);
  const w = width * ratio;
  const h = height * ratio;
  const c = canvas();
  context(c).drawImage(source, (256 - w) / 2, (256 - h) / 2, w, h);
  return base(c);
}

function inferMimeType(blob: Blob, url?: string): string {
  if (blob.type && blob.type !== 'application/octet-stream') return blob.type;
  const target = (url ?? '').toLowerCase();
  if (target.includes('.gif')) return 'image/gif';
  if (target.includes('.webp')) return 'image/webp';
  if (target.includes('.jpg') || target.includes('.jpeg')) return 'image/jpeg';
  return 'image/png';
}

export async function decodeMediaFrames(
  blob: Blob,
  mimeHint?: string,
): Promise<{ frames: Base[]; fps: number }> {
  const type = inferMimeType(blob, mimeHint);
  const DecoderCtor = (globalThis as unknown as { ImageDecoder?: ImageDecoderCtor }).ImageDecoder;

  if (DecoderCtor && (type === 'image/gif' || type === 'image/webp')) {
    let decoder: ImageDecoderLike | undefined;
    try {
      const bytes = await blob.arrayBuffer();
      decoder = new DecoderCtor({ data: bytes, type });
      await decoder.tracks.ready;
      const track = decoder.tracks.selectedTrack;
      const rawCount = track?.frameCount ?? 1;
      const count = Math.min(rawCount, MAX_FRAMES);

      if (count > 1) {
        const frames: Base[] = [];
        let totalDurationUs = 0;
        const step = rawCount > MAX_FRAMES ? rawCount / MAX_FRAMES : 1;

        for (let i = 0; i < count; i++) {
          const sourceIndex = Math.min(rawCount - 1, Math.floor(i * step));
          const { image } = await decoder.decode({ frameIndex: sourceIndex });
          try {
            const w = image.displayWidth || image.codedWidth;
            const h = image.displayHeight || image.codedHeight;
            frames.push(fitToCanvas(image, w, h));
            totalDurationUs += (image.duration ?? 100_000) * step;
          } finally {
            image.close();
          }
        }

        const avgSeconds = totalDurationUs / 1_000_000 / Math.max(1, frames.length);
        const rawFps = avgSeconds > 0 ? Math.round(1 / avgSeconds) : 8;
        const fps = Math.max(1, Math.min(16, rawFps));
        return { frames, fps };
      }
    } catch {
      // Fall back to static single-frame decoding below.
    } finally {
      decoder?.close();
    }
  }

  const bitmap = await createImageBitmap(blob);
  try {
    return {
      frames: [fitToCanvas(bitmap, bitmap.width, bitmap.height)],
      fps: 6,
    };
  } finally {
    bitmap.close();
  }
}

export async function importMediaFromUrl(url: string): Promise<{ frames: Base[]; fps: number }> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`No se pudo descargar el archivo (HTTP ${response.status}).`);
  }
  const blob = await response.blob();
  return decodeMediaFrames(blob, url);
}
