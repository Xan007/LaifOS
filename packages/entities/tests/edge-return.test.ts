import { expect, it } from 'vitest';
import { RuntimeEngine, behaviors } from '../src/index.ts';
import { mobile, pc, profile } from './runtime-collisionFixtures.ts';

it.each([pc, mobile])('limits movement during autosave at $width px', bounds => {
  const entity = new RuntimeEngine(profile, 0.55);
  const initial = entity.tick(0, bounds);
  entity.handle({ type: 'journal:typing', payload: { active: true } });
  const next = entity.tick(50, bounds);
  expect(Math.abs(next.x - initial.x)).toBeLessThanOrEqual(3.21);
});

it.each([0, 1])('leaves edge %i after focus even without jumps', edge => {
  const entity = new RuntimeEngine(profile, edge);
  entity.behavior = { ...behaviors.calm, jumps: false };
  entity.handle({ type: 'focus:started' });
  for (let i = 0; i < 80; i++) entity.tick(50, mobile);
  entity.handle({ type: 'focus:ended' });
  const path = Array.from({ length: 120 }, () => entity.tick(50, mobile).x);
  expect(path.some(x => x > 95 && x < 223)).toBe(true);
});

it('does not force a stationary companion to roam', () => {
  const entity = new RuntimeEngine({ ...profile, movementMode: 'stationary' }, 0);
  for (let i = 0; i < 200; i++) expect(entity.tick(50, mobile).x).toBe(0);
});
