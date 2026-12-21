import { z } from 'zod';
export const EntityState = z.enum([
  'idle',
  'walk',
  'happy',
  'celebrate',
  'focus',
  'sleep',
  'dragged',
  'comfort',
  'wave',
  'curious',
  'sit',
  'peek',
  'annoyed',
]);
export type EntityState = z.infer<typeof EntityState>;
const id = z.string().regex(/^[\w-]{1,100}$/);
export const AnimationClip = z.object({
  state: EntityState,
  fps: z.number().int().min(1).max(16),
  loop: z.boolean(),
  frameCount: z.number().int().positive().max(63),
  frameWidth: z.number().int().positive().max(256),
  frameHeight: z.number().int().positive().max(256),
  spriteBlobId: id,
  projectBlobId: id.optional(),
});
export type AnimationClip = z.infer<typeof AnimationClip>;
export const EntityTrigger = z.enum([
  'app:unlocked',
  'habit:positive',
  'plan:step_done',
  'plan:completed',
  'journal:saved',
  'touch',
  'poke',
  'annoyed',
  'ambient',
]);
export type EntityTrigger = z.infer<typeof EntityTrigger>;
export const EntityDialogueRule = z.object({
  trigger: EntityTrigger,
  lines: z.array(z.string().max(120)).max(12),
});
export type EntityDialogueRule = z.infer<typeof EntityDialogueRule>;
export const EntityProfile = z.object({
  id,
  name: z.string().trim().min(1).max(60),
  active: z.boolean(),
  sleeping:z.boolean().optional(),
  movementMode: z.enum(['wander', 'perch', 'stationary']).default('wander'),
  elasticity: z.enum(['light', 'soft']).optional(),
  scale: z.enum(['sm', 'md', 'lg']),
  autonomyLevel: z.enum(['quiet', 'balanced', 'lively']),
  respectDespejar: z.boolean(),
  clips: z
    .record(EntityState, AnimationClip)
    .refine((c) => !!c.idle && Object.entries(c).every(([key, value]) => key === value.state)),
  dialogues: z.array(EntityDialogueRule).max(12),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  hiddenUntil: z.string().datetime().optional(),
  deletedAt: z.string().datetime().nullish(),
});
export type EntityProfile = z.infer<typeof EntityProfile>;
export function blobIds(profiles: EntityProfile[]) {
  return [
    ...new Set(
      profiles.flatMap((profile) =>
        Object.values(profile.clips).flatMap((clip) =>
          clip.projectBlobId ? [clip.spriteBlobId, clip.projectBlobId] : [clip.spriteBlobId],
        ),
      ),
    ),
  ];
}
export function packClip(clip: AnimationClip) {
  return JSON.stringify(AnimationClip.parse(clip));
}
export function unpackClip(data: string) {
  return AnimationClip.parse(JSON.parse(data));
}
