import { expect, it } from 'vitest';
import { Ascent } from '../src/ascent.ts';
import { firstContact } from '../src/trajectory.ts';
import { Body, type Bounds } from '../src/physics.ts';
import { chooseDestination, planRoute, FLOOR_ID } from '../src/navigation.ts';

it('jumps onto elevated platforms at 50px, 200px, and 220px rise', () => {
  const size = 64;
  for (const targetTop of [950, 800, 780]) {
    const body = new Body();
    body.x = 0.5;
    body.y = 1;
    const b: Bounds = {
      width: 1920,
      height: 1000,
      top: 0,
      dock: 0,
      platforms: [{ id: 10, left: 820, right: 1100, top: targetTop, kind: 'visual_edge', axis: 'x' }],
    };
    const jumped = body.hop(b, size, 1);
    expect(jumped, `expected hop to succeed for top=${targetTop}`).toBe(true);
    let landed = false;
    for (let i = 0; i < 180; i++) {
      body.advance(1 / 60, b, size, false, false);
      if (body.support?.id === 10) {
        landed = true;
        break;
      }
    }
    expect(landed, `expected pet to land on top=${targetTop}`).toBe(true);
  }
});

it('plans a multi-hop route across stacked platforms beyond single-jump height', () => {
  const size = 64;
  const b: Bounds = {
    width: 1920,
    height: 1000,
    top: 0,
    dock: 0,
    platforms: [
      { id: 1, left: 700, right: 1000, top: 820, kind: 'window', owner: 1, axis: 'x' },
      { id: 2, left: 860, right: 1160, top: 640, kind: 'app_block', owner: 1, axis: 'x' },
      { id: 3, left: 1020, right: 1320, top: 460, kind: 'visual_edge', axis: 'x' },
    ],
  };
  const plan = planRoute(FLOOR_ID, 850, 3, b, size);
  expect(plan).not.toBeNull();
  expect(plan!.steps.length).toBeGreaterThanOrEqual(2);
  expect(plan!.steps.at(-1)?.to).toBe(3);
});

it('rides smoothly with a moving persistent window and falls when it closes', () => {
  const size = 72;
  const body = new Body();
  const win1 = { id: 42, left: 200, right: 600, top: 500, bottom: 500, kind: 'window' as const, owner: 100, axis: 'x' as const };
  const b: Bounds = { width: 1280, height: 800, top: 0, dock: 0, platforms: [win1] };
  body.drag(350 / (1280 - size), (500 - size) / (800 - size));
  body.advance(0.016, b, size, false, false);
  expect(body.support?.id).toBe(42);

  // Move window by dx=+60, dy=-30.
  const winMoved = { ...win1, left: 260, right: 660, top: 470, bottom: 470 };
  b.platforms = [winMoved];
  body.follow(b, size);
  expect(body.support?.id).toBe(42);
  expect(body.y * (800 - size)).toBeCloseTo(470 - size, 1);

  // Close window -> pet loses support and falls.
  b.platforms = [];
  body.follow(b, size);
  expect(body.support).toBeUndefined();
});

it('keeps the feet on the visible fragment and drops when that fragment is hidden', () => {
  const body = new Body();
  body.x = (720 - 32) / 936;
  const shelf = { id: 1, left: 100, right: 900, top: 400, owner: 22 };
  body.support = shelf;
  const b = {width: 1000, height: 800, top: 0, dock: 0};
  const left = {...shelf, right: 500};
  body.follow({...b, platforms: [left, {...shelf, id: 2, left: 650}]}, 64);
  expect(body.support?.id).toBe(2);
  expect(body.x * 936 + 32).toBeCloseTo(720);
  body.follow({...b, platforms: [left]}, 64);
  expect(body.support).toBeUndefined();
});

it('finds a lower reachable shelf below six isolated targets', () => {
  const platforms = Array.from({length: 6}, (_, i) => ({ id: i + 1, left: 100, right: 500, top: 100 + i * 24 }));
  platforms.push({id: 7, left: 100, right: 500, top: 800});
  const b = {width: 1000, height: 1000, top: 0, dock: 0, platforms};
  expect(chooseDestination(0, 300, b, 64)?.targetId).toBe(7);
});

it('climbs the visible wall and releases when it disappears', () => {
  const body = new Body();
  body.x = 160 / 936;
  const wall = {id: 4, axis: 'y' as const, left: 240, right: 240, top: 250, bottom: 800};
  const b = {width: 1000, height: 800, top: 0, dock: 0, platforms: [wall]};
  const climb = Ascent.plan(body, b, 64)!;
  expect(climb.pull(body, b, 64, 1)).toBe(true);
  expect(body.x * 936 + 64).toBeCloseTo(240);
  expect(climb.pull(body, {...b, platforms: []}, 64, 0.016)).toBe(false);
});

it('uses the first swept contact even when the target is in the same substep', () => {
  const upper = {id: 1, left: 18, right: 22, top: 102};
  const target = {id: 2, left: 0, right: 100, top: 104};
  expect(firstContact([target, upper], 0, 100, 100, 110)?.platform.id).toBe(1);
});

it('falls when scrolling removes the visual support, even with a reused ID', () => {
  const body = new Body();
  const shelf = { id: 7, top: 400, left: 100, right: 500, kind: 'visual_edge' as const };
  const b = { width: 1000, height: 800, top: 0, dock: 0, platforms: [{ ...shelf, top: 384 }] };
  body.x = 0.3;
  body.y = (400 - 64) / 736;
  body.support = shelf;
  body.follow(b, 64);
  expect(body.support).toBeUndefined();
  body.advance(1 / 60, b, 64, false, false);
  expect(body.vy).toBeGreaterThan(0);
  for (let frame = 0; frame < 180; frame++) body.advance(1 / 60, b, 64, false, false);
  expect(body.y).toBe(1);
});

it('never plans a walk to an unreachable launch point outside the body bounds', () => {
  const b = { width: 900, height: 800, top: 0, dock: 0,
    platforms: [{ id: 22, left: 0, right: 44, top: 640 }] };
  const plan = planRoute(0, 300, 22, b, 72);
  expect(plan?.steps[0].launchX).toBeGreaterThanOrEqual(36);
});
