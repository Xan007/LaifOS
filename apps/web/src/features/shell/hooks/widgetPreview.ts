import type { EncryptedRepo } from '@laifos/core';
import type { EntityProfile } from '@laifos/entities';

export async function widgetPreview(repo: EncryptedRepo, clip: NonNullable<EntityProfile['clips']['idle']>) {
  const bytes = await repo.getBlob(clip.spriteBlobId);
  try {
    repo.signal.throwIfAborted();
    if (bytes.length > 8 * 1024 * 1024) throw Error();
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
    const canvas = document.createElement('canvas');
    try {
      repo.signal.throwIfAborted();
      if (image.width !== clip.frameWidth * clip.frameCount || image.height !== clip.frameHeight)
        throw Error();
      canvas.width = canvas.height = 80;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw Error();
      ctx.drawImage(image, 0, 0, clip.frameWidth, clip.frameHeight, 0, 0, 80, 80);
      return canvas.toDataURL('image/png');
    } finally {
      image.close();
      canvas.width = 0;
    }
  } finally {
    bytes.fill(0);
  }
}
