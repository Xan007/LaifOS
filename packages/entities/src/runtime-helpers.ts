import type { EntityProfile, EntityState } from "./schemas.ts";

export const sizes = { sm: 48, md: 72, lg: 96 };

export function resolveClip(profile: EntityProfile, state: EntityState) {
  return profile.clips[state] ?? profile.clips.idle!;
}

export function capVelocity(v: number): number {
  return Math.max(-1050, Math.min(1050, v));
}
