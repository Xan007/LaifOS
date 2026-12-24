import { z } from 'zod';
export const PetBehaviorConfig = z.object({
  preset: z.enum(['minimal', 'calm', 'live', 'maximum', 'custom']),
  dom: z.boolean(),
  shelves: z.boolean(),
  blocks: z.boolean(),
  visualEdges: z.boolean().default(false),
  debugPlatforms: z.boolean().default(false),
  activity: z.enum(['quiet', 'balanced', 'lively']),
  jumps: z.boolean(),
  social: z.boolean(),
  drag: z.boolean(),
  speechFrequency: z.enum(['silent', 'low', 'normal', 'often']),
  reactions: z.boolean(),
  presence: z.boolean(),
  reminder: z.boolean(),
  autoPause: z.boolean(),
});
export type PetBehaviorConfig = z.infer<typeof PetBehaviorConfig>;
const calm: PetBehaviorConfig = {
  preset: 'calm',
  dom: true,
  shelves: true,
  blocks: false,
  visualEdges: false,
  debugPlatforms: false,
  activity: 'balanced',
  jumps: true,
  social: true,
  drag: true,
  speechFrequency: 'low',
  reactions: true,
  presence: false,
  reminder: false,
  autoPause: true,
};
const live: PetBehaviorConfig = {
  ...calm,
  preset: 'live',
  blocks: true,
  visualEdges: true,
  reminder: true,
  speechFrequency: 'normal',
};
export const behaviors = {
  minimal: {
    ...calm,
    preset: 'minimal',
    dom: false,
    shelves: false,
    activity: 'quiet',
    jumps: false,
    social: false,
    speechFrequency: 'silent',
    reactions: false,
  },
  calm,
  live,
  maximum: { ...live, preset: 'maximum', activity: 'lively', speechFrequency: 'often' },
} satisfies Record<string, PetBehaviorConfig>;
export function customize(config: PetBehaviorConfig, patch: Partial<PetBehaviorConfig>): PetBehaviorConfig {
  return { ...config, ...patch, preset: 'custom' };
}
export type PetSurface = {
  id: number;
  left: number;
  right: number;
  top: number;
  bottom?: number;
  kind: 'taskbar' | 'laifos_dom' | 'window' | 'app_block' | 'visual_edge';
  owner?: number;
  axis?: 'x' | 'y';
  role?: 'floor' | 'wall';
  confidence?: number;
};
