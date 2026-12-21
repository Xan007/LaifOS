import { EntityProfile, EntityState } from '@laifos/entities';
import type { EncryptedRepo } from '@laifos/core';
import type { Book, Layer, Sequence } from './types';
import { canvas, context, composite, frame, visible } from './canvas';

function encode(sheet: Layer, quality = 0.82) {
  return new Promise<Blob>((resolve, reject) =>
    sheet.toBlob((blob) => (blob ? resolve(blob) : reject(Error())), 'image/webp', quality),
  );
}
async function pack(seq: Sequence, baseQuality = 0.8) {
  const images: string[] = [];
  const ids = new Map<Layer, number>();
  function index(layer: Layer, isBase: boolean) {
    if (!ids.has(layer)) {
      ids.set(layer, images.length);
      images.push(isBase ? layer.toDataURL('image/webp', baseQuality) : layer.toDataURL());
    }
    return ids.get(layer)!;
  }
  const frames = seq.frames.map(({ art: { ink, body, base, linked } }) => ({
    ink: index(ink, false),
    body: body && index(body, false),
    linked,
    base: base && { ...base, image: index(base.image, true) },
  }));
  const stream = new Blob([JSON.stringify({ images, frames })])
    .stream()
    .pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function unpack(bytes: Uint8Array) {
  const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const data = (await new Response(stream).json()) as {
    images: string[];
    frames: {
      ink: number;
      body?: number;
      linked: boolean;
      base?: {
        image: number;
        x: number;
        y: number;
        angle: number;
        zoom: number;
      };
    }[];
  };
  if (data.images.length > 189 || !data.frames.length || data.frames.length > 63) throw Error();
  const layers = await Promise.all(
    data.images.map(async (src) => {
      if (!src.startsWith('data:image/png;base64,') && !src.startsWith('data:image/webp;base64,'))
        throw Error();
      const img = new Image();
      img.src = src;
      await img.decode();
      const layer = canvas();
      context(layer).drawImage(img, 0, 0);
      return layer;
    }),
  );
  return data.frames.map(({ ink, body, base, linked }) =>
    frame({
      body: body === undefined ? undefined : layers[body],
      ink: layers[ink],
      base: base && { ...base, image: layers[base.image] },
      linked,
    }),
  );
}
export type DrawingStore = Pick<EncryptedRepo, 'signal' | 'getBlob' | 'putBlob'> &
  Partial<Pick<EncryptedRepo, 'put'>>;
export async function openBook(repo: DrawingStore, profile: EntityProfile) {
  const book: Book = {};
  for (const clip of Object.values(profile.clips)) {
    const bytes = await repo.getBlob(clip.projectBlobId ?? clip.spriteBlobId);
    try {
      const frames = clip.projectBlobId ? await unpack(bytes) : [];
      if (!clip.projectBlobId) {
        const sheet = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
        try {
          for (let i = 0; i < clip.frameCount; i++) {
            const ink = canvas();
            context(ink).drawImage(
              sheet,
              i * clip.frameWidth,
              0,
              clip.frameWidth,
              clip.frameHeight,
              0,
              0,
              256,
              256,
            );
            frames.push(frame({ ink, linked: false }));
          }
        } finally {
          sheet.close();
        }
      }
      repo.signal.throwIfAborted();
      book[clip.state] = { fps: clip.fps, loop: clip.loop, frames };
    } finally {
      bytes.fill(0);
    }
  }
  return book;
}
export async function saveBook(
  repo: DrawingStore,
  profile: EntityProfile,
  book: Book,
  original: Book,
  persist = true,
) {
  const clips: EntityProfile['clips'] = {};
  if (!book.idle?.frames.some((f) => visible(f.art)))
    throw Error('Dibuja o añade una foto en Reposo para guardar.');
  if (!profile.name.trim()) throw Error('Elige un nombre en Personalidad.');
  for (const state of EntityState.options) {
    const sequence = book[state];
    if (!sequence) continue;
    if (sequence === original[state] && profile.clips[state]) {
      clips[state] = profile.clips[state];
      continue;
    }
    const { frames, fps, loop } = sequence;
    if (persist && !frames.some((f) => visible(f.art))) continue;
    const sheet = canvas(256 * frames.length);
    frames.forEach(({ art }, i) => context(sheet).drawImage(composite(art), i * 256, 0));
    const spriteBlobId = crypto.randomUUID(),
      projectBlobId = crypto.randomUUID();
    const sprite = new Uint8Array(await (await encode(sheet)).arrayBuffer());
    try {
      await repo.putBlob(spriteBlobId, sprite);
    } finally {
      sprite.fill(0);
      sheet.width = 0;
    }
    let project = await pack(sequence, 0.8);
    if (project.byteLength > 4.2 * 1024 * 1024) {
      project.fill(0);
      project = await pack(sequence, 0.56);
    }
    try {
      await repo.putBlob(projectBlobId, project);
    } finally {
      project.fill(0);
    }
    clips[state] = {
      state,
      frameCount: frames.length,
      fps,
      loop,
      frameWidth: 256,
      frameHeight: 256,
      spriteBlobId,
      projectBlobId,
    };
  }
  const result = EntityProfile.parse({
    ...profile,
    clips,
    updatedAt: new Date().toISOString(),
  });
  if (persist && repo.put)
    await repo.put('entity', EntityProfile, result, {
      updatedAt: result.updatedAt,
      expectedIv: profile.clips.idle ? undefined : null,
    });
  return result;
}
