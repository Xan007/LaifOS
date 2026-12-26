import { it, expect } from 'vitest';
import { createLaifosEventBus, EntityProfile, EntityState, RuntimeEngine, resolveClip, packClip, unpackClip } from '../src/index.ts';
import { idle, profile, pc, mobile } from "./runtime-collisionFixtures.ts";
it('validates and packs clips', () => {
  expect(unpackClip(packClip(profile.clips.idle!))).toEqual(idle);
  for (const clips of [{}, { idle: { ...idle, fps: 17 } }, { idle: { ...idle, state: 'walk' } }])
    expect(EntityProfile.safeParse({ ...profile, clips }).success).toBe(false);
});
it('unsubscribes and isolates consumers', () => {
  const bus = createLaifosEventBus();
  let count = 0;
  bus.subscribe(() => {
    throw Error();
  });
  const off = bus.subscribe(() => count++);
  bus.emit('app:unlocked');
  off();
  bus.emit('habit:positive');
  expect(count).toBe(1);
});
it('uses idle for missing states and throttles messages', () => {
  const e = new RuntimeEngine(profile);
  e.handle({ type: 'habit:positive' });
  expect(e.tick(0, pc)).toMatchObject({
    clip: idle,
    line: 'one',
    state: 'celebrate',
  });
  e.tick(3500, pc);
  e.handle({ type: 'habit:positive' });
  expect(e.tick(1, pc).line).toBe('');
  e.tick(6000, pc);
  e.handle({ type: 'habit:positive' });
  expect(e.tick(1, pc).line).toBe('two');
});
it('prioritizes quiet modes over drag and rewards', () => {
  const e = new RuntimeEngine(profile);
  e.handle({ type: 'journal:typing', payload: { active: true } });
  e.drag(0.5, 0.5);
  e.handle({ type: 'habit:positive' });
  expect(e.tick(1, pc, true)).toMatchObject({
    line: '',
    x: 0,
    y: 728,
    state: 'idle',
  });
  e.handle({ type: 'focus:started' });
  expect(e.tick(0, pc).state).toBe('focus');
  e.handle({ type: 'ui:despejar', payload: { active: true } });
  expect(e.tick(0, pc)).toMatchObject({
    hidden: true,
    state: 'sleep',
    line: '',
  });
  e.handle({ type: 'ui:despejar', payload: { active: false } });
  e.handle({ type: 'focus:ended' });
  e.handle({ type: 'journal:typing', payload: { active: false } });
  expect(e.tick(0, pc).line).toBe('');
});
it.each([pc, mobile])('keeps within $width and settles', (b) => {
  const e = new RuntimeEngine(profile);
  e.drag(2, -1);
  expect(e.tick(16, b)).toMatchObject({
    state: 'dragged',
    x: b.width - 72,
    y: b.top,
  });
  e.release();
  for (let i = 0; i < 120; i++) e.tick(16, b);
  expect(e.tick(0, b).y).toBe(b.height - b.dock - 72);
  const perch = new RuntimeEngine({ ...profile, movementMode: 'perch' });
  perch.drag(0.4, 0.3);
  perch.release();
  expect(perch.tick(100, b).y).toBeGreaterThan(b.top + 0.3 * (b.height - b.dock - b.top - 72));
});
it('walks, waves, sleeps and reacts', () => {
  const clips = Object.fromEntries(EntityState.options.map((state) => [state, { ...idle, state }]));
  const e = new RuntimeEngine({ ...profile, clips });
  expect(e.tick(18000, pc).clip.state).toBe('walk');
  expect(e.tick(6000, pc).clip.state).toBe('curious');
  expect(e.tick(180000, pc).clip.state).toBe('sleep');
  for (const [type, state] of [
    ['habit:negative', 'comfort'],
    ['plan:completed', 'celebrate'],
    ['plan:step_done', 'happy'],
    ['journal:saved', 'happy'],
    ['app:unlocked', 'wave'],
  ] as const) {
    e.handle({ type });
    expect(e.tick(1, pc).clip.state).toBe(state);
  }
});

it('defaults to walking and resolves optional poses', () => {
  expect(EntityProfile.parse({ ...profile, movementMode: undefined }).movementMode).toBe('wander');
  for (const state of ['peek', 'curious', 'annoyed', 'sit'] as const)
    expect(resolveClip(profile, state)).toEqual(idle);
});
it('pets and distinguishes quick pokes', () => {
  const e = new RuntimeEngine({
    ...profile,
    dialogues: [{ trigger: 'annoyed', lines: ['hey'] }],
  });
  e.pet();
  expect(e.tick(10, pc)).toMatchObject({ state: 'happy', clip: idle });
  for (let i = 0; i < 3; i++) {
    e.poke();
    expect(e.tick(170, pc).state).toBe('wave');
  }
  e.poke();
  expect(e.tick(10, pc)).toMatchObject({ state: 'annoyed', line: 'hey' });
  e.handle({ type: 'journal:typing', payload: { active: true } });
  e.pet();
  expect(e.tick(10, pc)).toMatchObject({ state: 'idle', line: '' });
});
it('bounces then settles even in perch mode', () => {
  const e = new RuntimeEngine({
    ...profile,
    movementMode: 'perch',
    respectDespejar: false,
  });
  e.drag(0.98, 0.35);
  e.release(1800, -300);
  const poses = Array.from({ length: 150 }, () => e.tick(16, mobile));
  expect(poses[3].x).toBeLessThan(poses[0].x);
  expect(poses.some((p, i) => i > 30 && p.y < poses[i - 1].y)).toBe(true);
  expect(poses.at(-1)?.y).toBe(684);
  e.handle({ type: 'ui:despejar', payload: { active: true } });
  expect(e.tick(1, mobile)).toMatchObject({
    state: 'sleep',
    hidden: false,
    line: '',
  });
});
