import { it, expect, vi } from 'vitest';
import { RuntimeEngine, PetWorld } from '../src/index.ts';
import { profile, pc, mobile } from "./runtime-collisionFixtures.ts";
const button = { id: 1, left: 100, right: 260, top: 420, bottom: 464 };
const stage = { ...mobile, platforms: [button, { ...button, id: 2, top: 600, bottom: 601 }] };
it('catches a fast throw on the first ledge and follows it until removed', () => {
  const e = new RuntimeEngine({ ...profile, movementMode: 'perch' });
  e.drag(0.5, 0.03);
  e.release(0, 1000);
  for (let i = 0; i < 30; i++) e.tick(60, stage);
  expect(e.tick(0, stage)).toMatchObject({ supported: true, y: 348 });
  const moved = { ...button, top: 365, bottom: 409, left: 110, right: 270 };
  const pose = e.tick(16, { ...mobile, platforms: [moved] });
  expect(pose.y).toBeCloseTo(293);
  expect(pose.x).toBeCloseTo(169);
  for (let i = 0; i < 90; i++) e.tick(16, { ...mobile, platforms: stage.platforms.slice(1) });
  expect(e.tick(0, stage).y).toBeCloseTo(528);
});
it('can be placed on a button, jump and return without blocking quiet mode', () => {
  const e = new RuntimeEngine({ ...profile, movementMode: 'stationary' });
  e.drag(0.5, (442 - 36 - mobile.top) / (684 - mobile.top));
  e.release();
  expect(e.tick(16, stage)).toMatchObject({ supported: true, y: 348 });
  e.jump();
  expect(e.tick(32, stage).y).toBeLessThan(348);
  for (let i = 0; i < 90; i++) e.tick(16, stage);
  expect(e.tick(0, stage).supported).toBe(true);
  e.handle({ type: 'focus:started' });
  expect(e.tick(16, stage)).toMatchObject({ supported: false, y: 684, state: 'focus' });
});
it('hops through a reachable platform from below and lands on top', () => {
  const e = new RuntimeEngine(profile, 0.5);
  const poses = Array.from({ length: 100 }, () => e.tick(16, stage));
  expect(poses.some((p) => p.y < 528)).toBe(true);
  expect(poses.at(-1)?.y).toBeCloseTo(528);
});
it('misses ledges outside the footprint and respects reduced motion', () => {
  const e = new RuntimeEngine(profile);
  e.drag(0.05, 0.1);
  e.release();
  expect(e.tick(16, stage, true).y).toBe(684);
  e.drag(0.5, 0.1);
  e.release();
  expect(e.tick(16, stage, true).y).toBeCloseTo(348);
});

it('shares a speech cooldown, waits for inactivity and respects focus', () => {
  const a = new RuntimeEngine({ ...profile, dialogues: [{ trigger: 'ambient', lines: ['hey'] }] }),
    b = new RuntimeEngine(profile);
  const world = new PetWorld(() => 0);
  const update = (now: number, canTalk = true) => {
    world.update(a, 100, 728, 72, false, now, canTalk, false);
    world.update(b, 400, 728, 72, false, now, canTalk, false);
  };
  update(1);
  a.tick(76000, pc);
  b.tick(76000, pc);
  update(76000, false);
  expect(a.tick(0, pc).line).toBe('');
  update(76001);
  expect(a.tick(0, pc).line).toBeTruthy();
  expect(b.tick(0, pc).line).toBe('');
  a.activity();
  b.activity();
  update(77000);
  a.tick(80000, pc);
  b.tick(80000, pc);
  update(157000);
  expect(a.tick(0, pc).line).toBe('');
});
it('lets a drag interrupt a scuffle', () => {
  const a = new RuntimeEngine(profile),
    b = new RuntimeEngine(profile);
  const world = new PetWorld(() => 0.5);
  world.update(a, 100, 728, 72, false, 1, true, false);
  world.update(b, 180, 728, 72, false, 1, true, false);
  expect(world.invite(a, true)).toBe(true);
  world.update(a, 100, 728, 72, false, 650, true, false);
  expect(b.tick(16, pc).state).toBe('annoyed');
  a.drag(0.7, 0.3);
  world.update(a, 800, 200, 72, false, 700, true, false);
  expect(a.tick(16, pc).state).toBe('dragged');
  world.update(b, 180, 728, 72, false, 3400, true, false);
  expect(b.tick(2800, pc).state).not.toBe('annoyed');
});

