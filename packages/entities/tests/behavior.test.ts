import { it, expect } from 'vitest';
import {
  behaviors,
  customize,
  PetBehaviorConfig,
  RuntimeEngine,
  starterDraft,
  PetWorld,
  type PetSurface,
} from '../src/index.ts';
import { Body } from '../src/physics.ts';
it('keeps presets immutable and tracks custom overrides', () => {
  expect(Object.values(behaviors).map((b) => PetBehaviorConfig.parse(b).speechFrequency)).toEqual([
    'silent',
    'low',
    'normal',
    'often',
  ]);
  expect(customize(behaviors.live, { social: false }).preset).toBe('custom');
  expect(behaviors.live.social).toBe(true);
  expect(behaviors.calm.blocks).toBe(false);
  expect(behaviors.maximum.blocks).toBe(true);
});
it('lands on successively higher ledges and falls after removal', () => {
  const body = new Body();
  body.x = 0.2;
  const platforms: PetSurface[] = [];
  const b = { width: 700, height: 650, top: 0, dock: 0, platforms };
  for (const kind of ['laifos_dom', 'window', 'app_block'] as const) {
    platforms.unshift({
      id: platforms.length + 1,
      kind,
      left: 90,
      right: 480,
      top: 550 - platforms.length * 100,
    });
    expect(body.hop(b, 72, 1)).toBe(true);
    for (let i = 0; i < 90; i++) body.advance(1 / 60, b, 72, false, false);
    expect(body.support?.kind).toBe(kind);
  }
  platforms.length = 0;
  body.follow(b, 72);
  body.advance(1 / 60, b, 72, false, false);
  expect(body.vy).toBeGreaterThan(0);
});
it('keeps silence for events, alternates direct replies and reserves speech', () => {
  const e = new RuntimeEngine(starterDraft('trazos', 'test', ''));
  const b = { width: 640, height: 480, top: 0, dock: 0 };
  e.behavior = customize(behaviors.calm, { speechFrequency: 'silent' });
  e.handle({ type: 'habit:positive' });
  expect(e.tick(16, b).line).toBe('');
  e.pet();
  const first = e.tick(16, b).line;
  expect(first).toBeTruthy();
  e.pet();
  expect(e.tick(16, b).line).not.toBe(first);
  const world = new PetWorld();
  expect(world.claim(e, 10)).toBe(true);
  expect(world.claim(new RuntimeEngine(starterDraft('mote', 'two', '')), 11)).toBe(false);
});
