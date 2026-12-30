import { z } from 'zod';
import { isoTimestampSchema } from './common.ts';

const image = z
  .string()
  .max(14000000)
  .refine(
    (source) =>
      /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/]+={0,2}$/i.test(source) ||
      /^\/(?:stickers|covers)\/[a-z-]+\.jpg$/.test(source) ||
      /^https:\/\//i.test(source),
  );
const sticker = z.object({
  id: z.string().min(1),
  src: image,
  link: z.enum(['plans', 'jar', 'moves', 'trees', 'journal']).optional(),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  width: z.number().min(12).max(65),
  angle: z.number().min(-180).max(180),
});
export const albumSceneSchema = z.object({
  id: z.literal('album-scene'),
  updatedAt: isoTimestampSchema,
  background: z.string().max(32),
  custom: image.optional(),
  order: z.array(z.string()).optional(),
  stickers: z.array(sticker),
});
export type AlbumScene = z.infer<typeof albumSceneSchema>;