it.each([pc, mobile])('explores empty space on $width without leaving the viewport', (b) => {
  const e = new RuntimeEngine(profile, 0.5);
  const poses = Array.from({ length: 1800 }, () => e.tick(64, b));
  const climbs = poses.filter((p) => p.climbing);
  expect(poses.findIndex((p) => p.climbing) * 64).toBeGreaterThanOrEqual(59936);
  expect(poses.filter((p, i) => p.climbing && !poses[i - 1]?.climbing)).toHaveLength(1);
  expect(climbs.length).toBeGreaterThan(30);
  expect(Math.min(...climbs.map((p) => p.y))).toBeLessThan(b.height * 0.45);
  expect(Math.max(...climbs.map((p) => p.x)) - Math.min(...climbs.map((p) => p.x))).toBeGreaterThan(40);
  expect(
    poses.every(
      (p) => p.x >= 0 && p.x + 72 <= b.width + 0.01 && p.y >= b.top && p.y + 72 <= b.height - b.dock + 0.01,
    ),
  ).toBe(true);
});
it('counts time spent walking back from the edge on narrow screens', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.999);
  try {
    const engine = new RuntimeEngine(profile, 0.5);
    const poses = Array.from({ length: 1650 }, () => engine.tick(64, mobile));
    expect(poses.some(pose => pose.climbing)).toBe(true);
  } finally {
    random.mockRestore();
  }
});

it('can climb to a distant ledge and land from a jump', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.25);
  try {
    const e = new RuntimeEngine(profile, 0.12);
    const scene = { ...pc, platforms: [{ ...button, left: 900, right: 1060, top: 220, bottom: 264 }] };
    expect(e.climb()).toBe(true);
    const poses = Array.from({ length: 500 }, () => e.tick(16, scene));
    expect(poses.some((p) => p.climbing)).toBe(true);
    expect(poses.some((p) => p.supported && Math.abs(p.y - 148) < 0.1)).toBe(true);
  } finally {
    random.mockRestore();
  }
});
it('interrupts climbing for drag, writing, and reduced motion', () => {
  const e = new RuntimeEngine(profile);
  e.climb();
  expect(e.tick(16, pc).climbing).toBe(true);
  e.drag(0.25, 0.4);
  expect(e.tick(16, pc)).toMatchObject({ climbing: false, state: 'dragged' });
  e.release();
  e.tick(16, pc, true);
  e.climb();
  e.tick(16, pc);
  e.handle({ type: 'journal:typing', payload: { active: true } });
  expect(e.tick(16, pc)).toMatchObject({ climbing: false, y: 728 });
  e.handle({ type: 'journal:typing', payload: { active: false } });
  e.climb();
  expect(e.tick(16, pc, true).climbing).toBe(false);
  e.mode = 'stationary';
  expect(e.climb()).toBe(false);
});

it('reacts with a single drawing and respects reduced motion and Despejar', () => {
  const e = new RuntimeEngine({ ...profile, movementMode: 'stationary' });
  e.handle({ type: 'habit:positive' });
  expect(e.tick(210, mobile).transform).toContain('translateY(-12px)');
  expect(e.tick(210, mobile).transform).toContain('translateY(0px)');
  e.handle({ type: 'habit:negative' });
  expect(e.tick(460, mobile).transform).toMatch(/rotate\(-?7deg\)/);
  e.handle({ type: 'habit:positive' });
  expect(e.tick(210, mobile, true).transform).not.toContain('translate');
  e.handle({ type: 'ui:despejar', payload: { active: true } });
  e.handle({ type: 'habit:positive' });
  expect(e.tick(210, mobile).hidden).toBe(true);
});

it('keeps comfort through autosave and respects quiet modes', () => {
  const engine = new RuntimeEngine(profile);
  engine.handle({ type: 'emotion:checkin', payload: { valence: 'draining', emotion: 'Tristeza' } });
  expect(engine.tick(10, pc).state).toBe('comfort');
  engine.handle({ type: 'journal:typing', payload: { active: true } });
  expect(engine.tick(400, pc).state).toBe('idle');
  engine.handle({ type: 'journal:typing', payload: { active: false } });
  engine.handle({ type: 'journal:saved' });
  expect(engine.tick(10, pc).state).toBe('comfort');
  engine.handle({ type: 'ui:despejar', payload: { active: true } });
  expect(engine.tick(10, pc)).toMatchObject({ hidden: true, line: '' });
});

it('keeps a high-speed narrow landing instead of bouncing past the far edge', () => {
  const e = new RuntimeEngine({ ...profile, movementMode: 'perch' });
  e.drag(0.5, 0.4);
  e.release(300, 800);
  const narrow = { ...pc, platforms: [{ id: 9, left: 645, right: 680, top: 480 }] };
  for (let i = 0; i < 60; i++) e.tick(16, narrow);
  expect(e.tick(0, narrow)).toMatchObject({ supported: true, y: 408 });
});
