import { it, expect, vi } from 'vitest';
import {
  createLaifosEventBus,
  EntityProfile,
  EntityState,
  RuntimeEngine,
  PetWorld,
  resolveClip,
  packClip,
  unpackClip,
} from '../src/index.ts';
const idle = {
  state: 'idle',
  frameCount: 2,
  frameWidth: 256,
  frameHeight: 256,
  fps: 6,
  loop: true,
  spriteBlobId: 'sheet-id',
  projectBlobId: 'project-id',
};
const profile = EntityProfile.parse({
  id: 'test',
  name: 'test',
  active: true,
  movementMode: 'wander',
  scale: 'md',
  autonomyLevel: 'balanced',
  respectDespejar: true,
  clips: { idle },
  dialogues: [{ trigger: 'habit:positive', lines: ['one', 'two'] }],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});
const pc = { width: 1280, height: 800, top: 56, dock: 0 };
const mobile = { width: 390, height: 844, top: 48, dock: 88 };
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
